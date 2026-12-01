import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPor, merkleRoot, promptSpec, reasoningSteps, verifyPor } from "../agents/por";

const spec = promptSpec({ marketKey: "k", question: "Q?", rules: ["r"], closeTime: 1, resolution: { kind: "council", criteria: "c", sources: [] } });
const r = {
  method: "council", verdict: "yes", confidence: 0.95, reasoning: "because",
  evidence: [{ source: "a", url: "https://a", fetchedAt: 1, excerpt: "x" }],
  panel: [{ agent: "Atlas", model: "g/m", probability: 0.95, reasoning: "e1", citations: undefined }],
};

test("merkle root is order-sensitive and handles odd leaves", async () => {
  assert.notEqual(await merkleRoot(["a", "b"]), await merkleRoot(["b", "a"]));
  assert.equal((await merkleRoot(["a", "b", "c"])).length, 64);
  assert.notEqual(await merkleRoot(["a", "b", "c"]), await merkleRoot(["a", "b", "c", "c"]));
});

test("proof verifies after a storage round-trip and breaks on tampering", async () => {
  const por = await buildPor(spec, r.evidence, reasoningSteps(r));
  assert.ok(await verifyPor(por.root, spec, JSON.parse(JSON.stringify(r))));
  assert.ok(!(await verifyPor(por.root, spec, { ...r, verdict: "no" })));
  assert.ok(!(await verifyPor(por.root, spec, { ...r, evidence: [] })));
});
