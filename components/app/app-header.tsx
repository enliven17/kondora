"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import type { SearchItem } from "@/lib/data";
import { cn } from "@/lib/utils";
import { AppLogo } from "./app-logo";
import { MarketSearch, SearchIcon } from "./market-search";
import { WalletButton } from "./wallet-button";

/** Main app sections: header nav from md up, bottom tab bar below. */
export const APP_NAV = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
] as const;

export type AppNavHref = (typeof APP_NAV)[number]["href"];

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="m5 5 10 10M15 5 5 15" />
    </svg>
  );
}

const iconButton =
  "grid size-10 shrink-0 place-items-center rounded border border-line/10 bg-plum text-fg transition-colors hover:bg-cocoa";

export function AppHeader({ searchItems }: { searchItems: SearchItem[] }) {
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);

  // Close overlays on navigation.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setSearchOpen(false);
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-line/10 bg-plum/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <div className="mx-auto flex h-[var(--app-header-h)] max-w-[100rem] items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <AppLogo className="mr-1 shrink-0" />

        <nav aria-label="App" className="hidden items-center gap-1 md:flex">
          {APP_NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href) ? "page" : undefined}
              className={cn(
                "rounded px-3 py-2 text-sm font-medium transition-colors",
                isActive(n.href) ? "bg-fg/10 text-fg" : "text-muted hover:text-fg",
              )}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="flex min-w-0 flex-1 justify-center px-2">
          <MarketSearch items={searchItems} shortcut className="hidden w-full max-w-md md:block" />
        </div>

        <button
          type="button"
          className={cn(iconButton, "md:hidden")}
          aria-label={searchOpen ? "Close search" : "Search markets"}
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen((v) => !v)}
        >
          {searchOpen ? <CloseIcon /> : <SearchIcon />}
        </button>
        <WalletButton label="Connect wallet" shortLabel="Connect" className="shrink-0" />
      </div>

      {searchOpen && (
        <div className="border-t border-line/10 px-3 py-2.5 md:hidden">
          <MarketSearch items={searchItems} autoFocus onNavigate={() => setSearchOpen(false)} />
        </div>
      )}
    </header>
  );
}
