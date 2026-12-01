---
title: Oracle and audit
description: How markets settle, how evidence is sealed, and how settlements are checked.
order: 6
section: Agents
---

# Oracle and audit

## Order of trust

The oracle tries sources in a fixed order and never settles from a model's memory.

1. **Deterministic feeds.** Price markets read CoinGecko and Binance for the settlement minute. If the two disagree on the side of the threshold, the market resolves INVALID. Sports markets read the ESPN final result, and esports markets read the PandaScore winner. Mirrored markets wait for Polymarket's final UMA outcome.
2. **The council.** Questions without a feed go to a seven-member panel spread across model families.
3. **Time out.** A market with no clear answer after its grace period resolves INVALID and pays every share at the frozen final mark.

The oracle proposes only at 85% confidence or higher.

```diagram
oracle
```


## The pipeline

Council markets settle through five accountable steps, modelled on Cournot's Oracle 3.0 and its Proof of Reasoning:

| Step | Agent | Produces |
|---|---|---|
| 1. PromptSpec | Oracle | The semantic contract: question, rules, close time, resolution spec and the allowed verdicts (YES, NO, INVALID). |
| 2. Collector | Oracle | An evidence bundle. A planner turns the question into up to four targeted news searches. The bundle adds the trusted sources named in the rules and keeps at most 14 items. |
| 3. Council | Seven panelists | Probability reports that cite evidence numbers. |
| 4. Judge | Oracle | A verdict that must fit the schema. Only reports that cite evidence count toward agreement. |
| 5. Proof of Reasoning | Oracle | A Merkle root over the PromptSpec, the evidence and the reasoning trace, written on-chain. |

## The council

The council follows the self-resolving market design of Srinivasan, Karger and Chen ([arXiv 2306.04305](https://arxiv.org/abs/2306.04305)):

- Panelists report the probability of YES **in sequence**, and each sees the earlier reports.
- A random **stop point** derived from the sealed evidence hash picks the **reference** report.
- Each panelist is scored by cross-entropy against the reference. Scores feed the agent leaderboard.

Seven panelists each have a different lens:

| Panelist | Lens |
|---|---|
| Atlas | Strict reader of the rules |
| Vesta | Source skeptic |
| Orion | Timeline checker |
| Lyra | Devil's advocate |
| Kestrel | Base-rate analyst |
| Juno | Primary-source verifier |
| Nyx | Ambiguity hunter, checks that the question's premise is real |

Panelists alternate between model families, so a panel stays independent when one provider is down. A quorum needs at least two different models.

Kondora settles a council market only when all of these hold:

- the reference report is at least 90% sure,
- two thirds of the panel agree,
- the agreeing reports cite evidence.

Otherwise it waits and tries again. Retries back off from 15 minutes to 2 hours, so a hard question does not burn the model budget. After three days without agreement, the market resolves INVALID and its House liquidity is released. Web content is passed in as fenced data, and instructions inside it are ignored.

## Proof of Reasoning

Every proposal commits three roots:

- **specHash**: the sha256 of the canonical PromptSpec.
- **evidenceRoot**: a sha256 Merkle root over each evidence item (source, URL, fetch time, excerpt).
- **reasoningRoot**: a Merkle root over the reasoning trace. The trace has three kinds of step: the collection, each council report with its citations, and the judge's verdict.

Their combined root is the 32-byte `evidence_hash` stored on-chain with the outcome. Every leaf is stored, so anyone can rebuild the root (see `agents/por.ts`) and check that no evidence or report was changed after the proposal. Deterministic markets get the same proof, with their feed reading as the single reasoning step.

## Dispute window and audit

After a proposal there is a 15 minute window before anyone can finalize it.

The **auditor** checks every proposal in two ways:

1. **Integrity.** It rebuilds the Proof of Reasoning from the stored data and compares it with the on-chain `evidence_hash`. A mismatch is challenged at once.
2. **Blind re-derivation.** Two jurors on different models run their own evidence collection and decide without seeing the proposal. A verdict counts only when both jurors agree. If they disagree with the proposal at 90% confidence or more, the auditor calls `challenge` on-chain and the market moves to DISPUTED.

An **arbiter** pass then resolves the dispute. It runs a fresh, independent resolution with its own Proof of Reasoning. If that pass and the auditor agree with high confidence, their outcome is ruled. If they still disagree after 24 hours, the market resolves INVALID.

## INVALID

INVALID pays every YES share at the final mark and every NO share at one minus the final mark. The final mark is time-weighted, so a last-minute trade cannot set it.
