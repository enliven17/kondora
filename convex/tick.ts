"use node";
// One cheap heartbeat for chain upkeep: crank (liquidations, force closes,
// sweeps) then indexer (prices, ticks, trades). Runs every few minutes to stay
// inside the free plan's action compute.

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { runCrank } from "./crank";
import { runIndexer } from "./indexer";

export const run = internalAction({
  args: {},
  handler: async (ctx) => {
    if (process.env.KONDORA_BACKEND_OFF === "1" || !process.env.CRANK_SECRET) return "off";
    const token = await ctx.runMutation(internal.markets.acquireLock, { name: "tick", ttlMs: 4 * 60_000 });
    if (!token) return "locked";
    const out: string[] = [];
    try {
      try {
        out.push(await runCrank(ctx));
      } catch (e) {
        out.push(`crank: ${String(e).slice(0, 120)}`);
      }
      try {
        out.push(await runIndexer(ctx));
      } catch (e) {
        out.push(`indexer: ${String(e).slice(0, 120)}`);
      }
      return out.join(" | ");
    } finally {
      await ctx.runMutation(internal.markets.releaseLock, { name: "tick", token });
    }
  },
});

