# Fees Checker

Paste a wallet address and see your claimable creator fees across **Clanker**, **Montra**, and **Bankr** — on every chain each market supports. Read-only: no wallet connection, no signature, no account. Every result row links straight to that token's own page on the market so you can claim there.

- **Clanker** — per-token waiting fees across all live chains (Base, BNB Chain, Monad, Robinhood Chain, X Layer, Arc, Elysium), Base totals cross-checked on-chain against FeeEscrow v5 / FeeLocker v4. Claim buttons open the token's admin page.
- **Montra** — creator fees per token on Elysium, shown in the pool's actual pair currency (a MONTRA-paired token shows MONTRA fees, not HYPE), with a separate subtotal per currency and splitter/holder-routed fees shown separately.
- **Bankr** — Doppler + Hook launches and Launch v3 tokens across Base, Robinhood Chain, Arbitrum, Arc, Ethereum, BNB Chain, and Elysium.

Website: Fees Checker (X: [@FeesChecker_](https://x.com/FeesChecker_))

## How it works

1. Paste the wallet address that launched your tokens.
2. The server checks all three markets live (no data is stored).
3. Results are grouped by market, chain, and token, with USD estimates where a reliable price exists. Claim via the button on each row — claiming always happens on the market's own site, and funds always go to the fee owner.

## Source layout

This is the source of the Fees Checker web app as built on the Muse TypeScript space runtime:

- `client/` — React 19 client (Vite-style build via `@hatch/space-sdk/build`)
- `server/src/actions.ts` — server actions: live fee reads for all three markets
- `server/src/schema.ts` — stateless checker, no tables
- `drizzle/` — SQL migrations (empty schema; nothing is stored)
- `client/src/assets/` — market logos + Fees Checker logo

## Run

```bash
bun install
bun run typecheck
bun run build
```

> Note: `@hatch/space-sdk` is referenced as a local file dependency from the Muse runtime (`file:/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz`). Running this source outside the Muse space runtime requires providing that SDK yourself.

## Safety

Fees Checker only reads public data. It never asks for a private key or seed phrase, never connects to a wallet, and cannot move funds. If any site ever asks for your seed phrase to "claim fees", leave immediately.
