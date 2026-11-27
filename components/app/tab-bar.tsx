"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { APP_NAV, type AppNavHref } from "./app-header";

const ICONS: Record<AppNavHref, ReactNode> = {
  "/markets": (
    <>
      <path d="M3 16.5h14" />
      <path d="M5.5 13.5v-4M10 13.5V5M14.5 13.5V8" />
    </>
  ),
  "/portfolio": (
    <>
      <rect x="3" y="6" width="14" height="10.5" rx="2" />
      <path d="M7.5 6V4.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V6M3 10.5h14" />
    </>
  ),
};

/** Bottom tab bar on phones, in place of the status bar. Hidden from md up, where the header nav shows. */
export function TabBar() {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      aria-label="App"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line/10 bg-ink/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid h-[var(--app-tabbar-h)] max-w-md grid-cols-2 px-3">
        {APP_NAV.map((n) => {
          const active = isActive(n.href);
          return (
            <li key={n.href} className="flex">
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors active:scale-[0.97]",
                  active ? "text-fg" : "text-muted hover:text-fg",
                )}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-sm transition-colors", active && "bg-fg/10")}>
                  <svg
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {ICONS[n.href]}
                  </svg>
                </span>
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
