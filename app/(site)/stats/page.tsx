import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ButtonLink } from "@/components/ui/button";
import { CARD, PixelBar, StatTile, pixels } from "@/components/ui/data-card";
import { CATEGORY_META } from "@/lib/categories";
import { NoMarkets } from "@/components/markets/no-markets";
import { getDailyVolume, getMarkets, getStats } from "@/lib/data";
import { formatUsdCompact } from "@/lib/format";
import { CATEGORIES, type Category, type Outcome } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Stats",
  description: "Volume, liquidity, categories and settlements across every Kondora market.",
};

export const revalidate = 60;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-US");
const dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// Pixel-bar fills, chosen to read on the light cards.
const CATEGORY_COLOR: Record<Category, string> = {
  crypto: "rgb(var(--petal-hot))",
  macro: "rgb(var(--cocoa))",
  sports: "rgb(var(--up))",
  esports: "rgb(var(--mauve))",
  politics: "rgb(var(--gold))",
  world: "rgb(var(--online))",
  tech: "rgb(var(--down))",
  culture: "rgb(var(--mauve-soft))",
};

const OUTCOME_META: Record<Outcome, { label: string; color: string }> = {
  yes: { label: "YES", color: "rgb(var(--up))" },
  no: { label: "NO", color: "rgb(var(--down))" },
  invalid: { label: "INVALID", color: "rgb(var(--mauve))" },
};

function Card({ label, aside, className, children }: { label: string; aside?: string; className?: string; children: ReactNode }) {
  return (
    <section className={cn(CARD, "p-5 sm:p-6", className)}>
      <header className="flex items-baseline justify-between gap-4 border-b border-cocoa/10 pb-4">
        <h2 className="text-micro uppercase text-mauve">{label}</h2>
        {aside && <p className="text-micro uppercase text-mauve">{aside}</p>}
      </header>
      <div className="pt-5">{children}</div>
    </section>
  );
}

const Swatch = ({ color }: { color: string }) => <span aria-hidden className="size-2.5 shrink-0" style={pixels(color)} />;

export default async function StatsPage() {
  const [markets, stats, daily] = await Promise.all([getMarkets(), getStats(), getDailyVolume(14)]);
  const settled = markets.filter((m) => m.state === "resolved" && m.outcome);
  const volume = stats.totalVolume;
  const liquidity = stats.liquidity;
  const openCount = stats.openMarkets;
  const traders = markets.reduce((s, m) => s + m.traders, 0);

  const totalOpen = Math.max(1, openCount);
  const byCategory = CATEGORIES.map((c) => ({ id: c, count: stats.byCategory[c] ?? 0 }))
    .filter((c) => c.count > 0)
    .sort((x, y) => y.count - x.count);

  // Daily traded notional over the last 14 UTC days, from the volumeDays buckets kept by the indexer.
  const days = daily.map((d) => ({ t: d.day, v: d.volume }));
  const maxDay = Math.max(1, ...days.map((d) => d.v));

  const outcomes = (["yes", "no", "invalid"] as const).map((o) => ({ id: o, count: settled.filter((m) => m.outcome === o).length }));

  const tiles = [
    { label: "Open markets", value: int.format(openCount), note: "Trading now, across eight categories" },
    { label: "Settled", value: int.format(settled.length), note: "Resolved by feeds or the council" },
    { label: "Max leverage", value: "5x", note: "Caps shrink as a market nears close" },
    { label: "Avg volume", value: formatUsdCompact(volume / Math.max(1, markets.length)), note: "Traded notional per market" },
  ];

  return (
    <div className="page-x mx-auto max-w-[72rem] pb-24 pt-14 sm:pt-20">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-[clamp(2.75rem,7vw,4.5rem)] font-medium leading-none tracking-[-0.045em] text-cocoa">Platform stats</h1>
        <p className="text-sm text-mauve">Across every market on devnet. Refreshes every minute.</p>
      </div>

      <div className="mt-10 grid gap-3 lg:grid-cols-2">
        <Card label="Volume traded" aside="Since launch">
          <p className="num text-[clamp(2.25rem,6vw,3.75rem)] leading-none">{usd.format(volume)}</p>
          <p className="mt-3 text-sm text-mauve">
            <span className="num text-cocoa">{int.format(traders)}</span> traders across <span className="num text-cocoa">{markets.length}</span> markets
          </p>
        </Card>
        <Card label="Liquidity in open markets" aside="pm-AMM pools">
          <p className="num text-[clamp(2.25rem,6vw,3.75rem)] leading-none">{usd.format(liquidity)}</p>
          <p className="mt-3 text-sm text-mauve">
            <span className="num text-cocoa">{openCount}</span> open markets, funded by the House
          </p>
        </Card>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label}>
            <dt className="sr-only">{t.label}</dt>
            <dd className="h-full">
              <StatTile {...t} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Card label="Open markets by category" aside={`${openCount} total`}>
          {byCategory.length === 0 ? (
            <NoMarkets className="py-6" />
          ) : (
            <ul>
              {byCategory.map((c, i) => (
                <li key={c.id} className={cn("grid grid-cols-[1fr_3rem_2rem] items-center gap-x-4 py-2.5 sm:grid-cols-[8rem_1fr_3rem_2rem]", i > 0 && "border-t border-cocoa/10")}>
                  <span className="flex items-center gap-2.5 text-sm">
                    <Swatch color={CATEGORY_COLOR[c.id]} />
                    {CATEGORY_META[c.id].label}
                  </span>
                  <PixelBar value={c.count / totalOpen} color={CATEGORY_COLOR[c.id]} label={`${CATEGORY_META[c.id].label} share`} className="mt-0 max-sm:hidden" />
                  <span className="num text-right text-sm text-mauve">{Math.round((c.count / totalOpen) * 100)}%</span>
                  <span className="num text-right text-sm">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card label="Settled by outcome" aside={`${settled.length} settled`}>
          <ul className="space-y-4">
            {outcomes.map((o) => (
              <li key={o.id}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-2.5 font-semibold">
                    <Swatch color={OUTCOME_META[o.id].color} />
                    {OUTCOME_META[o.id].label}
                  </span>
                  <span className="num">
                    {o.count}
                    <span className="ml-2 text-mauve">{settled.length ? Math.round((o.count / settled.length) * 100) : 0}%</span>
                  </span>
                </div>
                <PixelBar value={settled.length ? o.count / settled.length : 0} color={OUTCOME_META[o.id].color} label={`${OUTCOME_META[o.id].label} share`} />
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs leading-relaxed text-mauve">INVALID pays YES at the final mark and NO at one minus the mark.</p>
        </Card>
      </div>

      <Card label="Daily volume" aside="Last 14 days, UTC" className="mt-3">
        <div className="flex h-48 items-end gap-1 sm:gap-2" role="img" aria-label="Daily traded volume over the last 14 days">
          {days.map((d, i) => (
            <div key={d.t} className="flex h-full min-w-0 flex-1 flex-col justify-end">
              <span className="num mb-1 hidden text-center text-[10px] text-mauve md:block">{formatUsdCompact(d.v)}</span>
              <div
                className="w-full"
                style={{ ...pixels(i === days.length - 1 ? "rgb(var(--petal-hot))" : "rgb(var(--cocoa))"), height: `${Math.max(2, (d.v / maxDay) * 100)}%` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-1 border-t border-cocoa/10 pt-2 sm:gap-2">
          {days.map((d, i) => (
            <span key={d.t} className={cn("min-w-0 flex-1 truncate text-center text-[10px] text-mauve", i % 3 !== 1 && "max-sm:invisible")}>
              <span className="max-sm:hidden">{dayFmt.format(new Date(d.t * 1000))}</span>
              <span className="sm:hidden">{new Date(d.t * 1000).getUTCDate()}</span>
            </span>
          ))}
        </div>
      </Card>

      <div className="mt-10 flex justify-center">
        <ButtonLink href="/markets" variant="dark" arrow>
          Open markets
        </ButtonLink>
      </div>
    </div>
  );
}
