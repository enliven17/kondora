// Proof of Reasoning, after Cournot's Oracle 3.0: every resolution commits a
// PromptSpec (the semantic contract), an evidence Merkle root (Collector) and
// a reasoning Merkle root (council reports + judge). Their combined root is the
// 32-byte evidence_hash written on-chain, so anyone can rebuild it from the
// stored leaves and see that no evidence or report was swapped afterwards.

import { canonical, sha256Hex } from "./http";
// buildPor/verifyPor are self-checked in scripts/por.test.mts.
import { Evidence, ResolutionSpec } from "./types";

export interface PromptSpec {
  version: 1;
  market: string;
  question: string;
  rules: string[];
  closeTime: number;
  resolution: ResolutionSpec;
  verdicts: ["yes", "no", "invalid"];
}

export interface ReasoningStep {
  step: string;
  data: unknown;
}

export interface ProofOfReasoning {
  /** 2: domain-separated leaves and promoted odd nodes. v1 proofs are not re-verified. */
  version: 2;
  specHash: string;
  evidenceRoot: string;
  reasoningRoot: string;
  /** sha256 Merkle root over [specHash, evidenceRoot, reasoningRoot]; the on-chain evidence_hash. */
  root: string;
  /** Leaf hashes, in order, so a verifier can rebuild each root. */
  evidenceLeaves: string[];
  steps: { step: string; hash: string }[];
}

export function promptSpec(m: { marketKey: string; question: string; rules: string[]; closeTime: number; resolution: ResolutionSpec }): PromptSpec {
  return { version: 1, market: m.marketKey, question: m.question, rules: m.rules, closeTime: m.closeTime, resolution: m.resolution, verdicts: ["yes", "no", "invalid"] };
}

/** Binary sha256 Merkle root with domain separation; unpaired odd nodes are promoted, never duplicated. */
export async function merkleRoot(leaves: string[]): Promise<string> {
  if (!leaves.length) return sha256Hex("00:");
  let level = leaves;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      next.push(level[i + 1] !== undefined ? await sha256Hex("01:" + level[i] + level[i + 1]) : level[i]);
    }
    level = next;
  }
  return level[0];
}

// Storage drops undefined fields, so hash the JSON form a verifier will read back.
const leaf = (v: unknown) => sha256Hex("00:" + canonical(JSON.parse(JSON.stringify(v))));

export async function buildPor(spec: PromptSpec, evidence: Evidence[], steps: ReasoningStep[]): Promise<ProofOfReasoning> {
  const specHash = await leaf(spec);
  const evidenceLeaves = await Promise.all(evidence.map(leaf));
  const stepHashes = await Promise.all(steps.map(async (s) => ({ step: s.step, hash: await leaf(s) })));
  const evidenceRoot = await merkleRoot(evidenceLeaves);
  const reasoningRoot = await merkleRoot(stepHashes.map((s) => s.hash));
  const root = await merkleRoot([specHash, evidenceRoot, reasoningRoot]);
  return { version: 2, specHash, evidenceRoot, reasoningRoot, root, evidenceLeaves, steps: stepHashes };
}

/** The reasoning trace every resolution commits: collection, each council report, then the judge's verdict. */
export function reasoningSteps(r: {
  method: string;
  verdict: string;
  confidence: number;
  reasoning: string;
  panel?: { agent: string; model: string; probability: number; reasoning: string; citations?: number[] }[];
  evidence: Evidence[];
}): ReasoningStep[] {
  return [
    { step: "collect", data: { method: r.method, items: r.evidence.length } },
    ...(r.panel ?? []).map((p) => ({ step: `council:${p.agent}`, data: p })),
    { step: "judge", data: { verdict: r.verdict, confidence: r.confidence, reasoning: r.reasoning } },
  ];
}

/** Rebuilds the proof from stored data and checks it against the committed root. */
export async function verifyPor(root: string, spec: PromptSpec, r: Parameters<typeof reasoningSteps>[0]): Promise<boolean> {
  const rebuilt = await buildPor(spec, r.evidence, reasoningSteps(r));
  return rebuilt.root === root.toLowerCase();
}
