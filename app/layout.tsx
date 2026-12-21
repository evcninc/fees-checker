import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fees Checker — Claimable Creator Fees Across Clanker, Montra, Bankr, Pons & Flaunch",
  description:
    "Fees Checker — paste a wallet address and see claimable creator fees across Clanker, Montra, Bankr, Pons, and Flaunch on every supported chain. Read-only, no wallet connection.",
  icons: { icon: "/fees-checker-logo.webp" },
  other: {
    "virtual-protocol-site-verification": "ba1a998070c649ae37342a30c6280f84",
    "flaunch-site-verification": "0xD369c6aE620b8465c1CAB495017DC0449b5C14C5",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
