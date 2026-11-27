"use client";

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";

import type { Side } from "@/lib/types";
import { cn } from "@/lib/utils";
import { SIDE_EVENT } from "./bet-panel";
import { MobileBetBar } from "./mobile-bet-bar";

/** Matches Tailwind's max-md: phones get the sheet, tablets keep scrolling to the inline panel. */
const PHONE = "(max-width: 767.98px)";
const DISMISS_PX = 80;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface BetSheetProps {
  /** Open markets only: a closed market shows its notice inline, with no bar. */
  enabled: boolean;
  yesPrice: number;
  children: ReactNode;
}

/**
 * Hosts the one bet panel. From md up it is the inline #bet block, unchanged. Below md it becomes a bottom
 * sheet opened from the sticky YES / NO bar, so the panel keeps its state between opens.
 */
export function BetSheet({ enabled, yesPrice, children }: BetSheetProps) {
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);

  const choose = (side: Side, trigger: HTMLButtonElement) => {
    window.dispatchEvent(new CustomEvent<Side>(SIDE_EVENT, { detail: side }));
    if (window.matchMedia(PHONE).matches) {
      returnFocus.current = trigger;
      setOpen(true);
    } else {
      document.getElementById("bet")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!open || !sheet) return;
    const root = document.documentElement;
    const media = window.matchMedia(PHONE);
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    sheet.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab") return;
      const items = Array.from(sheet.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === sheet)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const onMedia = () => !media.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    media.addEventListener("change", onMedia);
    return () => {
      root.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
      media.removeEventListener("change", onMedia);
      returnFocus.current?.focus({ preventScroll: true });
    };
  }, [open]);

  // Swipe the grabber down to dismiss. Styles are set directly so dragging never re-renders the panel.
  const onDragStart = (e: PointerEvent<HTMLDivElement>) => {
    // Capturing from the Close button would retarget its click to this row.
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { y: e.clientY, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: PointerEvent<HTMLDivElement>) => {
    const sheet = sheetRef.current;
    if (!drag.current || !sheet) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    sheet.style.transition = "none";
    sheet.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onDragEnd = () => {
    const sheet = sheetRef.current;
    const dy = drag.current?.dy ?? 0;
    drag.current = null;
    if (!sheet) return;
    sheet.style.transition = "";
    sheet.style.transform = "";
    if (dy > DISMISS_PX) setOpen(false);
  };

  return (
    <>
      {enabled && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className={cn(
            "fixed inset-0 z-50 bg-ink/60 backdrop-blur-sm transition-opacity duration-300 md:hidden",
            open ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
      )}
      <div
        ref={sheetRef}
        id="bet"
        data-lenis-prevent
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-labelledby={open ? "bet-title" : undefined}
        tabIndex={open ? -1 : undefined}
        className={cn(
          "scroll-mt-[calc(var(--app-header-h)+1rem)] lg:self-start lg:rounded-xl [@media(min-width:1024px)_and_(min-height:960px)]:sticky [@media(min-width:1024px)_and_(min-height:960px)]:top-[calc(var(--app-header-h)+1rem)]",
          enabled && [
            "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:max-h-[calc(100dvh-env(safe-area-inset-top)-2rem)]",
            "max-md:overflow-y-auto max-md:overscroll-contain max-md:rounded-t-xl max-md:border-t max-md:border-line/10 max-md:bg-panel",
            "max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-2xl max-md:outline-none",
            "max-md:transition-[transform,visibility] max-md:duration-300 max-md:ease-enter",
            "max-md:[&>section]:rounded-none max-md:[&>section]:border-0 max-md:[&>section]:bg-transparent",
            open ? "max-md:translate-y-0" : "max-md:invisible max-md:translate-y-full",
          ],
        )}
      >
        {enabled && (
          <div
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            className="sticky top-0 z-10 grid touch-none grid-cols-[1fr_auto_1fr] items-center bg-panel px-2 md:hidden"
          >
            <span />
            <span aria-hidden="true" className="h-1 w-10 rounded-xs bg-fg/20" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-11 min-w-11 justify-self-end rounded-sm px-3 text-sm font-medium text-muted transition-colors hover:text-fg"
            >
              Close
            </button>
          </div>
        )}
        {children}
      </div>
      {enabled && <MobileBetBar yesPrice={yesPrice} onChoose={choose} />}
    </>
  );
}
