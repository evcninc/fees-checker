import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fees Checker — Claimable Creator Fees Across Clanker, Montra & Bankr",
  description:
    "Fees Checker — paste a wallet address and see claimable creator fees across Clanker, Montra, and Bankr on every supported chain. Read-only, no wallet connection.",
  icons: { icon: "/fees-checker-logo.webp" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
