"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { CheckResponse } from "@/lib/fees";

const clankerLogo = "/clanker-logo.jpg";
const montraLogo = "/montra-logo.png";
const bankrLogo = "/bankr-logo.jpg";
const ponsLogo = "/pons-logo.png";
const flaunchLogo = "/flaunch-logo.png";
const feesCheckerLogo = "/fees-checker-logo.webp";

type Result = CheckResponse;
type ClankerBalance = Extract<Result["clanker"], { status: "ok" }>["balances"][number];
type ClankerToken = Extract<Result["clanker"], { status: "ok" }>["tokens"][number];
type MontraToken = Extract<Result["montra"], { status: "ok" }>["claimable"][number];
type BankrToken = Extract<Result["bankr"], { status: "ok" }>["tokens"][number];
type PonsBalance = Extract<Result["pons"], { status: "ok" }>["balances"][number];
type PonsToken = Extract<Result["pons"], { status: "ok" }>["tokens"][number];
type FlaunchBalance = Extract<Result["flaunch"], { status: "ok" }>["balances"][number];

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const GAS_HINT_WEI = 100_000_000_000_000n; // 0.0001 HYPE

export default function Page() {
  // localStorage is client-only: hydrate the saved address in an effect so
  // the server render and the first client render match.
  const [address, setAddress] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("fee-checker:last-address");
    if (saved) setAddress(saved);
  }, []);

  const runCheck = async (addr: string) => {
    const trimmed = addr.trim();
    if (!ADDRESS_RE.test(trimmed)) {
      setInputError("Enter a valid wallet address (0x followed by 40 hex characters).");
      return;
    }
    setInputError(null);
    setPending(true);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: trimmed }),
      });
      const data: unknown = await res.json();
      if (!res.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "Check failed. Try again.";
        throw new Error(message);
      }
      setResult(data as Result);
      localStorage.setItem("fee-checker:last-address", trimmed);
    } catch (e) {
      setResult(null);
      setInputError(e instanceof Error ? e.message : "Check failed. Try again.");
    } finally {
      setPending(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCheck(address);
  };

  const onPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setAddress(text.trim());
        setInputError(null);
      }
    } catch {
      setInputError("Clipboard access is blocked here — paste the address manually.");
    }
  };


  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SiteHeader />
      <Hero />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <section id="checker" aria-label="Fees Checker tool" className="scroll-mt-24 py-10 sm:py-14">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-2xl font-bold sm:text-3xl">
              Check your <span className="brand-text">claimable fees</span>
            </h2>
            <p className="mt-2 text-base text-[var(--dim)]">
              Paste a wallet address to see claimable creator fees across{" "}
              <span className="font-semibold text-[var(--text)]">Clanker</span>,{" "}
              <span className="font-semibold text-[var(--text)]">Montra</span>,{" "}
              <span className="font-semibold text-[var(--text)]">Bankr</span>,{" "}
              <span className="font-semibold text-[var(--text)]">Pons</span>, and{" "}
              <span className="font-semibold text-[var(--text)]">Flaunch</span> — every supported
              chain, in one check. No wallet connection, ever.
            </p>
            <div className="mt-6 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
              <div className="brand-gradient h-1" aria-hidden="true" />
              <div className="px-4 py-6 sm:px-7 sm:py-7">
      <form onSubmit={onSubmit}>
        <label htmlFor="wallet-address" className="text-sm font-semibold">
          Wallet address
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            name="address"
            id="wallet-address"
            aria-label="Wallet address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="0x…"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg-2)] px-4 py-3 font-mono text-sm outline-none focus:border-[var(--accent)]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onPaste}
              className="flex-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg-2)] px-4 py-3 text-sm font-semibold sm:flex-none"
            >
              Paste
            </button>
            <button
              type="submit"
              disabled={pending}
              className="brand-gradient flex-1 rounded-[var(--radius)] px-6 py-3 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60 sm:flex-none"
            >
              {pending ? "Checking…" : "Check fees"}
            </button>
          </div>
        </div>
        {inputError && (
          <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
            {inputError}
          </p>
        )}
      </form>

      {pending && (
        <p className="mt-10 text-center text-sm text-[var(--dim)]">
          Reading Clanker, Montra, Bankr, Pons, and Flaunch…
        </p>
      )}

      {result && !pending && (
        <>
          <TotalsStrip result={result} />
          <div className="mt-6 flex flex-col gap-6">
            <ClankerSection result={result} />
            <MontraSection result={result} />
            <BankrSection result={result} />
            <PonsSection result={result} />
            <FlaunchSection result={result} />
          </div>
          <p className="mt-8 text-xs leading-relaxed text-[var(--dim)]">
            Checked {new Date(result.checkedAt).toLocaleString()} for{" "}
            <span className="font-mono">{shortAddr(result.address)}</span>
            {result.ethUsd != null && <> · ETH ${result.ethUsd.toLocaleString()}</>}. Amounts
            are read live at check time and can change as new trades land. This page never asks
            for a private key or seed phrase, and never connects to a wallet — claiming
            happens on each market's own site.
          </p>
        </>
      )}

      {!result && !pending && (
        <>
          <div className="mt-8 grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
            {[
              { logo: clankerLogo, name: "Clanker", sub: "7 chains" },
              { logo: montraLogo, name: "Montra", sub: "Elysium" },
              { logo: bankrLogo, name: "Bankr", sub: "7 chains" },
              { logo: ponsLogo, name: "Pons", sub: "Robinhood Chain" },
              { logo: flaunchLogo, name: "Flaunch", sub: "5 chains" },
            ].map((m) => (
              <div
                key={m.name}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg-2)] px-2 py-4"
              >
                <img
                  src={m.logo}
                  alt={`${m.name} logo`}
                  className="mx-auto h-12 w-12 rounded-lg object-cover"
                />
                <p className="mt-2 text-sm font-semibold">{m.name}</p>
                <p className="text-xs text-[var(--dim)]">{m.sub}</p>
              </div>
            ))}
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-2 text-xs font-medium text-[var(--dim)]">
            {["Read-only checks", "No wallet connection", "No private keys or seed phrases", "Live data on every check"].map(
              (chip) => (
                <li
                  key={chip}
                  className="rounded-full border border-[var(--border)] bg-[var(--bg-2)] px-3 py-1.5"
                >
                  {chip}
                </li>
              ),
            )}
          </ul>
        </>
      )}
              </div>
            </div>
          </div>
        </section>
        <MarketsSection />
        <PartnersSection />
        <HowItWorksSection />
        <FeaturesSection />
        <FaqSection />
      </main>
      <SiteFooter />
    </div>
  );
}

// ---------- website chrome ----------

const NAV_LINKS = [
  { href: "#checker", label: "Checker" },
  { href: "#markets", label: "Markets" },
  { href: "#partners", label: "Partners" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#faq", label: "FAQ" },
];

const X_URL = "https://x.com/FeesChecker_";

function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[rgba(5,8,7,0.88)] backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 pt-safe sm:px-6">
        <a href="#top" className="flex min-w-0 items-center gap-3" aria-label="Fees Checker — back to top">
          <img
            src={feesCheckerLogo}
            alt="Fees Checker logo"
            className="h-10 w-10 shrink-0 rounded-xl border border-[var(--border)] object-cover"
          />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-lg font-bold tracking-tight">
              Fees <span className="brand-text">Checker</span>
            </span>
            <span className="hidden text-xs text-[var(--dim)] sm:block">
              Creator fees, one paste away
            </span>
          </span>
        </a>
        <nav aria-label="Site sections" className="ml-auto hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--dim)] transition-colors hover:text-[var(--text)]"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <a
          href={X_URL}
          target="_blank"
          rel="noreferrer"
          aria-label="Fees Checker on X (@FeesChecker_)"
          className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius)] border border-[var(--border)] text-[var(--dim)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)] md:ml-3"
        >
          <XIcon className="h-4 w-4" />
        </a>
        <a
          href="#checker"
          className="brand-gradient shrink-0 rounded-[var(--radius)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]"
        >
          Check fees
        </a>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section id="top" className="hero-glow border-b border-[var(--border)]">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--dim)]">
            <span className="brand-gradient h-2 w-2 rounded-full" aria-hidden="true" />
            Clanker · Montra · Bankr · Pons · Flaunch — all supported chains
          </p>
          <h1 className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl">
            Every creator fee you can claim,{" "}
            <span className="brand-text">in one paste.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--dim)] sm:text-lg">
            Launched tokens on Clanker, Montra, Bankr, Pons, or Flaunch? Fees Checker reads your claimable
            creator fees live across every chain those markets support — grouped by market, chain,
            and token, with a claim button that lands on the right token page. Just paste your
            wallet address. Nothing to connect, nothing to sign.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href="#checker"
              className="brand-gradient rounded-[var(--radius)] px-6 py-3.5 text-sm font-bold text-[var(--on-accent)]"
            >
              Check my fees
            </a>
            <a
              href="#markets"
              className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-6 py-3.5 text-sm font-semibold"
            >
              See market coverage
            </a>
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-3 gap-4">
            {[
              { value: "5", label: "Markets checked" },
              { value: "9", label: "Chains covered" },
              { value: "0", label: "Wallet connections" },
            ].map((stat) => (
              <div key={stat.label}>
                <dt className="order-2 mt-1 block text-xs text-[var(--dim)]">{stat.label}</dt>
                <dd className="font-mono text-3xl font-semibold text-[var(--accent)]">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative mx-auto w-full max-w-sm lg:max-w-none">
          <div
            className="brand-gradient absolute -inset-3 rounded-[28px] opacity-25 blur-2xl"
            aria-hidden="true"
          />
          <img
            src={feesCheckerLogo}
            alt="Fees Checker logo — a teal gradient E mark on black"
            className="relative aspect-square w-full rounded-3xl border border-[var(--border)] object-cover shadow-[0_32px_80px_rgba(0,0,0,0.55)]"
          />
          <div className="relative mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { logo: clankerLogo, name: "Clanker" },
              { logo: montraLogo, name: "Montra" },
              { logo: bankrLogo, name: "Bankr" },
              { logo: ponsLogo, name: "Pons" },
              { logo: flaunchLogo, name: "Flaunch" },
            ].map((m) => (
              <div
                key={m.name}
                className="flex items-center justify-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-2 py-2.5"
              >
                <img src={m.logo} alt={`${m.name} logo`} className="h-6 w-6 rounded-md object-cover" />
                <span className="text-sm font-semibold">{m.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const MARKETS = [
  {
    logo: clankerLogo,
    name: "Clanker",
    accentVar: "--clanker",
    href: "https://www.clanker.world/",
    xUrl: "https://x.com/clanker_world",
    xHandle: "@clanker_world",
    chains: ["Base", "BNB Chain", "Monad", "Robinhood Chain", "X Layer", "Arc", "Elysium"],
    blurb:
      "Per-token waiting fees from the Clanker API across all seven live chains, with Base totals cross-checked on-chain against the FeeEscrow v5 and FeeLocker v4 contracts. Every claim button opens that token's own admin page.",
  },
  {
    logo: montraLogo,
    name: "Montra",
    accentVar: "--montra",
    href: "https://montramarkets.xyz/",
    xUrl: "https://x.com/MontraXYZ",
    xHandle: "@MontraXYZ",
    chains: ["Elysium"],
    blurb:
      "Montra runs on Elysium only, and fees are paid in each pool's pair token — HYPE, MONTRA, KNTQ, or whatever the pool is paired with. Amounts are grouped and subtotalled per pair currency, never mixed together.",
  },
  {
    logo: bankrLogo,
    name: "Bankr",
    accentVar: "--bankr",
    href: "https://bankr.bot/",
    xUrl: "https://x.com/bankrbot",
    xHandle: "@bankrbot",
    chains: ["Base", "Robinhood Chain", "Arbitrum", "Arc", "Ethereum", "BNB Chain", "Elysium"],
    blurb:
      "Doppler and Hook launches plus Launch v3 tokens, read from the public Bankr API in a single check. Fees still being converted are labelled “fees pending” so you know what is claimable now versus on its way.",
  },
  {
    logo: ponsLogo,
    name: "Pons",
    accentVar: "--pons",
    href: "https://ponsfamily.com/launchpad",
    xUrl: "https://x.com/ponsdotfamily",
    xHandle: "@ponsdotfamily",
    chains: ["Robinhood Chain"],
    blurb:
      "Pons runs on Robinhood Chain only, and creators earn 70% of the 1% trade fee plus any creator tax, paid in the pair asset — ETH, USDG, or a tokenized stock. Claimable escrow balances are read on-chain per stack (v2 and v3), with fees still accruing on the curve or pool shown as pending sweep.",
  },
  {
    logo: flaunchLogo,
    name: "Flaunch",
    accentVar: "--flaunch",
    href: "https://flaunch.gg/",
    xUrl: "https://x.com/flaunchgg",
    xHandle: "@flaunchgg",
    chains: ["Base", "Robinhood Chain", "Ethereum", "Arbitrum", "Unichain"],
    blurb:
      "Creator revenue is paid in ETH and accrues in the Flaunch FeeEscrow. Fees Checker reads the legacy escrow plus the v1.3 multi-token escrow (native ETH and flETH keys) on-chain across all five chains Flaunch runs on.",
  },
];

function MarketsSection() {
  return (
    <section id="markets" aria-label="Supported markets" className="scroll-mt-24 py-10 sm:py-14">
      <h2 className="text-2xl font-bold sm:text-3xl">
        Five markets. <span className="brand-text">Every chain they run on.</span>
      </h2>
      <p className="mt-2 max-w-2xl text-base text-[var(--dim)]">
        One address check covers all of it — no switching networks, no opening five dashboards,
        no guessing which chain a fee is sitting on.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {MARKETS.map((market) => (
          <article
            key={market.name}
            className="flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <div className="flex items-center gap-3">
              <img
                src={market.logo}
                alt={`${market.name} logo`}
                className="h-12 w-12 rounded-xl object-cover"
              />
              <div>
                <h3 className="text-lg font-bold leading-tight">{market.name}</h3>
                <p className="text-xs font-medium" style={{ color: `var(${market.accentVar})` }}>
                  {market.chains.length === 1
                    ? "1 chain"
                    : `${market.chains.length} chains`}{" "}
                  detected
                </p>
              </div>
            </div>
            <p className="mt-4 flex-1 text-sm leading-relaxed text-[var(--dim)]">{market.blurb}</p>
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`${market.name} chains`}>
              {market.chains.map((chain) => (
                <li
                  key={chain}
                  className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                >
                  {chain}
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={market.href}
                target="_blank"
                rel="noreferrer"
                aria-label={`Visit ${market.name} (opens in a new tab)`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)]"
              >
                Visit {market.name}
                <span aria-hidden="true">↗</span>
              </a>
              <a
                href={market.xUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`${market.name} on X (${market.xHandle}, opens in a new tab)`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)] transition-colors hover:text-[var(--text)]"
              >
                <XIcon className="h-3.5 w-3.5" />
                {market.xHandle}
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function PartnersSection() {
  return (
    <section
      id="partners"
      aria-label="Partner markets"
      className="scroll-mt-24 border-t border-[var(--border)] py-10 sm:py-14"
    >
      <h2 className="text-2xl font-bold sm:text-3xl">
        Our <span className="brand-text">partners</span>
      </h2>
      <p className="mt-2 max-w-2xl text-base text-[var(--dim)]">
        Fees Checker reads claimable creator fees from these five markets — and more are on
        the way.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {MARKETS.map((market) => (
          <article
            key={market.name}
            className="flex flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center"
          >
            <img
              src={market.logo}
              alt={`${market.name} logo`}
              className="h-16 w-16 rounded-2xl object-cover"
            />
            <h3 className="mt-4 text-lg font-bold leading-tight">{market.name}</h3>
            <p
              className="mt-1 text-xs font-semibold uppercase tracking-wide"
              style={{ color: `var(${market.accentVar})` }}
            >
              Integrated ·{" "}
              {market.chains.length === 1 ? "1 chain" : `${market.chains.length} chains`}
            </p>
            <a
              href={market.href}
              target="_blank"
              rel="noreferrer"
              aria-label={`Visit ${market.name} (opens in a new tab)`}
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)]"
            >
              Visit {market.name}
              <span aria-hidden="true">↗</span>
            </a>
            <a
              href={market.xUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`${market.name} on X (${market.xHandle}, opens in a new tab)`}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)] transition-colors hover:text-[var(--text)]"
            >
              <XIcon className="h-3.5 w-3.5" />
              {market.xHandle}
              <span aria-hidden="true">↗</span>
            </a>
          </article>
        ))}
        <article className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-2)] px-5 py-6 text-center">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-[var(--border)] font-mono text-2xl font-semibold text-[var(--dim)]"
          >
            +
          </span>
          <h3 className="mt-4 text-lg font-bold leading-tight text-[var(--dim)]">Next market</h3>
          <p className="brand-gradient mt-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide text-[var(--on-accent)]">
            Coming soon
          </p>
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            Another launchpad joins the checker soon — its fees will show up in the same paste.
          </p>
        </article>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  const steps = [
    {
      title: "Paste your wallet address",
      body: "Copy the address that launched your tokens and paste it into the checker. That is the whole setup — no wallet connection, no signature, no account.",
    },
    {
      title: "Fees are read live",
      body: "Clanker, Montra, Bankr, Pons, and Flaunch are queried at check time across every supported chain. Results come back grouped by market, chain, and token, with USD estimates where a reliable price exists.",
    },
    {
      title: "Claim on the market's own page",
      body: "Each token row carries a claim button that opens that exact token on Clanker, Montra, Bankr, Pons, or Flaunch. Connect the creator wallet there and claim — funds always go to the fee owner.",
    },
  ];
  return (
    <section
      id="how-it-works"
      aria-label="How Fees Checker works"
      className="scroll-mt-24 border-t border-[var(--border)] py-10 sm:py-14"
    >
      <h2 className="text-2xl font-bold sm:text-3xl">
        How it <span className="brand-text">works</span>
      </h2>
      <ol className="mt-8 grid gap-4 md:grid-cols-3">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <span className="brand-gradient inline-flex h-9 w-9 items-center justify-center rounded-full font-mono text-sm font-bold text-[var(--on-accent)]">
              {i + 1}
            </span>
            <h3 className="mt-4 text-base font-bold">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function FeaturesSection() {
  const features = [
    {
      title: "Read-only by design",
      body: "Fees Checker only reads public data. It never asks for a private key or seed phrase, never connects to a wallet, and cannot move funds — claiming always happens on each market's own site.",
    },
    {
      title: "Pair-aware Montra fees",
      body: "Montra pools are paired with many tokens, so fees are shown in the actual pair currency — a MONTRA-paired token shows MONTRA fees, not HYPE — with a separate subtotal per currency.",
    },
    {
      title: "Claim links that land on the token",
      body: "No homepage detours. Clanker buttons open the token's admin page, Montra and Pons buttons open the token page, and Bankr buttons open the token's trade page.",
    },
    {
      title: "Honest edge cases",
      body: "Fees routed to holders, splitters, or another wallet are labelled as not directly claimable, dust-sized HYPE fees get a gas warning, and Bankr and Pons fees that are still converting or waiting for a sweep are marked as pending.",
    },
  ];
  return (
    <section
      aria-label="Why use Fees Checker"
      className="border-t border-[var(--border)] py-10 sm:py-14"
    >
      <h2 className="text-2xl font-bold sm:text-3xl">
        Built to be <span className="brand-text">trusted with an address</span>
      </h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {features.map((feature) => (
          <article
            key={feature.title}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h3 className="flex items-center gap-2 text-base font-bold">
              <span className="brand-gradient h-2 w-2 shrink-0 rounded-full" aria-hidden="true" />
              {feature.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{feature.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function FaqSection() {
  const faqs = [
    {
      q: "Do I need to connect my wallet?",
      a: "No. Paste any wallet address and Fees Checker reads its claimable creator fees from public market data. You only connect a wallet on Clanker, Montra, Bankr, Pons, or Flaunch itself when you are ready to claim.",
    },
    {
      q: "Which chains are checked?",
      a: "Clanker is checked on Base, BNB Chain, Monad, Robinhood Chain, X Layer, Arc, and Elysium. Bankr is checked on Base, Robinhood Chain, Arbitrum, Arc, Ethereum, BNB Chain, and Elysium. Montra runs on Elysium only, Pons runs on Robinhood Chain only, and Flaunch is checked on Base, Robinhood Chain, Ethereum, Arbitrum, and Unichain. Retired Clanker chains are hidden by Clanker itself, so they are not shown.",
    },
    {
      q: "Why are my Montra fees not in HYPE?",
      a: "Montra pays creator fees in each pool's pair token. If your token is paired with MONTRA, KNTQ, or another token, the fee is denominated in that token. Fees Checker groups Montra results by pair currency so different currencies are never added together. HYPE fees are shown in HYPE only, without a USD conversion.",
    },
    {
      q: "Why are some Pons fees marked pending?",
      a: "On Pons, fees first accrue on your token's bonding curve (or its pool after graduation) and only become claimable once a sweep credits them to the fee escrow. Fees Checker reads the escrow balance as claimable now, and shows the still-accruing creator share per token as pending sweep — an estimate of 70% of the trade fee plus your full creator tax. Claim on the token's Pons page once it lands in the escrow.",
    },
    {
      q: "I just launched a token — why doesn't it appear?",
      a: "Market indexes can lag behind a fresh launch, especially on Bankr, where a brand-new token can take a few hours to appear. Fees also only show once trades have generated them. Check again later and the token should be picked up.",
    },
    {
      q: "Where do I actually claim?",
      a: "On the market where the token launched. Every result row has a claim button that opens that token's page on Clanker, Montra, Bankr, Pons, or Flaunch. Connect the creator (fee-owner) wallet there — a small amount of that chain's gas token is needed, and the payout always goes to the fee owner.",
    },
    {
      q: "Is it safe to paste my address here?",
      a: "A wallet address is public information — anyone can look it up on a block explorer. Fees Checker never asks for a private key or seed phrase and has no way to move funds. If any site ever asks for your seed phrase to “claim fees”, leave it immediately.",
    },
  ];
  return (
    <section id="faq" aria-label="Frequently asked questions" className="scroll-mt-24 border-t border-[var(--border)] py-10 sm:py-14">
      <h2 className="text-2xl font-bold sm:text-3xl">
        Frequently asked <span className="brand-text">questions</span>
      </h2>
      <div className="mt-8 flex flex-col gap-3">
        {faqs.map((faq) => (
          <details
            key={faq.q}
            className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4"
          >
            <summary className="cursor-pointer list-none text-base font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="flex items-center justify-between gap-3">
                {faq.q}
                <span
                  aria-hidden="true"
                  className="shrink-0 font-mono text-[var(--accent)] transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{faq.a}</p>
          </details>
        ))}
      </div>
      <div className="mt-10 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="brand-gradient h-1" aria-hidden="true" />
        <div className="flex flex-col items-start gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-7">
          <img
            src={feesCheckerLogo}
            alt=""
            className="h-14 w-14 shrink-0 rounded-2xl border border-[var(--border)] object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-bold">Fees sitting unclaimed?</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              One paste checks Clanker, Montra, Bankr, Pons, and Flaunch across every supported chain.
            </p>
          </div>
          <a
            href="#checker"
            className="brand-gradient shrink-0 rounded-[var(--radius)] px-6 py-3 text-sm font-bold text-[var(--on-accent)]"
          >
            Check fees now
          </a>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg-2)] pb-safe">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <div className="flex items-center gap-3">
              <img
                src={feesCheckerLogo}
                alt="Fees Checker logo"
                className="h-11 w-11 rounded-xl border border-[var(--border)] object-cover"
              />
              <p className="text-lg font-bold">
                Fees <span className="brand-text">Checker</span>
              </p>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              A read-only checker for claimable creator fees on Clanker, Montra, Bankr, Pons, and Flaunch.
              Paste an address, see what is claimable, claim on the market's own page.
            </p>
            <a
              href={X_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] px-3.5 py-2 text-sm font-semibold text-[var(--dim)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text)]"
            >
              <XIcon className="h-3.5 w-3.5" />
              @FeesChecker_ on X ↗
            </a>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 text-sm">
            <div>
              <p className="font-semibold">Site</p>
              <ul className="mt-3 flex flex-col gap-2 text-[var(--dim)]">
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="hover:text-[var(--text)]">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold">Markets</p>
              <ul className="mt-3 flex flex-col gap-2 text-[var(--dim)]">
                {MARKETS.map((market) => (
                  <li key={market.name} className="flex items-center gap-2.5">
                    <a
                      href={market.href}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-[var(--text)]"
                    >
                      {market.name} ↗
                    </a>
                    <a
                      href={market.xUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${market.name} on X (${market.xHandle}, opens in a new tab)`}
                      className="inline-flex items-center gap-1 hover:text-[var(--text)]"
                    >
                      <XIcon className="h-3 w-3" />
                      {market.xHandle}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>
        <p className="mt-10 border-t border-[var(--border)] pt-5 text-xs leading-relaxed text-[var(--dim)]">
          Fees Checker is an independent read-only tool and is not affiliated with Clanker,
          Montra, Bankr, Pons, or Flaunch. Amounts are read live at check time and can change as new trades
          land — always confirm the claimable balance on the market's own page before claiming.
          Never enter a private key or seed phrase on any fee-claiming site.
        </p>
      </div>
    </footer>
  );
}

// ---------- shared bits ----------

function shortAddr(addr: string): string {
  return addr.length > 14 ? `${addr.slice(0, 8)}…${addr.slice(-6)}` : addr;
}

function fmtAmount(amount: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n) || n === 0) return "0";
  if (n >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 0.0001) return n.toFixed(6).replace(/\.?0+$/, "");
  // Tiny amounts: keep up to 10 decimal places so dust stays visible.
  const [whole = "0", frac = ""] = amount.split(".");
  const trimmed = frac.slice(0, 10).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

function fmtUsd(usd: number | null): string | null {
  if (usd == null) return null;
  if (usd > 0 && usd < 0.01) return "<$0.01";
  return `$${usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function SectionShell(props: {
  logo: string;
  logoAlt: string;
  title: string;
  chain: string;
  accentVar: string;
  source: string;
  total: string | null;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg-2)]">
      <header className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
        <img
          src={props.logo}
          alt={props.logoAlt}
          className="h-10 w-10 shrink-0 rounded-lg object-cover"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold leading-tight">
            {props.title}{" "}
            <span className="font-medium text-[var(--dim)]">· {props.chain}</span>
          </h2>
          <p className="text-xs text-[var(--dim)]">{props.source}</p>
        </div>
        {props.total && (
          <p
            className="max-w-[45%] break-words text-right font-mono text-sm font-semibold leading-snug sm:text-base"
            style={{ color: `var(${props.accentVar})` }}
          >
            {props.total}
          </p>
        )}
      </header>
      <div className="border-t border-[var(--border)] px-4 py-4 sm:px-5">{props.children}</div>
    </section>
  );
}

function SectionError({ error }: { error: string }) {
  return (
    <p role="alert" className="text-sm text-[var(--danger)]">
      {error}
    </p>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-sm text-[var(--dim)]">{children}</p>;
}

// ---------- totals ----------

function TotalsStrip({ result }: { result: Result }) {
  const clankerUsd = result.clanker.status === "ok" ? result.clanker.totalUsd : null;
  const bankrUsd = result.bankr.status === "ok" ? result.bankr.totalUsd : null;
  const montraUsd = result.montra.status === "ok" ? result.montra.totalUsd : null;
  const ponsUsd = result.pons.status === "ok" ? result.pons.totalUsd : null;
  const flaunchUsd = result.flaunch.status === "ok" ? result.flaunch.totalUsd : null;
  const grandUsd =
    clankerUsd != null || bankrUsd != null || montraUsd != null || ponsUsd != null || flaunchUsd != null
      ? (clankerUsd ?? 0) + (bankrUsd ?? 0) + (montraUsd ?? 0) + (ponsUsd ?? 0) + (flaunchUsd ?? 0)
      : null;
  // Montra fees are paid in each pool's pair token, so the Montra total is
  // one subtotal per pair currency — never a single summed number.
  const montraValue =
    result.montra.status === "ok"
      ? result.montra.totalsByQuote.length > 0
        ? result.montra.totalsByQuote
            .map((t) => `${fmtAmount(t.amount)} ${t.symbol}`)
            .join("\n")
        : fmtUsd(0)
      : "—";

  const cells: Array<{ label: string; value: string; accentVar: string }> = [
    {
      label: "Clanker",
      value: result.clanker.status === "error" ? "—" : (fmtUsd(clankerUsd) ?? "—"),
      accentVar: "--clanker",
    },
    {
      label: "Montra (per pair)",
      value: montraValue ?? "—",
      accentVar: "--montra",
    },
    {
      label: "Bankr",
      value: result.bankr.status === "error" ? "—" : (fmtUsd(bankrUsd) ?? "—"),
      accentVar: "--bankr",
    },
    {
      label: "Pons",
      value:
        result.pons.status === "error"
          ? "—"
          : result.pons.balances.length > 0
            ? result.pons.balances
                .map((b) => `${fmtAmount(b.amount)} ${b.symbol}`)
                .join("\n")
            : (fmtUsd(0) ?? "—"),
      accentVar: "--pons",
    },
    {
      label: "Flaunch",
      value:
        result.flaunch.status === "error"
          ? "—"
          : result.flaunch.balances.length > 0
            ? `${fmtAmount(result.flaunch.totalEth)} ETH`
            : (fmtUsd(0) ?? "—"),
      accentVar: "--flaunch",
    },
  ];

  return (
    <div className="mt-8 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg-2)] px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">Claimable now</p>
        {grandUsd != null && (
          <p className="font-mono text-xl font-semibold text-[var(--accent)]">
            {fmtUsd(grandUsd)}
            <span className="ml-2 text-xs font-normal text-[var(--dim)]">
              Clanker + Bankr + Pons + Flaunch + Montra non-HYPE pairs; HYPE fees stay in HYPE
            </span>
          </p>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {cells.map((c) => (
          <div key={c.label} className="min-w-0">
            <p className="text-xs text-[var(--dim)]">{c.label}</p>
            <p
              className="whitespace-pre-line break-words font-mono text-[13px] font-semibold leading-snug sm:text-base"
              style={{ color: `var(${c.accentVar})` }}
            >
              {c.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- external claim link ----------

function ClaimLink(props: { href: string; label: string; text: string }) {
  return (
    <a
      href={props.href}
      target="_blank"
      rel="noreferrer"
      aria-label={props.label}
      className="shrink-0 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]"
    >
      {props.text}
    </a>
  );
}

// ---------- Clanker ----------

function ClankerSection(props: { result: Result }) {
  const { result } = props;
  const section = result.clanker;
  const nonzero =
    section.status === "ok" ? section.balances.filter((b) => b.amountRaw !== "0") : [];
  const tokens = section.status === "ok" ? section.tokens : [];
  return (
    <SectionShell
      logo={clankerLogo}
      logoAlt="Clanker logo"
      title="Clanker"
      chain="Base · BNB · Monad · Robinhood · X Layer · Arc · Elysium"
      accentVar="--clanker"
      source="Every chain Clanker launches on, checked in one call to the Clanker API (per-token waiting fees), with Base totals also read on-chain from the FeeEscrow v5 and FeeLocker v4 contracts. Each Claim button opens that token's own admin page on clanker.world. Retired chains (Ethereum, Arbitrum, Unichain) are hidden by Clanker and not shown."
      total={section.status === "ok" ? fmtUsd(section.totalUsd) : null}
    >
      {section.status === "error" ? (
        <SectionError error={section.error} />
      ) : tokens.length === 0 && nonzero.length === 0 ? (
        <EmptyNote>No claimable Clanker fees for this wallet right now.</EmptyNote>
      ) : (
        <>
          {nonzero.length > 0 && (
            <p className="text-sm text-[var(--dim)]">
              Base on-chain total:{" "}
              <span className="font-mono font-semibold text-[var(--text)]">
                {nonzero
                  .map(
                    (b) =>
                      `${fmtAmount(b.amount)} ${b.currency} (${b.version})` +
                      (fmtUsd(b.usd) ? ` ≈ ${fmtUsd(b.usd)}` : ""),
                  )
                  .join(" · ")}
              </span>
            </p>
          )}
          {tokens.length > 0 ? (
            <div className="mt-2 flex flex-col gap-5">
              {groupClankerByChain(tokens).map((group) => (
                <div key={group.chainId}>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                    {group.chainName}
                    {fmtUsd(group.usd) && (
                      <span className="font-normal normal-case">
                        {" "}
                        — {fmtUsd(group.usd)}
                      </span>
                    )}
                  </h3>
                  <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
                    {group.tokens.map((t) => (
                      <ClankerTokenRow key={`${t.chainId}-${t.address}`} token={t} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <>
              <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
                {nonzero.map((b) => (
                  <ClankerRow key={`${b.version}-${b.currency}`} balance={b} />
                ))}
              </ul>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                {section.tokensAvailable
                  ? "The Clanker API has not indexed these fees per token yet, so there is no token page to link to — open your token's admin page on clanker.world to claim."
                  : "The per-token list could not be loaded from the Clanker API right now — the on-chain totals above are still exact. Open your token's admin page on clanker.world to claim, or check again in a moment."}
              </p>
            </>
          )}
        </>
      )}
      {(tokens.length > 0 || nonzero.length > 0) && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          Claiming from a token's admin page pays out the full balance for that currency
          across all your tokens of that version on that chain — you don't need to claim
          token by token. Connect the creator wallet on Clanker (a little of that chain's
          gas token; funds always go to the fee owner).
        </p>
      )}
    </SectionShell>
  );
}

const CLANKER_CHAIN_ORDER = [8453, 56, 143, 4663, 196, 5042, 99901];

function groupClankerByChain(tokens: ClankerToken[]) {
  const groups = new Map<
    number,
    { chainId: number; chainName: string; usd: number | null; tokens: ClankerToken[] }
  >();
  for (const t of tokens) {
    const group = groups.get(t.chainId) ?? {
      chainId: t.chainId,
      chainName: t.chainName,
      usd: null,
      tokens: [],
    };
    group.tokens.push(t);
    if (t.waitingUsd != null) group.usd = (group.usd ?? 0) + t.waitingUsd;
    groups.set(t.chainId, group);
  }
  return [...groups.values()].sort((a, b) => {
    const ai = CLANKER_CHAIN_ORDER.indexOf(a.chainId);
    const bi = CLANKER_CHAIN_ORDER.indexOf(b.chainId);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
}

function ClankerTokenRow(props: { token: ClankerToken }) {
  const t = props.token;
  const usd = fmtUsd(t.waitingUsd);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-2 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">
          {t.name} <span className="font-normal text-[var(--dim)]">${t.symbol}</span>
        </p>
        <p className="font-mono text-sm">
          {t.amounts.map((a) => `${fmtAmount(a.amount)} ${a.symbol}`).join(" + ")}
          {usd && <span className="ml-2 text-xs text-[var(--dim)]">≈ {usd}</span>}
          <span className="ml-2 font-mono text-xs text-[var(--dim)]">
            {shortAddr(t.address)}
            {t.version ? ` · ${t.version}` : ""}
          </span>
        </p>
      </div>
      <ClaimLink
        href={t.claimUrl}
        label={`Claim fees for ${t.name} on Clanker`}
        text="Claim on Clanker"
      />
    </li>
  );
}

function ClankerRow(props: { balance: ClankerBalance }) {
  const b = props.balance;
  const usd = fmtUsd(b.usd);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-base font-semibold">
          {fmtAmount(b.amount)} {b.currency}
          {usd && <span className="ml-2 text-sm font-normal text-[var(--dim)]">≈ {usd}</span>}
        </p>
        <p className="text-xs text-[var(--dim)]">
          {b.version === "v5" ? "FeeEscrow v5" : "FeeLocker v4"} · all {b.version} tokens
          combined
        </p>
      </div>
      <ClaimLink
        href="https://www.clanker.world/"
        label={`Open Clanker to claim ${fmtAmount(b.amount)} ${b.currency}`}
        text="Open Clanker"
      />
    </li>
  );
}

// ---------- Montra ----------

function MontraSection(props: { result: Result }) {
  const { result } = props;
  const section = result.montra;
  const hasAny =
    section.status === "ok" &&
    (section.claimable.length > 0 ||
      section.holders.length > 0 ||
      section.splitter.length > 0 ||
      section.wallet.length > 0);
  // Group claimable rows by pair currency, in subtotal order.
  const groups =
    section.status === "ok"
      ? section.totalsByQuote.map((total) => ({
          total,
          tokens: section.claimable.filter(
            (t) => t.quoteAddress.toLowerCase() === total.address.toLowerCase(),
          ),
        }))
      : [];
  return (
    <SectionShell
      logo={montraLogo}
      logoAlt="Montra logo"
      title="Montra"
      chain="Elysium (99901)"
      accentVar="--montra"
      source="Montra runs on Elysium only. From the montramarkets.xyz API — claimable = lifetime creator fees minus already claimed, paid in each pool's pair token (HYPE, MONTRA, KNTQ, or other), so amounts differ per pair."
      total={
        section.status === "ok" && section.totalsByQuote.length > 0
          ? section.totalsByQuote
              .map((t) => `${fmtAmount(t.amount)} ${t.symbol}`)
              .join(" · ")
          : null
      }
    >
      {section.status === "error" ? (
        <SectionError error={section.error} />
      ) : (
        <>
          {section.tokenCount === 0 ? (
            <EmptyNote>
              No Montra tokens were launched by this wallet, so there are no creator fees to
              claim.
            </EmptyNote>
          ) : !hasAny ? (
            <EmptyNote>
              {section.tokenCount} token{section.tokenCount === 1 ? "" : "s"} launched by this
              wallet — nothing claimable right now (fees are either zero or already claimed).
            </EmptyNote>
          ) : (
            <>
              {groups.length > 0 ? (
                <div className="flex flex-col gap-5">
                  {groups.map(({ total, tokens }) => (
                    <div key={total.address}>
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                        Paired with {total.symbol} — {fmtAmount(total.amount)} {total.symbol}
                        {fmtUsd(total.usd) && (
                          <span className="font-normal normal-case">
                            {" "}
                            ≈ {fmtUsd(total.usd)}
                          </span>
                        )}
                      </h3>
                      <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
                        {tokens.map((t) => (
                          <MontraRow key={t.address} token={t} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyNote>No directly claimable Montra fees right now.</EmptyNote>
              )}
              {section.holders.length > 0 && (
                <MontraOtherGroup
                  title="Goes to holders, not claimable directly"
                  note="These tokens send creator fees to a holder distributor instead of the creator wallet, so there is nothing for the creator to claim."
                  tokens={section.holders}
                />
              )}
              {section.splitter.length > 0 && (
                <MontraOtherGroup
                  title="Goes to a splitter contract"
                  note="These tokens route creator fees to a splitter contract, not directly to the creator wallet, so they are not directly claimable here."
                  tokens={section.splitter}
                />
              )}
              {section.wallet.length > 0 && (
                <MontraOtherGroup
                  title="Goes to another wallet"
                  note="These tokens pay creator fees to a different wallet than the one checked, so that wallet is the one that can claim."
                  tokens={section.wallet}
                  showRecipient
                />
              )}
            </>
          )}
          {section.truncated && (
            <p className="mt-3 text-xs text-[var(--dim)]">
              Showing the first {section.checkedCount} of {section.tokenCount} tokens launched by
              this wallet.
            </p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Claim each token on its Montra page with the creator wallet (a little HYPE for gas;
            the payout itself is in the pair token shown) —{" "}
            <a
              href="https://montramarkets.xyz/"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              montramarkets.xyz
            </a>
            . USD figures use Montra's pair-token prices; HYPE fees are shown in HYPE only.
          </p>
        </>
      )}
    </SectionShell>
  );
}

function MontraOtherGroup(props: {
  title: string;
  note: string;
  tokens: MontraToken[];
  showRecipient?: boolean;
}) {
  return (
    <div className="mt-4 rounded-lg bg-[var(--surface-2)] px-3 py-3">
      <p className="text-xs font-semibold">{props.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{props.note}</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {props.tokens.map((t) => (
          <li key={t.address} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">
              {t.name} <span className="text-[var(--dim)]">${t.symbol}</span>
              {props.showRecipient && t.recipient && (
                <span className="text-xs text-[var(--dim)]"> → {shortAddr(t.recipient)}</span>
              )}
            </span>
            <span className="shrink-0 font-mono text-[var(--dim)]">
              {fmtAmount(t.claimableAmount)} {t.quoteSymbol}
              {fmtUsd(t.usd) && <span> ≈ {fmtUsd(t.usd)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MontraRow(props: { token: MontraToken }) {
  const t = props.token;
  const belowGas =
    t.quoteSymbol === "HYPE" && BigInt(t.claimableRaw) < GAS_HINT_WEI;
  const usd = fmtUsd(t.usd);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">
          {t.name} <span className="font-normal text-[var(--dim)]">${t.symbol}</span>
        </p>
        <p className="font-mono text-sm">
          {fmtAmount(t.claimableAmount)} {t.quoteSymbol}
          {usd && <span className="ml-2 text-xs text-[var(--dim)]">≈ {usd}</span>}
          <span className="ml-2 font-mono text-xs text-[var(--dim)]">
            {shortAddr(t.address)}
          </span>
        </p>
        {belowGas && (
          <p className="mt-0.5 text-xs text-[var(--dim)]">
            Under ~0.0001 HYPE — gas may cost more than this fee. Worth waiting until it grows.
          </p>
        )}
      </div>
      <ClaimLink
        href={`https://montramarkets.xyz/token/${t.address}`}
        label={`Claim ${fmtAmount(t.claimableAmount)} ${t.quoteSymbol} for ${t.name} on Montra`}
        text="Claim on Montra"
      />
    </li>
  );
}

// ---------- Bankr ----------

const BANKR_CHAIN_LABELS: Record<string, string> = {
  base: "Base",
  robinhood: "Robinhood Chain",
  arbitrum: "Arbitrum",
  arc: "Arc",
  mainnet: "Ethereum",
  ethereum: "Ethereum",
  bnb: "BNB Chain",
  elysium: "Elysium",
};
const BANKR_CHAIN_ORDER = [
  "base",
  "robinhood",
  "arbitrum",
  "arc",
  "mainnet",
  "ethereum",
  "bnb",
  "elysium",
];

function BankrSection({ result }: { result: Result }) {
  const section = result.bankr;
  const groups =
    section.status === "ok"
      ? [...new Set(section.tokens.map((t) => t.chain))]
          .sort((a, b) => {
            const ai = BANKR_CHAIN_ORDER.indexOf(a);
            const bi = BANKR_CHAIN_ORDER.indexOf(b);
            return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
          })
          .map((chain) => ({
            chain,
            title: BANKR_CHAIN_LABELS[chain] ?? chain,
            tokens: section.tokens.filter((t) => t.chain === chain),
          }))
      : [];
  return (
    <SectionShell
      logo={bankrLogo}
      logoAlt="Bankr logo"
      title="Bankr"
      chain="Base · Robinhood · Arbitrum · Arc · Ethereum · BNB · Elysium"
      accentVar="--bankr"
      source="From the public bankr.bot API — one creator-fees call covers Doppler and Hook launches on every chain, plus Launch v3 tokens (Arc, Elysium, Arbitrum) matched by launcher wallet. Claiming happens on the token's Bankr page."
      total={section.status === "ok" ? fmtUsd(section.totalUsd) : null}
    >
      {section.status === "error" ? (
        <SectionError error={section.error} />
      ) : section.tokens.length === 0 ? (
        <EmptyNote>
          {section.tokenCount === 0
            ? "No Bankr launches found for this wallet. Brand-new tokens can take a few hours to appear in the Bankr index, so a fresh launch may not show up yet."
            : `${section.tokenCount} Bankr token${section.tokenCount === 1 ? "" : "s"} found — none with claimable fees right now.`}
        </EmptyNote>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <BankrGroup key={g.chain} title={g.title} tokens={g.tokens} />
          ))}
        </div>
      )}
      {section.status === "ok" && section.tokens.length > 0 && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          Only the current fee beneficiary can claim. With a Bankr wallet, gas is sponsored on
          Base, Robinhood Chain, and Arbitrum; on Arc it spends a little native USDC, and an
          external wallet pays its own gas. Rows marked "fees pending" are earned but still
          being converted — check the token page for the claimable balance.
        </p>
      )}
    </SectionShell>
  );
}

function BankrGroup({ title, tokens }: { title: string; tokens: BankrToken[] }) {
  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">{title}</h3>
      <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
        {tokens.map((t) => (
          <BankrRow key={`${t.chain}-${t.tokenAddress}`} token={t} />
        ))}
      </ul>
    </div>
  );
}

function BankrRow({ token: t }: { token: BankrToken }) {
  const parts: string[] = [];
  // Bankr reports dust as "<0.000001" — show it as-is.
  const fmtPart = (amount: string, label: string) =>
    amount.startsWith("<") ? `${amount} ${label}` : `${fmtAmount(amount)} ${label}`;
  if (t.claimable0.startsWith("<") || Number(t.claimable0) > 0)
    parts.push(fmtPart(t.claimable0, t.token0Label));
  if (t.claimable1.startsWith("<") || Number(t.claimable1) > 0)
    parts.push(fmtPart(t.claimable1, t.token1Label));
  return (
    <li className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">
          {t.name} <span className="font-normal text-[var(--dim)]">${t.symbol}</span>
        </p>
        <p className="font-mono text-sm">
          {parts.join(" + ")}
          <span className="ml-2 font-mono text-xs text-[var(--dim)]">
            {shortAddr(t.tokenAddress)}
            {t.share === "pending"
              ? " · fees pending"
              : t.share
                ? ` · ${t.share} share`
                : ""}
          </span>
        </p>
      </div>
      <ClaimLink
        href={`https://bankr.bot/trade/${t.tokenAddress}`}
        label={`Claim fees for ${t.name} on Bankr`}
        text="Claim on Bankr"
      />
    </li>
  );
}

// ---------- Pons ----------

function PonsSection({ result }: { result: Result }) {
  const section = result.pons;
  const hasAny =
    section.status === "ok" &&
    (section.balances.length > 0 || section.tokens.length > 0);
  return (
    <SectionShell
      logo={ponsLogo}
      logoAlt="Pons logo"
      title="Pons"
      chain="Robinhood Chain (4663)"
      accentVar="--pons"
      source="Pons runs on Robinhood Chain only. Claimable now is your fee-escrow balance, read on-chain per stack (v2 and v3) in the pair asset — ETH, USDG, or a tokenized stock. Fees still accruing on a token's curve or pool are shown per token as pending sweep, an estimate of the creator share (70% of the trade fee plus the full creator tax)."
      total={
        section.status === "ok" && section.balances.length > 0
          ? section.balances
              .map((b) => `${fmtAmount(b.amount)} ${b.symbol}`)
              .join(" · ")
          : null
      }
    >
      {section.status === "error" ? (
        <SectionError error={section.error} />
      ) : (
        <>
          {section.tokenCount === 0 && section.balances.length === 0 ? (
            <EmptyNote>
              No Pons tokens were launched by this wallet, so there are no creator fees to
              claim.
            </EmptyNote>
          ) : !hasAny ? (
            <EmptyNote>
              {section.tokenCount} token{section.tokenCount === 1 ? "" : "s"} launched by this
              wallet — nothing claimable or pending right now (fees are either zero or already
              claimed).
            </EmptyNote>
          ) : (
            <>
              {section.balances.length > 0 && (
                <>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                    Claimable now — in the fee escrow
                    {fmtUsd(section.totalUsd) && (
                      <span className="font-normal normal-case">
                        {" "}
                        ≈ {fmtUsd(section.totalUsd)}
                      </span>
                    )}
                  </h3>
                  <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
                    {section.balances.map((b) => (
                      <PonsBalanceRow
                        key={`${b.stack}-${b.address}`}
                        balance={b}
                      />
                    ))}
                  </ul>
                </>
              )}
              {section.tokens.length > 0 && (
                <div className={section.balances.length > 0 ? "mt-5" : ""}>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
                    Pending sweep — still accruing
                    {fmtUsd(section.pendingUsd) && (
                      <span className="font-normal normal-case">
                        {" "}
                        ≈ {fmtUsd(section.pendingUsd)}
                      </span>
                    )}
                  </h3>
                  <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
                    {section.tokens.map((t) => (
                      <PonsTokenRow key={t.address} token={t} />
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
          {section.holdersCount > 0 && (
            <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
              {section.holdersCount} token{section.holdersCount === 1 ? "" : "s"} route fees
              to holders instead of the creator wallet, so those fees are not claimable here.
            </p>
          )}
          {section.v1Count > 0 && (
            <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
              {section.v1Count} v1 token{section.v1Count === 1 ? "" : "s"} also launched by
              this wallet — v1 fees accrue in the locked Uniswap v3 position and are claimed
              on each token's Pons page; they are not read here.
            </p>
          )}
          {section.truncated && (
            <p className="mt-3 text-xs text-[var(--dim)]">
              Pending fees checked for the first {section.checkedCount} tokens launched by this
              wallet.
            </p>
          )}
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Claim on the token's Pons page with the fee-recipient wallet (a little ETH on
            Robinhood Chain for gas; the payout is in the pair asset shown) —{" "}
            <a
              href="https://ponsfamily.com/launchpad"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              ponsfamily.com/launchpad
            </a>
            . Pending amounts become claimable after the next sweep credits the escrow.
          </p>
        </>
      )}
    </SectionShell>
  );
}

function PonsBalanceRow({ balance: b }: { balance: PonsBalance }) {
  const usd = fmtUsd(b.usd);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-base font-semibold">
          {fmtAmount(b.amount)} {b.symbol}
          {usd && <span className="ml-2 text-sm font-normal text-[var(--dim)]">≈ {usd}</span>}
        </p>
        <p className="text-xs text-[var(--dim)]">
          Fee escrow {b.stack} · all {b.stack} tokens combined
        </p>
      </div>
      <ClaimLink
        href="https://ponsfamily.com/launchpad"
        label={`Open Pons to claim ${fmtAmount(b.amount)} ${b.symbol}`}
        text="Claim on Pons"
      />
    </li>
  );
}

function PonsTokenRow({ token: t }: { token: PonsToken }) {
  const usd = fmtUsd(t.pendingUsd);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-semibold">
          {t.name} <span className="font-normal text-[var(--dim)]">${t.symbol}</span>
        </p>
        <p className="font-mono text-sm">
          {fmtAmount(t.pendingAmount)} {t.quoteSymbol}
          {usd && <span className="ml-2 text-xs text-[var(--dim)]">≈ {usd}</span>}
          <span className="ml-2 font-mono text-xs text-[var(--dim)]">
            {shortAddr(t.address)}
            {t.protocol ? ` · ${t.protocol}` : ""}
            {t.stage ? ` · ${t.stage}` : ""} · pending sweep (est.)
          </span>
        </p>
      </div>
      <ClaimLink
        href={t.claimUrl}
        label={`Open ${t.name} on Pons to claim its fees`}
        text="Open on Pons"
      />
    </li>
  );
}

// ---------- Flaunch ----------

function FlaunchSection({ result }: { result: Result }) {
  const section = result.flaunch;
  return (
    <SectionShell
      logo={flaunchLogo}
      logoAlt="Flaunch logo"
      title="Flaunch"
      chain="Base · Robinhood Chain · Ethereum · Arbitrum · Unichain"
      accentVar="--flaunch"
      source="Creator revenue is paid in ETH and accrues in the Flaunch FeeEscrow. Claimable now is your escrow balance read on-chain — the legacy escrow plus the v1.3 multi-token escrow (native ETH and flETH keys) — across every chain Flaunch runs on."
      total={
        section.status === "ok" && section.balances.length > 0
          ? `${fmtAmount(section.totalEth)} ETH`
          : null
      }
    >
      {section.status === "error" ? (
        <SectionError error={section.error} />
      ) : section.balances.length === 0 ? (
        <EmptyNote>
          No claimable Flaunch creator revenue for this wallet right now — balances are either
          zero or already claimed.
        </EmptyNote>
      ) : (
        <>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--dim)]">
            Claimable now — in the fee escrow
            {fmtUsd(section.totalUsd) && (
              <span className="font-normal normal-case"> ≈ {fmtUsd(section.totalUsd)}</span>
            )}
          </h3>
          <ul className="mt-1 flex flex-col divide-y divide-[var(--border)]">
            {section.balances.map((b) => (
              <FlaunchBalanceRow key={`${b.chainId}-${b.escrow}`} balance={b} />
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Claim on Flaunch with the creator wallet (a little ETH on that chain for gas) —{" "}
            <a href="https://flaunch.gg/" target="_blank" rel="noreferrer" className="underline">
              flaunch.gg
            </a>
            .
          </p>
        </>
      )}
    </SectionShell>
  );
}

function FlaunchBalanceRow({ balance: b }: { balance: FlaunchBalance }) {
  const usd = fmtUsd(b.usd);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-1 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-base font-semibold">
          {fmtAmount(b.amount)} ETH
          {usd && <span className="ml-2 text-sm font-normal text-[var(--dim)]">≈ {usd}</span>}
        </p>
        <p className="text-xs text-[var(--dim)]">
          {b.chainName} ({b.chainId}) · {b.escrow}
        </p>
      </div>
      <ClaimLink
        href="https://flaunch.gg/"
        label={`Open Flaunch to claim ${fmtAmount(b.amount)} ETH on ${b.chainName}`}
        text="Claim on Flaunch"
      />
    </li>
  );
}
