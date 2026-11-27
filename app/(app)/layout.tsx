// Wallet modal base styles first so the Kondora overrides in app.css win.
import "@solana/wallet-adapter-react-ui/styles.css";
import "./app.css";

import type { Viewport } from "next";
import type { ReactNode } from "react";

import { AppBackdrop } from "@/components/app/app-backdrop";
import { AppProviders } from "@/components/app/app-providers";
import { AppHeader } from "@/components/app/app-header";
import { StatsRibbon } from "@/components/app/stats-ribbon";
import { StatusBar } from "@/components/app/status-bar";
import { TabBar } from "@/components/app/tab-bar";
import { getSearchIndex, getStats } from "@/lib/data";
import { PreconnectConvex } from "@/lib/preconnect";

/** Edge-to-edge when installed: the header and tab bar pad for the notch and home indicator. */
export const viewport: Viewport = {
  themeColor: "#320713", // --plum
  viewportFit: "cover",
};

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [stats, searchItems] = await Promise.all([getStats(), getSearchIndex()]);

  return (
    <AppProviders>
      <PreconnectConvex />
      <AppBackdrop />
      <AppHeader searchItems={searchItems} />
      <StatsRibbon stats={stats} />
      <main id="main" data-app-shell className="mx-auto w-full max-w-[100rem] px-3 pb-[calc(var(--app-bottom-h)+2rem)] pt-4 sm:px-5 sm:pt-6">
        {children}
      </main>
      <StatusBar />
      <TabBar />
    </AppProviders>
  );
}
