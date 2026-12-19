# Fees Checker

Paste a wallet address and see your claimable creator fees across **Clanker**, **Montra**, **Bankr**, **Pons**, and **Flaunch** — on every chain each market supports. Read-only: no wallet connection, no signature, no account. Every result row links straight to that token's own page on the market so you can claim there.

- **Clanker** — per-token waiting fees across all live chains (Base, BNB Chain, Monad, Robinhood Chain, X Layer, Arc, Elysium), Base totals cross-checked on-chain against FeeEscrow v5 / FeeLocker v4. Claim buttons open the token's admin page.
- **Montra** — creator fees per token on Elysium, shown in the pool's actual pair currency (a MONTRA-paired token shows MONTRA fees, not HYPE), with a separate subtotal per currency and splitter/holder-routed fees shown separately.
- **Bankr** — Doppler + Hook launches and Launch v3 tokens across Base, Robinhood Chain, Arbitrum, Arc, Ethereum, BNB Chain, and Elysium.
- **Pons** — Robinhood Chain only. Claimable fee-escrow balances read on-chain per stack (v2/v3) in the pair asset (ETH, USDG, tokenized stocks), plus per-token pending-sweep estimates (70% of the trade fee + full creator tax) from the curve/hook. v1 tokens are counted but not read.

Website: Fees Checker (X: [@FeesChecker_](https://x.com/FeesChecker_))

## How it works

1. Paste the wallet address that launched your tokens.
2. The server checks all five markets live (no data is stored).
3. Results are grouped by market, chain, and token, with USD estimates where a reliable price exists. Claim via the button on each row — claiming always happens on the market's own site, and funds always go to the fee owner.

## Stack

Next.js 15 (App Router) + React 19 + Tailwind CSS 4. All market reads happen
server-side in `app/api/check/route.ts` (the Clanker API sends no CORS headers,
so the browser cannot call it directly). The page itself is a static client
component that POSTs the pasted address to `/api/check`.

## Source layout

- `app/page.tsx` — the whole site: header, hero, checker, markets, partners, how-it-works, features, FAQ, footer
- `app/api/check/route.ts` — POST `/api/check` route handler (`maxDuration = 60`)
- `lib/fees.ts` — the fee-checking logic: Clanker (on-chain + API), Montra, Bankr, Pons (profile API + on-chain escrow/pending), Flaunch (on-chain FeeEscrow ETH), CoinGecko ETH/USD
- `app/globals.css` — Tailwind theme + brand tokens
- `public/` — market logos + Fees Checker logo

## Run locally

```bash
bun install
bun run typecheck
bun run build
bun run start
```

## Deploy

Import this repo into Vercel. Framework preset: **Next.js** (auto-detected, no
`vercel.json` needed). No environment variables are required.

Caveat: a Montra check for a wallet with close to 200 launched tokens fetches
up to 200 token details and can approach the 60-second serverless limit on
Vercel. For typical wallets with a handful of tokens, a check finishes in a
few seconds.

## Safety

Fees Checker only reads public data. It never asks for a private key or seed phrase, never connects to a wallet, and cannot move funds. If any site ever asks for your seed phrase to "claim fees", leave immediately.
