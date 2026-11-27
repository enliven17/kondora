import type { MetadataRoute } from "next";

/** Installable trading app. Colors are the --bg and --plum tokens from app/globals.css. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kondora",
    short_name: "Kondora",
    description: "Leveraged prediction markets on Solana.",
    id: "/markets",
    start_url: "/markets",
    scope: "/",
    display: "standalone",
    background_color: "#1B0A0E",
    theme_color: "#320713",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
