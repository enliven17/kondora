import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Light card used by every data block on the agents and stats pages. */
export const CARD = "rounded-[10px] border border-cocoa/10 bg-white/70 text-cocoa";

/** Square pixel fill drawn with CSS masks: 3px cells, 1px gaps. */
export const pixels = (color: string): CSSProperties => ({
  backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 3px, transparent 3px 4px)`,
  WebkitMaskImage: "repeating-linear-gradient(0deg, #000 0 3px, transparent 3px 4px)",
  maskImage: "repeating-linear-gradient(0deg, #000 0 3px, transparent 3px 4px)",
});

export function PixelBar({ value, color = "rgb(var(--cocoa))", label, className }: { value: number; color?: string; label: string; className?: string }) {
  const share = Math.max(0, Math.min(1, value));
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className={cn("mt-2 h-[10px] bg-cocoa/[0.07]", className)}>
      <div className="h-full" style={{ ...pixels(color), width: `${share > 0 ? Math.max(2, share * 100) : 0}%` }} />
    </div>
  );
}

/** Small label over a value, the way every data card reads. */
export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-micro uppercase text-mauve">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

export function StatTile({ label, value, note, tone }: { label: string; value: string; note: string; tone?: string }) {
  return (
    <div className={cn(CARD, "h-full p-5")}>
      <p className="text-micro uppercase text-mauve">{label}</p>
      <p className={cn("num mt-3 text-[clamp(1.9rem,4vw,2.6rem)] leading-none", tone)}>{value}</p>
      <p className="mt-3 text-xs text-mauve">{note}</p>
    </div>
  );
}
