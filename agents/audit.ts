// Auditor: re-derives every proposal without seeing it, on providers other
// than the oracle's, and challenges only when confident it is wrong. The
// Proof of Reasoning integrity check lives in convex/oracle.ts (runAudit).

import { chatJson, fence, GROQ_ALT_MODEL, INJECTION_RULE, Provider } from "./llm";
import { gatherEvidence, planQueries } from "./council";
import { resolveMarket, OracleInput } from "./oracle";
import { Evidence, Verdict, nowSec } from "./types";

export interface AuditResult {
  verdict: Verdict;
  confidence: number;
  agrees: boolean | null;
  challenge: boolean;
  reasoning: string;
  method: string;
}

export const CHALLENGE_CONFIDENCE = 0.9;
/** Audit models in preference order; the first two that answer form the jury. */
const AUDIT_JURORS: { provider: Provider; model?: string }[] = [
  { provider: "harbor" },
  { provider: "groq", model: GROQ_ALT_MODEL() },
  { provider: "gemini" },
  { provider: "groq" },
];

async function blindJuror(m: OracleInput, criteria: string, evidence: Evidence[], { provider, model }: (typeof AUDIT_JURORS)[number]) {
  const r = await chatJson<{ verdict: Verdict; confidence: number; reasoning: string }>({
    role: "audit",
    maxTokens: 1200,
    providers: [provider],
    models: model ? { [provider]: model } : undefined,
    system: `You audit prediction market resolutions. Decide the outcome yourself from the evidence. Today is ${new Date().toISOString().slice(0, 10)}.
Market closed ${new Date(m.closeTime * 1000).toISOString()}. Check event identity, dates and finality. Use "invalid" only if the rules say so or the event cannot be determined.
Use "pending" if evidence is insufficient. Missing evidence is not proof. ${INJECTION_RULE}
JSON: {"verdict":"yes"|"no"|"invalid"|"pending","confidence":0..1,"reasoning":"short, cite evidence numbers"}`,
    user: `${fence("question", m.question, 400)}
${fence("rules", m.rules.map((x) => `- ${x}`).join("\n"), 2000)}
${fence("criteria", criteria, 800)}
Evidence:
${evidence.map((e, i) => fence(`${i + 1} ${e.source}`, e.excerpt, 700)).join("\n") || "(no evidence found)"}`,
  });
  const c = r.data.confidence;
  if (!["yes", "no", "invalid", "pending"].includes(r.data.verdict) || typeof c !== "number" || !Number.isFinite(c) || c < 0 || c > 1) throw new Error("invalid audit verdict");
  return { verdict: r.data.verdict, confidence: c, reasoning: String(r.data.reasoning ?? "").slice(0, 280), model: `${r.provider}/${r.model}` };
}

export async function auditProposal(m: OracleInput, proposed: Exclude<Verdict, "pending">): Promise<AuditResult> {
  let verdict: Verdict;
  let confidence: number;
  let reasoning: string;
  let method: string;

  if (m.resolution.kind === "council" && !m.resolution.criteria.startsWith("pandascore:")) {
    // Two blind jurors on different models, over their own fresh evidence
    // collection. A verdict stands only when both agree; otherwise the audit is inconclusive.
    const spec = m.resolution;
    const evidence = await gatherEvidence(m.question, spec.sources, nowSec(), await planQueries(m.question, spec.criteria));
    // Sequential, stopping at two answers: each extra call spends the same free quotas the council needs.
    const jurors: Awaited<ReturnType<typeof blindJuror>>[] = [];
    for (const p of AUDIT_JURORS) {
      if (jurors.length === 2) break;
      const j = await blindJuror(m, spec.criteria, evidence, p).catch(() => null);
      if (j) jurors.push(j);
    }
    if (jurors.length < 2) throw new Error("fewer than two audit jurors answered");
    // One juror alone never decides: a single model must not be able to dispute a market.
    const agreed = jurors.length === 2 && jurors[0].verdict === jurors[1].verdict;
    verdict = agreed ? jurors[0].verdict : "pending";
    confidence = agreed ? Math.min(...jurors.map((j) => j.confidence)) : 0;
    reasoning = jurors.map((j) => `${j.model}: ${j.verdict.toUpperCase()} ${Math.round(j.confidence * 100)}%. ${j.reasoning}`).join(" | ").slice(0, 600);
    method = `audit-jury/${jurors.map((j) => j.model).join("+")}`;
  } else {
    // Deterministic markets: independent re-fetch of the same feeds.
    const r = await resolveMarket(m);
    verdict = r.verdict;
    confidence = r.confidence;
    reasoning = r.reasoning;
    method = `audit-${r.method}`;
  }

  if (verdict === "pending") return { verdict, confidence, agrees: null, challenge: false, reasoning, method };
  const agrees = verdict === proposed;
  return { verdict, confidence, agrees, challenge: !agrees && confidence >= CHALLENGE_CONFIDENCE, reasoning, method };
}
