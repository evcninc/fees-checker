// Fee Checker — all reads happen server-side (the browser cannot fetch
// these hosts directly; the Clanker API sends no CORS headers). The
// Next.js route handler in app/api/check/route.ts calls checkFees() below.
// One check covers the five markets in parallel; a failing market never
// sinks the others.
//
// Sources (verified live 11 Dec 2026, see DATA-PLAN.md):
// - Clanker (7 chains, docs.clanker.world FAQ + v5 SDK page, verified
//   live 11 Dec 2026): v5 launches are open on Base 8453, BNB Chain 56,
//   Monad 143, Robinhood Chain 4663, X Layer 196, Arc 5042 and Elysium
//   99901. Ethereum/Arbitrum/Unichain/Abstract/Solana are retired —
//   clanker.world hides those tokens from its API and their token pages
//   404, so there is no claim page to link to. Reads: Base on-chain
//   eth_call (v4 FeeLocker availableFees + v5 FeeEscrow owed, aggregate
//   ground truth) plus the clanker.world API
//   GET /api/wallet/<addr>/unclaimed-rewards, which returns per-token
//   waiting fees across ALL 7 chains (chainId on each token; verified
//   with a waiting-fee example on every chain) and each token's own
//   claimHref (/clanker/<token>/admin) — where the Claim button must go,
//   never the homepage.
// - Montra (Elysium 99901): api.montramarkets.xyz token list + per-token
//   detail; claimable = creatorFees - creatorClaimed, denominated in each
//   pool's QUOTE (pair) token — HYPE, MONTRA, KNTQ, wNVDAx, ... — read
//   per token from detail.quote {symbol,address,decimals,usd}. Never
//   assume HYPE. Totals are grouped per quote currency, never summed
//   across currencies. recipientKind: creator (directly claimable),
//   holders (distributor), splitter (splitter contract), wallet (another
//   wallet) — only creator (or wallet==pasted address) is claimable here.
// - Montra: Elysium (99901) only — docs (montraxyz.com) describe a
//   single-chain launchpad and the API has no chain dimension.
// - Bankr: launches on Robinhood Chain (default), Base, Arbitrum
//   (Doppler; some Arbitrum launches served by Launch v3) and Arc
//   (Launch v3), per docs.bankr.bot; the Launch SDK/Hook adds Ethereum
//   and BNB Chain. Verified live: GET /public/doppler/creator-fees
//   already returns tokens across base/robinhood/arbitrum/bnb/arc/
//   mainnet in one call. Launch v3 tokens (Arc, Elysium, Arbitrum) are
//   NOT in creator-fees; they are discovered via
//   GET /launches?launcher=<addr>&provider=bankr_v3 and read per token
//   via GET /launch-v3/<token>/fees?account=<addr> (both verified).
// - Pons (Robinhood Chain 4663 only, docs.ponsfamily.com, verified
//   live 13 Dec 2026): launches from GET ponsfamily.com/api/profile/
//   <wallet> (deployer-keyed; each launch carries protocol, stage,
//   quote asset, curve/poolId, factory and fees.creatorRecipient).
//   Claimable now = fee-escrow balances read on-chain per stack
//   (v3, v2, archived v2, legacy v2 — balances are per stack):
//   balanceOf(wallet) for ETH, balanceOfToken(wallet, asset) for
//   ERC-20 quote assets and buyback-vest releases of the launched
//   token. Fees still accruing (curve quoteFeeBalance +
//   creatorTaxBalance before graduation, hook pendingFees +
//   pendingCreatorTax after) are shown per token as a pending-sweep
//   estimate: creator share is 70% of the 1% trade fee plus 100% of
//   the creator tax, halved on the quote side when buyback is on.
//   v1 tokens (Uniswap v3 pool + locker) have no escrow read, so
//   only their count is reported. USD from the profile quoteUsd map.
// - Flaunch (Base 8453, Ethereum 1, Arbitrum 42161, Unichain 130,
//   Robinhood Chain 4663; docs.flaunch.gg + flayerlabs/flaunch-sdk
//   addresses.ts, verified live 19 Dec 2026): creator revenue accrues
//   in the FeeEscrow, paid in ETH. Legacy single-token escrow
//   balances(address) plus v1.3.1 multi-token escrow
//   balances(address,token) for native ETH (zero address) and flETH
//   keys, read on-chain per chain. Verified with the FLAY royalty
//   wallet 0x673A...75D9 holding ~0.19 ETH claimable on Base legacy
//   escrow. Claim link goes to flaunch.gg (connect creator wallet).
// - CoinGecko ETH/USD for valuing ETH/WETH amounts. HYPE is never
//   converted to USD (no reliable price source for it).

import { z } from "zod";

export const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const ZERO = "0x0000000000000000000000000000000000000000";
const WETH_BASE = "0x4200000000000000000000000000000000000006";
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const CLANKER_V4_LOCKER = "0xF3622742b1E446D92e45E22923Ef11C2fcD55D68";
const CLANKER_V5_ESCROW = "0x5dd237d1f716C65426CCd2FAe82B95109825FA61";
const BASE_RPC = "https://mainnet.base.org";
const MONTRA_API = "https://api.montramarkets.xyz/api";
const BANKR_API = "https://api.bankr.bot";
const MONTRA_DETAIL_CAP = 200;
const PONS_API = "https://ponsfamily.com/api";
const ROBINHOOD_RPC = "https://rpc.mainnet.chain.robinhood.com";
const PONS_TOKEN_CAP = 100;

const sectionError = z.object({
  status: z.literal("error"),
  error: z.string(),
});

const clankerBalance = z.object({
  version: z.enum(["v4", "v5"]),
  currency: z.enum(["ETH", "WETH", "USDC"]),
  currencyAddress: z.string(),
  amountRaw: z.string(),
  decimals: z.number(),
  amount: z.string(),
  usd: z.number().nullable(),
});

// Per-token breakdown from the Clanker API. `claimUrl` is the token's own
// admin page on clanker.world — the only place its fees can be claimed.
const clankerToken = z.object({
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  version: z.string(),
  chainId: z.number(),
  chainName: z.string(),
  claimUrl: z.string(),
  waitingUsd: z.number().nullable(),
  amounts: z.array(
    z.object({
      symbol: z.string(),
      amount: z.string(),
      waitingUsd: z.number().nullable(),
    }),
  ),
});

const montraToken = z.object({
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  poolId: z.string(),
  recipientKind: z.string(),
  recipient: z.string(),
  // The pool's pair (quote) token — fees are paid in THIS currency.
  quoteSymbol: z.string(),
  quoteAddress: z.string(),
  quoteDecimals: z.number(),
  quoteUsd: z.number().nullable(),
  claimableRaw: z.string(),
  claimableAmount: z.string(),
  // USD estimate from quote.usd; null for HYPE (its quote.usd is the
  // Hyperliquid hypercore price, a different token — never converted)
  // and when the API gives no quote price.
  usd: z.number().nullable(),
  lifetimeRaw: z.string(),
  claimedRaw: z.string(),
});

const montraQuoteTotal = z.object({
  symbol: z.string(),
  address: z.string(),
  decimals: z.number(),
  amountRaw: z.string(),
  amount: z.string(),
  usd: z.number().nullable(),
});

const bankrToken = z.object({
  tokenAddress: z.string(),
  name: z.string(),
  symbol: z.string(),
  chain: z.string(),
  share: z.string().nullable(),
  source: z.string().nullable(),
  token0Label: z.string(),
  token1Label: z.string(),
  claimable0: z.string(),
  claimable1: z.string(),
  claimed0: z.string(),
  claimed1: z.string(),
});

const ponsBalance = z.object({
  stack: z.string(),
  symbol: z.string(),
  address: z.string(),
  decimals: z.number(),
  amountRaw: z.string(),
  amount: z.string(),
  usd: z.number().nullable(),
});

// Per-token fees still accruing on the curve/hook, not yet swept into
// the escrow — an estimate of the creator share, labelled pending.
const ponsToken = z.object({
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  protocol: z.string(),
  stage: z.string(),
  quoteSymbol: z.string(),
  quoteAddress: z.string(),
  quoteDecimals: z.number(),
  pendingRaw: z.string(),
  pendingAmount: z.string(),
  pendingUsd: z.number().nullable(),
  claimUrl: z.string(),
});

const flaunchBalance = z.object({
  chainId: z.number(),
  chainName: z.string(),
  escrow: z.string(),
  amountRaw: z.string(),
  amount: z.string(),
  usd: z.number().nullable(),
});

const checkResponse = z.object({
  address: z.string(),
  checkedAt: z.string(),
  ethUsd: z.number().nullable(),
  clanker: z.union([
    z.object({
      status: z.literal("ok"),
      balances: z.array(clankerBalance),
      tokens: z.array(clankerToken),
      // False when the Clanker API token list could not be read; the
      // on-chain balances above still stand on their own.
      tokensAvailable: z.boolean(),
      totalUsd: z.number().nullable(),
    }),
    sectionError,
  ]),
  montra: z.union([
    z.object({
      status: z.literal("ok"),
      tokenCount: z.number(),
      checkedCount: z.number(),
      truncated: z.boolean(),
      claimable: z.array(montraToken),
      holders: z.array(montraToken),
      splitter: z.array(montraToken),
      wallet: z.array(montraToken),
      totalsByQuote: z.array(montraQuoteTotal),
      totalUsd: z.number().nullable(),
    }),
    sectionError,
  ]),
  bankr: z.union([
    z.object({
      status: z.literal("ok"),
      tokenCount: z.number(),
      tokens: z.array(bankrToken),
      totalWeth: z.string(),
      totalUsd: z.number().nullable(),
    }),
    sectionError,
  ]),
  pons: z.union([
    z.object({
      status: z.literal("ok"),
      tokenCount: z.number(),
      checkedCount: z.number(),
      truncated: z.boolean(),
      // v1 launches have no escrow balance to read; count only.
      v1Count: z.number(),
      // Tokens whose fees route to holders, not the creator.
      holdersCount: z.number(),
      balances: z.array(ponsBalance),
      tokens: z.array(ponsToken),
      totalUsd: z.number().nullable(),
      pendingUsd: z.number().nullable(),
    }),
    sectionError,
  ]),
  flaunch: z.union([
    z.object({
      status: z.literal("ok"),
      balances: z.array(flaunchBalance),
      totalEth: z.string(),
      totalUsd: z.number().nullable(),
    }),
    sectionError,
  ]),
});

export type CheckResponse = z.infer<typeof checkResponse>;

/** Runs the full fee check for one wallet address. All reads are server-side. */
export async function checkFees(address: string): Promise<CheckResponse> {
  const [ethUsd, clanker, montra, bankr, pons, flaunch] = await Promise.all([
    fetchEthUsd(),
    checkClanker(address).catch((e: unknown) => ({
      status: "error" as const,
      error: errText(e, "Could not read Base. Try again in a moment."),
    })),
    checkMontra(address).catch((e: unknown) => ({
      status: "error" as const,
      error: errText(e, "Could not reach the Montra API. Try again in a moment."),
    })),
    checkBankr(address).catch((e: unknown) => ({
      status: "error" as const,
      error: errText(e, "Could not reach the Bankr API. Try again in a moment."),
    })),
    checkPons(address).catch((e: unknown) => ({
      status: "error" as const,
      error: errText(e, "Could not reach Pons. Try again in a moment."),
    })),
    checkFlaunch(address).catch((e: unknown) => ({
      status: "error" as const,
      error: errText(e, "Could not read Flaunch escrows. Try again in a moment."),
    })),
  ]);

  // Fill in USD values now that the ETH price is known.
  if (clanker.status === "ok") {
    let total = 0;
    let any = false;
    for (const b of clanker.balances) {
      b.usd = usdValue(b.currency, b.amount, ethUsd);
      if (b.usd != null) {
        total += b.usd;
        any = true;
      }
    }
    // checkClanker sets totalUsd from the API's per-token USD sum
    // across all chains when available; the on-chain Base total is
    // the fallback (API down or nothing priced).
    if (clanker.totalUsd == null) clanker.totalUsd = any ? total : null;
  }
  if (flaunch.status === "ok") {
    let total = 0;
    let any = false;
    for (const b of flaunch.balances) {
      b.usd = usdValue("ETH", b.amount, ethUsd);
      if (b.usd != null) { total += b.usd; any = true; }
    }
    flaunch.totalUsd = any ? total : null;
  }
  if (bankr.status === "ok") {
    bankr.totalUsd =
      ethUsd != null ? Number(bankr.totalWeth) * ethUsd : null;
  }

  return {
    address,
    checkedAt: new Date().toISOString(),
    ethUsd,
    clanker,
    montra,
    bankr,
    pons,
    flaunch,
  };
}

function errText(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return `${fallback} (${e.message})`;
  return fallback;
}

function usdValue(
  currency: "ETH" | "WETH" | "USDC",
  amount: string,
  ethUsd: number | null,
): number | null {
  const n = Number(amount);
  if (!Number.isFinite(n)) return null;
  if (currency === "USDC") return n;
  return ethUsd != null ? n * ethUsd : null;
}

/** Format a raw integer amount (string) with the given decimals, exact. */
function formatUnits(raw: string, decimals: number): string {
  const neg = raw.startsWith("-");
  const digits = (neg ? raw.slice(1) : raw).padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals) || "0";
  const frac = decimals > 0 ? digits.slice(digits.length - decimals).replace(/0+$/, "") : "";
  return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(20_000),
    headers: { accept: "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchEthUsd(): Promise<number | null> {
  try {
    const data = (await fetchJson(
      "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
    )) as { ethereum?: { usd?: number } };
    const usd = data.ethereum?.usd;
    return typeof usd === "number" && usd > 0 ? usd : null;
  } catch {
    return null;
  }
}

// ---------- Clanker (Base, on-chain) ----------

function padAddress(addr: string): string {
  return addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
}

async function ethCall(to: string, data: string): Promise<bigint> {
  const out = (await fetchJson(BASE_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to, data }, "latest"],
    }),
  })) as { result?: string; error?: { message?: string } };
  if (out.error) throw new Error(out.error.message ?? "RPC error");
  if (!out.result || out.result === "0x") return 0n;
  return BigInt(out.result);
}

async function checkClanker(address: string) {
  const who = padAddress(address);
  const reads: Array<{
    version: "v4" | "v5";
    currency: "ETH" | "WETH" | "USDC";
    currencyAddress: string;
    decimals: number;
    call: Promise<bigint>;
  }> = [
    {
      version: "v4",
      currency: "WETH",
      currencyAddress: WETH_BASE,
      decimals: 18,
      call: ethCall(CLANKER_V4_LOCKER, `0x8296535a${who}${padAddress(WETH_BASE)}`),
    },
    {
      version: "v4",
      currency: "USDC",
      currencyAddress: USDC_BASE,
      decimals: 6,
      call: ethCall(CLANKER_V4_LOCKER, `0x8296535a${who}${padAddress(USDC_BASE)}`),
    },
    {
      version: "v5",
      currency: "ETH",
      currencyAddress: ZERO,
      decimals: 18,
      call: ethCall(CLANKER_V5_ESCROW, `0x28079e4a${who}${padAddress(ZERO)}`),
    },
    {
      version: "v5",
      currency: "WETH",
      currencyAddress: WETH_BASE,
      decimals: 18,
      call: ethCall(CLANKER_V5_ESCROW, `0x28079e4a${who}${padAddress(WETH_BASE)}`),
    },
    {
      version: "v5",
      currency: "USDC",
      currencyAddress: USDC_BASE,
      decimals: 6,
      call: ethCall(CLANKER_V5_ESCROW, `0x28079e4a${who}${padAddress(USDC_BASE)}`),
    },
  ];
  const [values, tokenList] = await Promise.all([
    Promise.all(reads.map((r) => r.call)),
    fetchClankerTokens(address),
  ]);
  const balances = reads.map((r, i) => {
    const raw = values[i] ?? 0n;
    return {
      version: r.version,
      currency: r.currency,
      currencyAddress: r.currencyAddress,
      amountRaw: raw.toString(),
      decimals: r.decimals,
      amount: formatUnits(raw.toString(), r.decimals),
      usd: null as number | null,
    };
  });
  const apiUsd = tokenList.tokens.reduce(
    (sum, t) => sum + (t.waitingUsd ?? 0),
    0,
  );
  return {
    status: "ok" as const,
    balances,
    tokens: tokenList.tokens,
    tokensAvailable: tokenList.available,
    // Cross-chain USD total from the API; null lets the handler fall
    // back to the on-chain Base total.
    totalUsd: (apiUsd > 0 ? apiUsd : null) as number | null,
  };
}

// Every chain Clanker v5 launches on (docs.clanker.world), verified
// live against the unclaimed-rewards API on 11 Dec 2026.
const CLANKER_CHAINS: Record<number, string> = {
  8453: "Base",
  56: "BNB Chain",
  143: "Monad",
  4663: "Robinhood Chain",
  196: "X Layer",
  5042: "Arc",
  99901: "Elysium",
};

interface ClankerApiToken {
  address: string;
  name?: string;
  symbol?: string;
  version?: string;
  chainId?: number;
  claimHref?: string;
  waitingUsd?: number;
  amounts?: Array<{
    currency?: string;
    symbol?: string;
    decimals?: number;
    waiting?: string;
    waitingUsd?: number;
  }>;
}

/**
 * Per-token unclaimed rewards from the Clanker API (server-side, so the
 * API's missing CORS headers don't matter). Best-effort: on any failure
 * the caller still shows the on-chain aggregate balances.
 */
async function fetchClankerTokens(
  address: string,
): Promise<{ tokens: z.infer<typeof clankerToken>[]; available: boolean }> {
  try {
    const data = (await fetchJson(
      `https://www.clanker.world/api/wallet/${address}/unclaimed-rewards`,
    )) as { tokens?: ClankerApiToken[] };
    const tokens: z.infer<typeof clankerToken>[] = [];
    for (const t of data.tokens ?? []) {
      if (!ADDRESS_RE.test(t.address)) continue;
      const amounts = (t.amounts ?? [])
        .filter((a) => a.waiting != null && a.waiting !== "0")
        .map((a) => ({
          symbol: a.symbol ?? "?",
          amount: formatUnits(
            a.waiting ?? "0",
            typeof a.decimals === "number" ? a.decimals : 18,
          ),
          waitingUsd:
            typeof a.waitingUsd === "number" && a.waitingUsd > 0
              ? a.waitingUsd
              : null,
        }));
      if (amounts.length === 0) continue;
      // The API hands back the token's own claim page; only trust the
      // expected /clanker/<address>/admin shape, else build it.
      const claimPath =
        t.claimHref === `/clanker/${t.address}/admin`
          ? t.claimHref
          : `/clanker/${t.address}/admin`;
      const chainId = typeof t.chainId === "number" ? t.chainId : 8453;
      tokens.push({
        address: t.address,
        name: t.name?.trim() || "Unknown token",
        symbol: t.symbol ?? "?",
        version: t.version ?? "",
        chainId,
        chainName: CLANKER_CHAINS[chainId] ?? `Chain ${chainId}`,
        claimUrl: `https://www.clanker.world${claimPath}`,
        waitingUsd:
          typeof t.waitingUsd === "number" && t.waitingUsd > 0
            ? t.waitingUsd
            : null,
        amounts,
      });
    }
    tokens.sort((a, b) => (b.waitingUsd ?? -1) - (a.waitingUsd ?? -1));
    return { tokens, available: true };
  } catch {
    return { tokens: [], available: false };
  }
}

// ---------- Montra (Elysium) ----------

interface MontraQuote {
  address?: string;
  symbol?: string;
  decimals?: number;
  native?: boolean;
  usd?: number | null;
}

interface MontraListToken {
  address: string;
  name?: string;
  symbol?: string;
  poolId?: string;
  recipientKind?: string;
  recipient?: string;
  quote?: MontraQuote;
}

interface MontraDetail extends MontraListToken {
  stats?: {
    creatorFees?: string;
    creatorClaimed?: string;
  };
}

async function checkMontra(address: string) {
  const listed: MontraListToken[] = [];
  let page = 1;
  let total = 0;
  for (;;) {
    const data = (await fetchJson(
      `${MONTRA_API}/tokens?creator=${address.toLowerCase()}&limit=100&page=${page}`,
    )) as { tokens?: MontraListToken[]; total?: number; pages?: number };
    const tokens = data.tokens ?? [];
    listed.push(...tokens);
    total = typeof data.total === "number" ? data.total : listed.length;
    const pages = typeof data.pages === "number" ? data.pages : page;
    if (page >= pages || tokens.length === 0 || listed.length >= MONTRA_DETAIL_CAP) break;
    page += 1;
  }

  const toCheck = listed.slice(0, MONTRA_DETAIL_CAP);
  const details: MontraDetail[] = [];
  const BATCH = 10;
  for (let i = 0; i < toCheck.length; i += BATCH) {
    const slice = toCheck.slice(i, i + BATCH);
    const got = await Promise.all(
      slice.map(async (t) => {
        try {
          return (await fetchJson(`${MONTRA_API}/tokens/${t.address}`)) as MontraDetail;
        } catch {
          return t as MontraDetail;
        }
      }),
    );
    details.push(...got);
  }

  const claimable: z.infer<typeof montraToken>[] = [];
  const holders: z.infer<typeof montraToken>[] = [];
  const splitter: z.infer<typeof montraToken>[] = [];
  const wallet: z.infer<typeof montraToken>[] = [];
  for (const d of details) {
    const lifetime = BigInt(d.stats?.creatorFees ?? "0");
    const claimed = BigInt(d.stats?.creatorClaimed ?? "0");
    const diff = lifetime > claimed ? lifetime - claimed : 0n;
    if (diff === 0n) continue;
    const quoteSymbol = d.quote?.symbol ?? "HYPE";
    const quoteDecimals =
      typeof d.quote?.decimals === "number" ? d.quote.decimals : 18;
    const quoteUsd =
      typeof d.quote?.usd === "number" && d.quote.usd > 0 ? d.quote.usd : null;
    const amount = formatUnits(diff.toString(), quoteDecimals);
    const row = {
      address: d.address,
      name: d.name ?? "Unknown token",
      symbol: d.symbol ?? "?",
      poolId: d.poolId ?? "",
      recipientKind: d.recipientKind ?? "creator",
      recipient: d.recipient ?? "",
      quoteSymbol,
      quoteAddress: d.quote?.address ?? ZERO,
      quoteDecimals,
      quoteUsd,
      claimableRaw: diff.toString(),
      claimableAmount: amount,
      usd:
        quoteSymbol !== "HYPE" && quoteUsd != null
          ? Number(amount) * quoteUsd
          : null,
      lifetimeRaw: lifetime.toString(),
      claimedRaw: claimed.toString(),
    };
    if (row.recipientKind === "holders") {
      holders.push(row);
    } else if (row.recipientKind === "splitter") {
      splitter.push(row);
    } else if (
      row.recipientKind === "wallet" &&
      row.recipient.toLowerCase() !== address.toLowerCase()
    ) {
      wallet.push(row);
    } else {
      // creator, or wallet-kind paying the pasted address itself
      claimable.push(row);
    }
  }
  const byUsdDesc = (
    a: z.infer<typeof montraToken>,
    b: z.infer<typeof montraToken>,
  ) => (b.usd ?? -1) - (a.usd ?? -1);
  claimable.sort(byUsdDesc);
  holders.sort(byUsdDesc);
  splitter.sort(byUsdDesc);
  wallet.sort(byUsdDesc);

  // Subtotals per pair currency — never sum different currencies together.
  const totalsMap = new Map<string, z.infer<typeof montraQuoteTotal> & { raw: bigint }>();
  for (const t of claimable) {
    const key = t.quoteAddress.toLowerCase();
    const existing = totalsMap.get(key);
    if (existing) {
      existing.raw += BigInt(t.claimableRaw);
      existing.usd =
        existing.usd != null || t.usd != null
          ? (existing.usd ?? 0) + (t.usd ?? 0)
          : null;
    } else {
      totalsMap.set(key, {
        symbol: t.quoteSymbol,
        address: t.quoteAddress,
        decimals: t.quoteDecimals,
        amountRaw: "0",
        amount: "0",
        usd: t.usd,
        raw: BigInt(t.claimableRaw),
      });
    }
  }
  const totalsByQuote = [...totalsMap.values()]
    .map(({ raw, ...rest }) => ({
      ...rest,
      amountRaw: raw.toString(),
      amount: formatUnits(raw.toString(), rest.decimals),
    }))
    .sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
  const usdParts = totalsByQuote
    .map((t) => t.usd)
    .filter((u): u is number => u != null);
  const totalUsd = usdParts.length > 0 ? usdParts.reduce((a, b) => a + b, 0) : null;

  return {
    status: "ok" as const,
    tokenCount: total,
    checkedCount: toCheck.length,
    truncated: total > toCheck.length,
    claimable,
    holders,
    splitter,
    wallet,
    totalsByQuote,
    totalUsd,
  };
}

// ---------- Bankr (all launch chains) ----------

/** Bankr amounts can be "<0.000001" for dust — still claimable. */
function bankrPositive(amount: string): boolean {
  return amount.startsWith("<") || Number(amount) > 0;
}

interface BankrApiToken {
  tokenAddress: string;
  name?: string;
  symbol?: string;
  chain?: string;
  share?: string;
  source?: string;
  token0Label?: string;
  token1Label?: string;
  claimable?: { token0?: string; token1?: string };
  claimed?: { token0?: string; token1?: string };
}

async function checkBankr(address: string) {
  const [data, v3] = await Promise.all([
    fetchJson(
      `${BANKR_API}/public/doppler/creator-fees/${address}?days=30`,
    ) as Promise<{ tokens?: BankrApiToken[] }>,
    fetchBankrV3Tokens(address),
  ]);
  const all = data.tokens ?? [];

  const tokens: z.infer<typeof bankrToken>[] = [];
  let totalWeth = 0;
  for (const t of all) {
    const c0 = t.claimable?.token0 ?? "0";
    const c1 = t.claimable?.token1 ?? "0";
    if (!bankrPositive(c0) && !bankrPositive(c1)) continue;
    const row = {
      tokenAddress: t.tokenAddress,
      name: t.name ?? "Unknown token",
      symbol: t.symbol ?? "?",
      chain: t.chain ?? "base",
      share: t.share ?? null,
      source: t.source ?? null,
      token0Label: t.token0Label ?? "token0",
      token1Label: t.token1Label ?? "token1",
      claimable0: c0,
      claimable1: c1,
      claimed0: t.claimed?.token0 ?? "0",
      claimed1: t.claimed?.token1 ?? "0",
    };
    tokens.push(row);
    if (row.token0Label === "WETH") totalWeth += Number(c0) || 0;
    if (row.token1Label === "WETH") totalWeth += Number(c1) || 0;
  }
  // Launch v3 tokens (Arc / Elysium / Arbitrum) never appear in
  // creator-fees; they come from the launch index + per-token fee read.
  for (const row of v3.rows) {
    if (tokens.some((t) => t.tokenAddress === row.tokenAddress)) continue;
    tokens.push(row);
    if (row.token0Label === "WETH") totalWeth += Number(row.claimable0) || 0;
    if (row.token1Label === "WETH") totalWeth += Number(row.claimable1) || 0;
  }
  const wethOf = (t: z.infer<typeof bankrToken>) =>
    (t.token0Label === "WETH" ? Number(t.claimable0) || 0 : 0) +
    (t.token1Label === "WETH" ? Number(t.claimable1) || 0 : 0);
  tokens.sort((a, b) => wethOf(b) - wethOf(a));

  return {
    status: "ok" as const,
    tokenCount: all.length + v3.launchedCount,
    tokens,
    totalWeth: totalWeth.toFixed(6).replace(/\.?0+$/, "") || "0",
    totalUsd: null as number | null,
  };
}

interface BankrLaunchRow {
  chain?: string;
  tokenAddress: string;
  name?: string;
  symbol?: string;
  provider?: string;
}

interface BankrV3Fees {
  registered?: boolean;
  quote?: { symbol?: string; decimals?: number };
  tokenSymbol?: string;
  claimableToken?: string;
  claimableQuote?: string;
  pendingToken?: string;
  pendingQuote?: string;
}

/**
 * Bankr Launch v3 tokens launched by this wallet, with their fees.
 * Discovery is by launcher wallet (the index has no fee-recipient
 * filter); the fee read itself is per account. Best-effort: failures
 * return no rows and never sink the creator-fees result.
 */
async function fetchBankrV3Tokens(
  address: string,
): Promise<{ rows: z.infer<typeof bankrToken>[]; launchedCount: number }> {
  try {
    const data = (await fetchJson(
      `${BANKR_API}/launches?launcher=${address}&provider=bankr_v3&visibility=all&limit=50`,
    )) as { launches?: BankrLaunchRow[] };
    const launches = (data.launches ?? []).filter((l) =>
      ADDRESS_RE.test(l.tokenAddress),
    );
    const rows: z.infer<typeof bankrToken>[] = [];
    const BATCH = 10;
    for (let i = 0; i < Math.min(launches.length, 50); i += BATCH) {
      const slice = launches.slice(i, i + BATCH);
      const got = await Promise.all(
        slice.map(async (l) => {
          try {
            const fees = (await fetchJson(
              `${BANKR_API}/launch-v3/${l.tokenAddress}/fees?account=${address}`,
            )) as BankrV3Fees;
            return { launch: l, fees };
          } catch {
            return null;
          }
        }),
      );
      for (const item of got) {
        if (!item || item.fees.registered === false) continue;
        const { launch: l, fees } = item;
        const claimableToken = BigInt(fees.claimableToken ?? "0");
        const claimableQuote = BigInt(fees.claimableQuote ?? "0");
        const pendingToken = BigInt(fees.pendingToken ?? "0");
        const pendingQuote = BigInt(fees.pendingQuote ?? "0");
        // Show claimable now; when nothing is claimable yet but fees
        // are pending (still being converted), show the pending total.
        const usePending = claimableToken === 0n && claimableQuote === 0n;
        const tokenRaw = usePending ? pendingToken : claimableToken;
        const quoteRaw = usePending ? pendingQuote : claimableQuote;
        if (tokenRaw === 0n && quoteRaw === 0n) continue;
        const quoteDecimals =
          typeof fees.quote?.decimals === "number" ? fees.quote.decimals : 18;
        rows.push({
          tokenAddress: l.tokenAddress,
          name: l.name ?? "Unknown token",
          symbol: l.symbol ?? fees.tokenSymbol ?? "?",
          chain: l.chain ?? "arc",
          share: usePending ? "pending" : null,
          source: "bankr_v3",
          token0Label: l.symbol ?? fees.tokenSymbol ?? "token",
          token1Label: fees.quote?.symbol ?? "quote",
          claimable0: formatUnits(tokenRaw.toString(), 18),
          claimable1: formatUnits(quoteRaw.toString(), quoteDecimals),
          claimed0: "0",
          claimed1: "0",
        });
      }
    }
    return { rows, launchedCount: launches.length };
  } catch {
    return { rows: [], launchedCount: 0 };
  }
}

// ---------- Pons (Robinhood Chain) ----------

// Fee escrows are per stack: a token pays into the escrow of the stack
// that launched it (docs.ponsfamily.com/developers/contracts and
// /v3/contracts, verified live 13 Dec 2026). Migration factories share
// the archived escrow; their hook is unknown, so their pending fees
// are not read, only escrow balances.
const PONS_STACKS: Record<
  string,
  { label: string; escrow: string; hook: string | null }
> = {
  // v3 factory (proxy)
  "0x134216de473810945cd63d6c874e7a5c42e64ced": {
    label: "v3",
    escrow: "0xBb7CfC31ce0f041D8C63C6A21d8C1076e29EE95C",
    hook: "0xB496109611aAFb4F4B3792fff19F7bc80e5D65Cc",
  },
  // v2 active factory
  "0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e": {
    label: "v2",
    escrow: "0xd3AFEB2a57f70eF218Aa82451c51B2fb0416Ac9e",
    hook: "0xE5e702641Ea86F4ae6cC3cDaeD2B886f976Be044",
  },
  // v2 archived factory + migration factories (shared escrow)
  "0x7e1eabd52ae29598e6483f72dcf1a70b14284db8": {
    label: "v2 archived",
    escrow: "0xbc39B6502E1a6Ab36E4A5c5026A35F08342A0A9c",
    hook: "0x8e99D2009D60A917e9B1c00C04C077b8c0c3a044",
  },
  "0x050e5c224466e2d377a7e555e139d51268239b39": {
    label: "v2 archived",
    escrow: "0xbc39B6502E1a6Ab36E4A5c5026A35F08342A0A9c",
    hook: null,
  },
  "0xf72c4be7c8d3071537436c37ee8f84e9f61227d1": {
    label: "v2 archived",
    escrow: "0xbc39B6502E1a6Ab36E4A5c5026A35F08342A0A9c",
    hook: null,
  },
  "0x22e9504714c7cdfb464863d3c7df61b27b05ef79": {
    label: "v2 archived",
    escrow: "0xbc39B6502E1a6Ab36E4A5c5026A35F08342A0A9c",
    hook: null,
  },
  // v2 legacy factory
  "0xd3c2280f23d813be8f9a6b5452753eff7799fd7": {
    label: "v2 legacy",
    escrow: "0xB4aB0E615F13859fb612f4163d48D3aFE6bFAC78",
    hook: "0x8E397FA55822437BCA19cEBfe5aF9B23B09D2044",
  },
};

const PONS_ESCROWS = [
  ...new Map(
    Object.values(PONS_STACKS).map((s) => [s.escrow.toLowerCase(), s]),
  ).values(),
];

// Selectors (keccak256 of the signature, first 4 bytes).
const SEL_BALANCE_OF = "0x70a08231"; // balanceOf(address)
const SEL_BALANCE_OF_TOKEN = "0xf59e38b7"; // balanceOfToken(address,address)
const SEL_QUOTE_FEE_BALANCE = "0xed479c47"; // quoteFeeBalance()
const SEL_CREATOR_TAX_BALANCE = "0xdb2bd533"; // creatorTaxBalance()
const SEL_PENDING_FEES = "0x359b4f30"; // pendingFees(bytes32,address)
const SEL_PENDING_CREATOR_TAX = "0xc8eaa792"; // pendingCreatorTax(bytes32,address)

async function rhCall(to: string, data: string): Promise<bigint> {
  const out = (await fetchJson(ROBINHOOD_RPC, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "FeesChecker/1.0",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to, data }, "latest"],
    }),
  })) as { result?: string; error?: { message?: string } };
  if (out.error) throw new Error(out.error.message ?? "RPC error");
  if (!out.result || out.result === "0x") return 0n;
  return BigInt(out.result);
}

interface PonsLaunch {
  address: string;
  name?: string;
  symbol?: string;
  protocol?: string;
  stage?: string;
  factory?: string;
  curve?: string | null;
  poolId?: string | null;
  buybackEnabled?: boolean;
  priceUsd?: number | null;
  quote?: {
    address?: string;
    symbol?: string;
    decimals?: number;
    isNative?: boolean;
  };
  fees?: {
    recipient?: string | null;
    creatorRecipient?: string | null;
    distributor?: string | null;
  };
}

async function checkPons(address: string) {
  const who = padAddress(address);
  const lower = address.toLowerCase();

  // Launch list is best-effort: escrow ETH balances below stand on
  // their own even if the profile API is down.
  let launches: PonsLaunch[] = [];
  let quoteUsd: Record<string, number> = {};
  let profileOk = false;
  try {
    const data = (await fetchJson(`${PONS_API}/profile/${address}`, {
      headers: { "user-agent": "FeesChecker/1.0" },
    })) as { launches?: PonsLaunch[]; quoteUsd?: Record<string, number> };
    launches = (data.launches ?? []).filter((l) => ADDRESS_RE.test(l.address));
    quoteUsd = data.quoteUsd ?? {};
    profileOk = true;
  } catch {
    launches = [];
  }
  const usdOf = (asset: string): number | null => {
    const v = quoteUsd[asset.toLowerCase()];
    return typeof v === "number" && v > 0 ? v : null;
  };

  // Escrow balances: ETH on every stack, plus each ERC-20 asset this
  // wallet's launches can credit (quote assets, and the launched
  // token itself for buyback-vest releases).
  type BalanceRead = {
    stack: string;
    symbol: string;
    asset: string;
    decimals: number;
    priceUsd: number | null;
    call: Promise<bigint>;
  };
  const reads: BalanceRead[] = PONS_ESCROWS.map((s) => ({
    stack: s.label,
    symbol: "ETH",
    asset: ZERO,
    decimals: 18,
    priceUsd: usdOf(ZERO),
    call: rhCall(s.escrow, `${SEL_BALANCE_OF}${who}`),
  }));
  const seenAsset = new Set<string>();
  for (const l of launches) {
    const stack = PONS_STACKS[(l.factory ?? "").toLowerCase()];
    if (!stack) continue;
    const assets: Array<{ asset: string; symbol: string; decimals: number; priceUsd: number | null }> = [];
    if (l.quote && !l.quote.isNative && l.quote.address && ADDRESS_RE.test(l.quote.address)) {
      assets.push({
        asset: l.quote.address,
        symbol: l.quote.symbol ?? "?",
        decimals: typeof l.quote.decimals === "number" ? l.quote.decimals : 18,
        priceUsd: usdOf(l.quote.address),
      });
    }
    if (l.buybackEnabled) {
      assets.push({
        asset: l.address,
        symbol: l.symbol ?? "?",
        decimals: 18,
        priceUsd:
          typeof l.priceUsd === "number" && l.priceUsd > 0 ? l.priceUsd : null,
      });
    }
    for (const a of assets) {
      const key = `${stack.escrow.toLowerCase()}:${a.asset.toLowerCase()}`;
      if (seenAsset.has(key) || reads.length >= 120) continue;
      seenAsset.add(key);
      reads.push({
        stack: stack.label,
        symbol: a.symbol,
        asset: a.asset,
        decimals: a.decimals,
        priceUsd: a.priceUsd,
        call: rhCall(
          stack.escrow,
          `${SEL_BALANCE_OF_TOKEN}${who}${padAddress(a.asset)}`,
        ),
      });
    }
  }
  const settled = await Promise.allSettled(reads.map((r) => r.call));
  const ethReads = settled.slice(0, PONS_ESCROWS.length);
  if (!profileOk && ethReads.every((r) => r.status === "rejected")) {
    throw new Error("Pons profile API and Robinhood Chain RPC both unreachable");
  }
  const balances: z.infer<typeof ponsBalance>[] = [];
  settled.forEach((r, i) => {
    if (r.status !== "fulfilled" || r.value === 0n) return;
    const read = reads[i];
    if (!read) return;
    const amount = formatUnits(r.value.toString(), read.decimals);
    balances.push({
      stack: read.stack,
      symbol: read.symbol,
      address: read.asset,
      decimals: read.decimals,
      amountRaw: r.value.toString(),
      amount,
      usd: read.priceUsd != null ? Number(amount) * read.priceUsd : null,
    });
  });
  balances.sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));

  // Pending (unswept) fees per token, creator share estimate. Only
  // tokens paying this wallet; holder-routed fees are counted apart.
  const v1Count = launches.filter((l) => l.protocol === "v1").length;
  let holdersCount = 0;
  const candidates = launches.filter((l) => {
    if (l.protocol === "v1") return false;
    if (l.fees?.recipient === "holders" || l.fees?.distributor) {
      holdersCount += 1;
      return false;
    }
    const recipient = l.fees?.creatorRecipient;
    return !recipient || recipient.toLowerCase() === lower;
  });
  const toCheck = candidates.slice(0, PONS_TOKEN_CAP);
  const tokens: z.infer<typeof ponsToken>[] = [];
  const BATCH = 10;
  for (let i = 0; i < toCheck.length; i += BATCH) {
    const slice = toCheck.slice(i, i + BATCH);
    const got = await Promise.all(
      slice.map(async (l) => {
        const stack = PONS_STACKS[(l.factory ?? "").toLowerCase()];
        if (!stack) return null;
        try {
          let fee = 0n;
          let tax = 0n;
          // Graduated launches keep their curve address in the API,
          // but fees accrue on the hook from then on.
          const graduated = l.stage === "graduated" || !!l.poolId;
          if (!graduated && l.curve && ADDRESS_RE.test(l.curve)) {
            [fee, tax] = await Promise.all([
              rhCall(l.curve, SEL_QUOTE_FEE_BALANCE),
              rhCall(l.curve, SEL_CREATOR_TAX_BALANCE),
            ]);
          } else if (stack.hook && l.poolId && /^0x[0-9a-fA-F]{64}$/.test(l.poolId)) {
            const currency = padAddress(
              l.quote?.isNative || !l.quote?.address ? ZERO : l.quote.address,
            );
            const pool = l.poolId.slice(2).toLowerCase();
            [fee, tax] = await Promise.all([
              rhCall(stack.hook, `${SEL_PENDING_FEES}${pool}${currency}`),
              rhCall(stack.hook, `${SEL_PENDING_CREATOR_TAX}${pool}${currency}`),
            ]);
          } else {
            return null;
          }
          // Creator share: 70% of the trade fee + 100% of creator
          // tax; with buyback on, half the quote share buys the
          // token back instead of paying out in the quote asset.
          let creatorFee = (fee * 70n) / 100n;
          if (l.buybackEnabled) creatorFee /= 2n;
          const pending = creatorFee + tax;
          if (pending === 0n) return null;
          const quoteDecimals =
            typeof l.quote?.decimals === "number" ? l.quote.decimals : 18;
          const quoteAddress = l.quote?.address ?? ZERO;
          const amount = formatUnits(pending.toString(), quoteDecimals);
          const price = usdOf(quoteAddress);
          return {
            address: l.address,
            name: l.name?.trim() || "Unknown token",
            symbol: l.symbol ?? "?",
            protocol: l.protocol ?? "",
            stage: l.stage ?? "",
            quoteSymbol: l.quote?.symbol ?? "ETH",
            quoteAddress,
            quoteDecimals,
            pendingRaw: pending.toString(),
            pendingAmount: amount,
            pendingUsd: price != null ? Number(amount) * price : null,
            claimUrl: `https://ponsfamily.com/launchpad/${l.address}`,
          } satisfies z.infer<typeof ponsToken>;
        } catch {
          return null;
        }
      }),
    );
    for (const row of got) if (row) tokens.push(row);
  }
  tokens.sort((a, b) => (b.pendingUsd ?? -1) - (a.pendingUsd ?? -1));

  const sumUsd = (values: Array<number | null>): number | null => {
    const parts = values.filter((v): v is number => v != null);
    return parts.length > 0 ? parts.reduce((a, b) => a + b, 0) : null;
  };
  return {
    status: "ok" as const,
    tokenCount: launches.length,
    checkedCount: toCheck.length,
    truncated: candidates.length > toCheck.length,
    v1Count,
    holdersCount,
    balances,
    tokens,
    totalUsd: sumUsd(balances.map((b) => b.usd)),
    pendingUsd: sumUsd(tokens.map((t) => t.pendingUsd)),
  };
}

// ---------- Flaunch (creator revenue escrows, paid in ETH) ----------

const SEL_BALANCES = "0x27e235e3"; // balances(address)
const SEL_BALANCES_TOKEN = "0xc23f001f"; // balances(address,address)

const FLAUNCH_CHAINS: Array<{
  chainId: number;
  chainName: string;
  rpc: string;
  legacyEscrow?: string;
  multiEscrow?: string;
  flEth?: string;
}> = [
  { chainId: 8453, chainName: "Base", rpc: BASE_RPC, legacyEscrow: "0x72e6f7948b1B1A343B477F39aAbd2E35E6D27dde", multiEscrow: "0x17fbf54d6d15ebff82eee77e616f701952d08bb4", flEth: "0x000000000D564D5be76f7f0d28fE52605afC7Cf8" },
  { chainId: 4663, chainName: "Robinhood Chain", rpc: ROBINHOOD_RPC, legacyEscrow: "0x77A4513CDbE72bBfa8CEE7890D244B66b47f9573", multiEscrow: "0x4fb9de6bbe970a49c19fb967f937351728c01b8f", flEth: "0x00000000043C1117DAFA3A3D0C7148Eb48B30130" },
  { chainId: 1, chainName: "Ethereum", rpc: "https://ethereum-rpc.publicnode.com", legacyEscrow: "0x77A4513CDbE72bBfa8CEE7890D244B66b47f9573", multiEscrow: "0xd992F465d55B005E8D2Aff9fcE977Cb78f5652e0", flEth: "0x000000000bB1f9944965c64066D10038a84F9af2" },
  { chainId: 42161, chainName: "Arbitrum", rpc: "https://arb1.arbitrum.io/rpc", multiEscrow: "0x635B4afCf977ed946BDa31fc7E381c970159077a" },
  { chainId: 130, chainName: "Unichain", rpc: "https://mainnet.unichain.org", legacyEscrow: "0x77A4513CDbE72bBfa8CEE7890D244B66b47f9573", flEth: "0x000000000DD39073Cfc60e7102288ccBd7Bf23fE" },
];

async function rpcCall(rpc: string, to: string, data: string): Promise<bigint> {
  const out = (await fetchJson(rpc, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] }),
  })) as { result?: string; error?: { message?: string } };
  if (out.error) throw new Error(out.error.message ?? "RPC error");
  if (!out.result || out.result === "0x") return 0n;
  return BigInt(out.result);
}

async function checkFlaunch(address: string) {
  const who = padAddress(address);
  const reads: Array<{ chainId: number; chainName: string; escrow: string; call: Promise<bigint> }> = [];
  for (const c of FLAUNCH_CHAINS) {
    if (c.legacyEscrow) {
      reads.push({ chainId: c.chainId, chainName: c.chainName, escrow: "FeeEscrow", call: rpcCall(c.rpc, c.legacyEscrow, `${SEL_BALANCES}${who}`) });
    }
    if (c.multiEscrow) {
      reads.push({ chainId: c.chainId, chainName: c.chainName, escrow: "FeeEscrow v1.3 (ETH)", call: rpcCall(c.rpc, c.multiEscrow, `${SEL_BALANCES_TOKEN}${who}${padAddress(ZERO)}`) });
      if (c.flEth) {
        reads.push({ chainId: c.chainId, chainName: c.chainName, escrow: "FeeEscrow v1.3 (flETH)", call: rpcCall(c.rpc, c.multiEscrow, `${SEL_BALANCES_TOKEN}${who}${padAddress(c.flEth)}`) });
      }
    }
  }
  const settled = await Promise.allSettled(reads.map((r) => r.call));
  const balances: Array<z.infer<typeof flaunchBalance>> = [];
  let totalRaw = 0n;
  let failures = 0;
  settled.forEach((res, i) => {
    if (res.status === "rejected") { failures++; return; }
    if (res.value <= 0n) return;
    totalRaw += res.value;
    balances.push({
      chainId: reads[i]!.chainId,
      chainName: reads[i]!.chainName,
      escrow: reads[i]!.escrow,
      amountRaw: res.value.toString(),
      amount: formatUnits(res.value.toString(), 18),
      usd: null,
    });
  });
  if (failures === reads.length) throw new Error("All Flaunch escrow reads failed");
  return {
    status: "ok" as const,
    balances,
    totalEth: formatUnits(totalRaw.toString(), 18),
    totalUsd: null as number | null,
  };
}
