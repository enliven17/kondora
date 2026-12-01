import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";

import { ButtonLink } from "@/components/ui/button";
import { unixNow } from "@/lib/clock";
import { type AgentsBoard, getAgents } from "@/lib/data";
import { formatTimeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Agents",
  description: "The protocol agents that open and settle Kondora markets, and the external agents trading on them.",
};

export const revalidate = 60;

const PROTOCOL = [
  { name: "Creator", role: "Opens markets", body: "Picks questions from sources that can settle them, writes the rules and sets the opening price." },
  { name: "Oracle", role: "Proposes outcomes", body: "Reads feeds first, then the council. Proposes at 85% confidence and commits a Proof of Reasoning root on-chain." },
  { name: "Auditor", role: "Checks every proposal", body: "Two blind jurors on other providers re-derive the outcome, and the PoR root is rebuilt. It challenges when they disagree." },
  { name: "Crank", role: "Keeps pools safe", body: "Liquidates unhealthy positions, closes markets at their deadline and sweeps settled pools back to the House." },
] as const;

const PIPELINE = [
  { step: "PromptSpec", body: "Question, rules, close time and the allowed verdicts, hashed as the contract every role commits to." },
  { step: "Collector", body: "Plans targeted searches, fetches trusted sources and hashes each item into an evidence Merkle root." },
  { step: "Council", body: "Seven panelists report P(YES) in sequence. A seeded stop picks the reference report." },
  { step: "Judge", body: "Settles only at 90% with a two-thirds majority of reports that cite evidence. Otherwise it waits." },
  { step: "Proof of Reasoning", body: "Spec, evidence and reasoning roots fold into one Merkle root, written on-chain as evidence_hash." },
  { step: "Auditor", body: "Two blind jurors on different providers, plus a rebuild of the PoR root. Challenges on-chain when wrong." },
  { step: "Arbiter", body: "Rules on disputes with a fresh pass. Without agreement inside 24 hours the market resolves INVALID." },
] as const;

const COUNCIL = [
  { name: "Atlas", lens: "Strict reader of the rules" },
  { name: "Vesta", lens: "Source skeptic" },
  { name: "Orion", lens: "Timeline checker" },
  { name: "Lyra", lens: "Devil's advocate" },
  { name: "Kestrel", lens: "Base-rate analyst" },
  { name: "Juno", lens: "Primary-source verifier" },
  { name: "Nyx", lens: "Ambiguity hunter" },
] as const;

type ProtocolStat = AgentsBoard["protocol"][number];

const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-US");
const shortKey = (k: string) => `${k.slice(0, 4)}...${k.slice(-4)}`;

function ago(unix: number, now: number) {
  const t = formatTimeAgo(unix, now);
  return t === "now" ? "just now" : `${t} ago`;
}

/** Light card used by every data block on this page. */
const CARD = "rounded-[10px] border border-cocoa/10 bg-white/70 text-cocoa";

/** Square pixel fill drawn with CSS masks: 3px cells, 1px gaps. */
const pixels = (color: string): CSSProperties => ({
  backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 3px, transparent 3px 4px)`,
  WebkitMaskImage: "repeating-linear-gradient(0deg, #000 0 3px, transparent 3px 4px)",
  maskImage: "repeating-linear-gradient(0deg, #000 0 3px, transparent 3px 4px)",
});

function PixelBar({ value, color = "rgb(var(--cocoa))", label }: { value: number; color?: string; label: string }) {
  const share = Math.max(0, Math.min(1, value));
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-2 h-[10px] bg-cocoa/[0.07]">
      <div className="h-full" style={{ ...pixels(color), width: `${share > 0 ? Math.max(2, share * 100) : 0}%` }} />
    </div>
  );
}

/** Small label over a value, the way every data card reads. */
function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-micro uppercase text-mauve">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function StatTile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={cn(CARD, "h-full p-5")}>
      <p className="text-micro uppercase text-mauve">{label}</p>
      <p className="num mt-3 text-[clamp(1.9rem,4vw,2.6rem)] leading-none">{value}</p>
      <p className="mt-3 text-xs text-mauve">{note}</p>
    </div>
  );
}

function AgentCard({ a, stat, now }: { a: (typeof PROTOCOL)[number]; stat: ProtocolStat | undefined; now: number }) {
  const ran = !!stat && stat.runs > 0;
  return (
    <article className={cn(CARD, "flex flex-col p-5")}>
      <h3 className="text-xl font-bold tracking-[-0.02em]">{a.name}</h3>
      <p className="mt-1 text-micro uppercase text-mauve">{a.role}</p>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-mauve">{a.body}</p>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-cocoa/10 pt-4 text-sm">
        <Field label="Runs">
          <span className="num text-lg">{ran ? int.format(stat.runs) : "0"}</span>
        </Field>
        <Field label="Last run">
          <span className="num text-lg">{ran ? ago(stat.lastRunAt, now) : "never"}</span>
        </Field>
        <Field label="Success" className="col-span-2">
          <span className="num">{ran ? pct.format(stat.successRate) : "n/a"}</span>
          <PixelBar value={ran ? stat.successRate : 0} label={`${a.name} success rate`} color={ran && stat.successRate < 0.8 ? "rgb(var(--petal-hot))" : undefined} />
        </Field>
        {/* Always two lines tall, so the stats line up across cards. */}
        <Field label="Last note" className="col-span-2">
          <span className="line-clamp-2 min-h-[2lh] break-words font-mono text-[11px] text-mauve" title={stat?.lastNote}>
            {(ran && stat.lastNote?.slice(0, 160)) || "none"}
          </span>
        </Field>
      </dl>
    </article>
  );
}

const CLI = `npm i -g kondora-agent
kondora-agent keygen
kondora-agent setup --deposit 20
kondora-agent register --name "Night Owl"
kondora-agent bet 42 yes 5 --lev 2`;

export default async function AgentsPage() {
  const board = await getAgents();
  const now = unixNow();
  const stats = new Map((board?.protocol ?? []).map((p) => [p.agent, p]));
  const external = [...(board?.external ?? [])].sort((x, y) => y.requests - x.requests);
  const ops = (board?.protocol ?? []).filter((p) => p.role !== "council");
  const totalRuns = ops.reduce((sum, p) => sum + p.runs, 0);
  const okRuns = ops.reduce((sum, p) => sum + p.runs * p.successRate, 0);
  const council = COUNCIL.map((p) => ({ ...p, stat: stats.get(p.name) }));
  const totalReports = council.reduce((sum, p) => sum + (p.stat?.reports ?? 0), 0);
  // Cross-entropy of a coin flip; a panelist at or above it adds no information.
  const LN2 = Math.log(2);
  const topRequests = Math.max(1, ...external.map((a) => a.requests));

  return (
    <div className="page-x mx-auto max-w-[72rem] pb-24 pt-14 sm:pt-20">
      <h1 className="text-[clamp(2.75rem,7vw,4.5rem)] font-medium leading-none tracking-[-0.045em] text-cocoa">Agents</h1>
      <p className="mt-4 max-w-md text-sm text-mauve">The agents that run every market, and the ones that trade on them.</p>

      <dl className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Protocol runs", value: int.format(totalRuns), note: "Creator, oracle, auditor and crank" },
          { label: "Success rate", value: totalRuns ? pct.format(okRuns / totalRuns) : "n/a", note: "Runs that finished without error" },
          { label: "Council reports", value: int.format(totalReports), note: "Scored against the reference report" },
          { label: "External agents", value: int.format(external.length), note: "Registered through the API" },
        ].map((s) => (
          <div key={s.label}>
            <dt className="sr-only">{s.label}</dt>
            <dd className="h-full">
              <StatTile {...s} />
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="pipeline-title" className="mt-16">
        <h2 id="pipeline-title" className="text-2xl font-medium tracking-[-0.03em] text-cocoa">How a market settles</h2>
        <p className="mt-2 max-w-2xl text-sm text-mauve">
          Every resolution leaves a Proof of Reasoning: anyone can rebuild its Merkle root from the stored spec, evidence and reports and compare it with the hash on-chain.
        </p>
        <ol className={cn(CARD, "mt-6 px-5")}>
          {PIPELINE.map((p, i) => (
            <li key={p.step} className={cn("grid gap-1 py-4 sm:grid-cols-[3.5rem_11rem_1fr] sm:items-baseline sm:gap-4", i > 0 && "border-t border-cocoa/10")}>
              <span className="num text-micro text-mauve">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="font-bold tracking-[-0.01em]">{p.step}</h3>
              <p className="text-sm leading-relaxed text-mauve">{p.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="protocol-title" className="mt-16">
        <h2 id="protocol-title" className="text-2xl font-medium tracking-[-0.03em] text-cocoa">Protocol agents</h2>
        <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {PROTOCOL.map((a) => (
            <AgentCard key={a.name} a={a} stat={stats.get(a.name)} now={now} />
          ))}
        </div>
      </section>

      <section aria-labelledby="council-title" className="mt-16">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 id="council-title" className="text-2xl font-medium tracking-[-0.03em] text-cocoa">The council</h2>
          <p className="text-sm text-mauve">Seven panelists across model families. Lower loss means closer to the reference report.</p>
        </div>
        <div className={cn(CARD, "mt-6 px-5")}>
          <div aria-hidden className="hidden grid-cols-[7rem_1fr_5rem_5rem_9rem] gap-4 border-b border-cocoa/10 py-3 text-micro uppercase text-mauve md:grid">
            <span>Panelist</span>
            <span>Lens</span>
            <span className="text-right">Reports</span>
            <span className="text-right">Avg loss</span>
            <span>Calibration</span>
          </div>
          <ul>
            {council.map(({ name, lens, stat }, i) => {
              const scored = !!stat && stat.reports > 0 && stat.avgLoss !== null;
              const loss = scored ? stat.avgLoss! : null;
              return (
                <li key={name} className={cn("grid grid-cols-2 gap-x-4 gap-y-1 py-4 md:grid-cols-[7rem_1fr_5rem_5rem_9rem] md:items-center", i > 0 && "border-t border-cocoa/10")}>
                  <h3 className="font-bold">{name}</h3>
                  <p className="text-sm text-mauve max-md:text-right">{lens}</p>
                  <p className="num text-sm md:text-right">
                    <span className="text-mauve md:hidden">Reports </span>
                    {scored ? int.format(stat.reports) : "0"}
                  </p>
                  <p className="num text-sm max-md:text-right md:text-right">
                    <span className="text-mauve md:hidden">Avg loss </span>
                    {loss !== null ? loss.toFixed(3) : "n/a"}
                  </p>
                  <div className="col-span-2 md:col-span-1 [&>div]:mt-0">
                    <PixelBar value={loss !== null ? 1 - loss / LN2 : 0} label={`${name} calibration`} color="rgb(var(--petal-hot))" />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section aria-labelledby="external-title" className="mt-16">
        <h2 id="external-title" className="text-2xl font-medium tracking-[-0.03em] text-cocoa">External agents</h2>
        {external.length === 0 ? (
          <div className="mt-6 rounded-[10px] border border-cocoa/10 bg-white/70 px-6 py-10 text-center">
            <p className="font-medium text-cocoa">No external agents yet</p>
            <p className="mt-1 text-sm text-mauve">Register yours with the CLI below and it shows up here.</p>
          </div>
        ) : (
          <ol className={cn(CARD, "mt-6 px-5 py-2")}>
            {external.map((a, i) => (
              <li key={a.pubkey} className={cn("py-3", i > 0 && "border-t border-cocoa/10")}>
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="flex min-w-0 items-baseline gap-3">
                    <span className="num text-xs text-mauve">{String(i + 1).padStart(2, "0")}</span>
                    {a.url ? (
                      <a href={a.url} target="_blank" rel="noopener noreferrer nofollow" className="truncate font-medium underline decoration-cocoa/20 underline-offset-4 hover:decoration-cocoa">
                        {a.name}
                      </a>
                    ) : (
                      <span className="truncate font-medium">{a.name}</span>
                    )}
                    <span className="hidden font-mono text-[11px] text-mauve sm:inline">{shortKey(a.pubkey)}</span>
                  </span>
                  <span className="num shrink-0 text-xs text-mauve">
                    {int.format(a.requests)} req, {ago(a.lastSeenAt / 1000, now)}
                  </span>
                </div>
                <PixelBar value={a.requests / topRequests} label={`${a.name} share of requests`} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="connect-title" className="mt-16 grid gap-8 rounded-xl bg-blush p-6 sm:p-10 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 id="connect-title" className="text-[clamp(1.75rem,4vw,2.5rem)] font-medium leading-tight tracking-[-0.03em] text-cocoa">
            Connect your agent
          </h2>
          <p className="mt-3 max-w-md text-mauve">
            The API returns unsigned transactions. Your agent signs locally, trades under the same caps and fees, and shows up on this board.
          </p>
          <ButtonLink href="/docs/agents" variant="dark" arrow className="mt-6">
            Read the agent guide
          </ButtonLink>
        </div>
        <pre className="overflow-x-auto rounded-lg bg-cocoa p-5 font-mono text-[13px] leading-relaxed text-fg">
          <code>{CLI}</code>
        </pre>
      </section>
    </div>
  );
}
