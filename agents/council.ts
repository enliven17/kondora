// LLM council for questions with no deterministic feed. Follows the
// self-resolving market idea (Srinivasan, Karger, Chen, arXiv 2306.04305):
// panelists report probabilities in sequence, each seeing earlier reports; a
// seeded random stop picks the reference report; panelists are scored by
// cross-entropy against the reference. We only settle when the reference and
// the panel agree strongly; otherwise we wait, then resolve INVALID.

import { chatJson, fence, GROQ_ALT_MODEL, INJECTION_RULE, Provider } from "./llm";
import { getText, htmlToText, sha256Hex, canonical } from "./http";
import { isTrustedSource } from "./sources/trusted";
import { searchNews } from "./sources/news";
import { DAY, Evidence, Resolution, nowSec } from "./types";

export interface Panelist {
  name: string;
  provider: Provider;
  lens: string;
}

export const PANEL: Panelist[] = [
  { name: "Atlas", provider: "gemini", lens: "Strict reader of resolution criteria. Ignores vibes, reads the letter of the rules." },
  { name: "Vesta", provider: "harbor", lens: "Source skeptic. Weighs primary and official sources over commentary." },
  { name: "Orion", provider: "groq", lens: "Timeline checker. Verifies that events happened inside the stated window." },
  { name: "Lyra", provider: "gemini", lens: "Devil's advocate. Looks for the strongest case for the opposite outcome." },
  { name: "Kestrel", provider: "harbor", lens: "Base-rate analyst. Asks how such questions usually settle and what is missing." },
  { name: "Juno", provider: "groq", lens: "Primary-source verifier. Trusts the official source named in the rules over any secondary report." },
  { name: "Nyx", provider: "gemini", lens: "Ambiguity hunter. Checks the question's premise is real and its wording admits one reading; stays near 0.5 when it does not." },
];

/** Collector: turns the question into a few targeted news searches. Falls back to the question itself. */
export async function planQueries(question: string, criteria: string): Promise<string[]> {
  const base = question.replace(/\?$/, "");
  try {
    const r = await chatJson<{ queries: string[] }>({
      role: "council",
      system: `You plan web news searches that would settle a prediction market. Return 1 to 3 short search queries (under 10 words each): names, event, date words. ${INJECTION_RULE}
JSON: {"queries":[string]}`,
      user: `${fence("question", question, 400)}
${fence("criteria", criteria, 600)}`,
    });
    const qs = (r.data.queries ?? []).filter((q) => typeof q === "string" && q.trim()).map((q) => q.trim().slice(0, 120));
    return [...new Set([base, ...qs])].slice(0, 4);
  } catch {
    return [base];
  }
}

export async function gatherEvidence(question: string, sources: string[], at = nowSec(), queries: string[] = [question.replace(/\?$/, "")]): Promise<Evidence[]> {
  const ev: Evidence[] = [];
  for (const url of sources.slice(0, 4)) {
    if (!isTrustedSource(url)) continue;
    try {
      ev.push({ source: new URL(url).hostname, url, fetchedAt: at, excerpt: htmlToText(await getText(url, 15_000, isTrustedSource)).slice(0, 3000) });
    } catch {
      // unreachable source is simply absent from the bundle
    }
  }
  const seen = new Set<string>();
  for (const n of (await Promise.all(queries.map((q) => searchNews(q, 8)))).flat()) {
    if (!n.sourceUrl || !isTrustedSource(n.sourceUrl) || seen.has(n.link) || ev.length >= 14) continue;
    seen.add(n.link);
    ev.push({ source: n.source, url: n.link, fetchedAt: at, excerpt: `${new Date(n.pubDate * 1000).toISOString().slice(0, 10)} ${n.title}` });
  }
  return ev;
}

export const evidenceHash = (ev: Evidence[]) => sha256Hex(canonical(ev));

function crossEntropy(p: number, ref: number): number {
  const c = (x: number) => Math.min(Math.max(x, 1e-6), 1 - 1e-6);
  return -(ref * Math.log(c(p)) + (1 - ref) * Math.log(1 - c(p)));
}

/** Stop index in [2, n] derived from a seed (hex). */
export function stopIndex(seedHex: string, n: number): number {
  return 2 + (parseInt(seedHex.slice(0, 8), 16) % (n - 1));
}

export async function runCouncil(opts: {
  marketKey: string;
  question: string;
  rules: string[];
  criteria: string;
  closeTime: number;
  sources: string[];
}): Promise<Resolution & { scores: { agent: string; loss: number }[]; seed: string }> {
  const evidence = await gatherEvidence(opts.question, opts.sources, nowSec(), await planQueries(opts.question, opts.criteria));
  const evHash = await evidenceHash(evidence);
  const seed = await sha256Hex(`${opts.marketKey}:${evHash}`);
  const stop = stopIndex(seed, PANEL.length);
  // Kept small: Groq counts prompt plus max_tokens against a per-minute token budget.
  const bundle = evidence.map((e, i) => fence(`${i + 1} ${e.source} ${e.url}`, e.excerpt, 700)).join("\n");

  const panel: NonNullable<Resolution["panel"]> = [];
  for (const [i, p] of PANEL.slice(0, stop).entries()) {
    const prior = panel.map((r) => `${r.agent}: P(YES)=${r.probability.toFixed(3)}`).join("\n") || "none";
    try {
      const r = await chatJson<{ probability: number; reasoning: string; citations?: number[] }>({
        role: "council",
        maxTokens: 1200,
        providers: [p.provider, "gemini", "groq", "harbor"],
        // Alternate Groq model families so a fallback panel is still two independent models.
        models: i % 2 ? { groq: GROQ_ALT_MODEL() } : undefined,
        system: `You are ${p.name}, a resolver on a prediction market council. ${p.lens}
You report the probability that the market resolved YES given the evidence. Today is ${new Date().toISOString().slice(0, 10)}.
The market closed at ${new Date(opts.closeTime * 1000).toISOString()}. Only events up to the close and its resolution window count.
If the evidence does not establish the outcome, report a probability near 0.5. Never use memory alone for facts after your training data.
${INJECTION_RULE}
A report far from 0.5 must cite the evidence numbers it rests on.
Answer as JSON: {"probability": number between 0 and 1, "reasoning": "two to four sentences citing evidence numbers", "citations": [evidence numbers]}`,
        user: `${fence("question", opts.question, 400)}
${fence("rules", opts.rules.map((r) => `- ${r}`).join("\n"), 2000)}
${fence("criteria", opts.criteria, 800)}
Earlier council reports:
${prior}
Evidence:
${bundle || "(no evidence found)"}`,
      });
      const prob = r.data.probability;
      const citations = (Array.isArray(r.data.citations) ? r.data.citations : []).filter((n) => Number.isInteger(n) && n >= 1 && n <= evidence.length).slice(0, 8);
      if (typeof prob === "number" && Number.isFinite(prob) && prob >= 0 && prob <= 1) panel.push({ agent: p.name, model: `${r.provider}/${r.model}`, probability: prob, reasoning: String(r.data.reasoning ?? "").slice(0, 800), citations });
    } catch {
      // a panelist that cannot answer is skipped; the stop index still applies
    }
  }

  const ref = panel[panel.length - 1];
  const scores = panel.map((r) => ({ agent: r.agent, loss: ref ? crossEntropy(r.probability, ref.probability) : 0 }));
  // Liquidity stays locked while a market waits, so give up after 3 days.
  const late = nowSec() > opts.closeTime + 3 * DAY;
  const base = { method: "council", evidence, panel, scores, seed };
  if (!ref || panel.length < 2 || !evidence.length || new Set(panel.map((r) => r.model)).size < 2) {
    return { ...base, verdict: late ? "invalid" : "pending", confidence: late ? 0.9 : 0, reasoning: "Council could not form an independent, evidence-backed quorum" };
  }
  // Judge: only reports that cite evidence count toward agreement (Proof of Logic).
  const cited = (r: (typeof panel)[number]) => (r.citations?.length ?? 0) > 0;
  const agreeYes = panel.filter((r) => r.probability >= 0.8 && cited(r)).length / panel.length;
  const agreeNo = panel.filter((r) => r.probability <= 0.2 && cited(r)).length / panel.length;
  if (ref.probability >= 0.9 && cited(ref) && agreeYes >= 0.66) {
    return { ...base, verdict: "yes", confidence: Math.min(ref.probability, 0.97), reasoning: ref.reasoning };
  }
  if (ref.probability <= 0.1 && cited(ref) && agreeNo >= 0.66) {
    return { ...base, verdict: "no", confidence: Math.min(1 - ref.probability, 0.97), reasoning: ref.reasoning };
  }
  return {
    ...base,
    verdict: late ? "invalid" : "pending",
    confidence: late ? 0.9 : 0,
    reasoning: late ? "Council did not reach agreement within 3 days of close" : `Reference ${ref.agent} at ${ref.probability.toFixed(2)}; waiting for clearer evidence`,
  };
}
