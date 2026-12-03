"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { SignInButton, Show } from "@clerk/nextjs";
import { ArrowRight, BellRing, CalendarDays, Handshake, LockKeyhole, Mail, Repeat2, ShieldCheck, Undo2, Webhook } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { CategoryTile, GithubMark, Logo, Waves } from "@/components/brand";

const REPO = "https://github.com/allan818181/lendloop";

function Cta({ variant = "cream", label = "Join your neighbours", big = false }: { variant?: "cream" | "primary"; label?: string; big?: boolean }) {
  const cls = `${variant === "cream" ? "btn-cream" : "btn-primary"} ${big ? "px-6 py-3.5 text-base" : ""}`;
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/app">
          <button className={cls}>
            {label} <ArrowRight size={18} />
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link href="/app" className={cls}>
          Open your board <ArrowRight size={18} />
        </Link>
      </Show>
    </>
  );
}

const STEPS = [
  {
    icon: Handshake,
    title: "List or request",
    text: "Put a tool on the board in seconds, or ask a neighbour for theirs on the dates you need. Dates that clash with a booking are refused before anyone has to say no.",
  },
  {
    icon: CalendarDays,
    title: "Approve in one tap",
    text: "The lender gets an email and decides. Approving one request declines any others for the same days automatically, and those borrowers are told straight away.",
  },
  {
    icon: Undo2,
    title: "Give it back on time",
    text: "A heads-up the day before it is due, then one reminder a day if it is late, firmer as the days pass. The lender marks it returned and the loop closes.",
  },
];

const PROMISES = [
  { icon: Webhook, title: "Signed both ways", text: "HMAC-SHA256 over the raw body with a timestamp. Unsigned, altered or replayed calls are rejected." },
  { icon: Repeat2, title: "Exactly one reminder", text: "Every write-back carries an idempotency key, so retries and re-runs update one record instead of mailing twice." },
  { icon: BellRing, title: "Failures surface", text: "Deliveries retry with backoff, then flag themselves to admins. Any workflow crash is reported back automatically." },
  { icon: LockKeyhole, title: "Minimal data", text: "Emails carry first names, the tool and the dates. Nothing else leaves the database." },
  { icon: Mail, title: "Mail that reads well", text: "Branded HTML with a plain-text twin, one message for each situation, and a tone that only gets firmer when a tool is late." },
  { icon: ShieldCheck, title: "Rules on the server", text: "Every permission is checked inside Convex functions. The interface hides buttons, it never decides." },
];

export default function Home() {
  const tools = useQuery(api.tools.listPublic);
  const stats = useQuery(api.stats.publicStats);

  return (
    <div className="min-h-screen bg-paper">
      {/* ------------------------------------------------ hero */}
      <section className="relative overflow-hidden bg-navy text-paper">
        <Waves className="top-1/3" />
        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
          <Logo light />
          <nav className="flex items-center gap-1 text-sm font-semibold">
            <a href="#how" className="hidden px-3 py-2 text-paper/75 hover:text-white md:inline">How it works</a>
            <a href="#board" className="hidden px-3 py-2 text-paper/75 hover:text-white md:inline">The board</a>
            <a href="#automation" className="hidden px-3 py-2 text-paper/75 hover:text-white md:inline">Automation</a>
            <Show when="signed-out">
              <SignInButton mode="modal" forceRedirectUrl="/app">
                <button className="btn ml-2 border border-paper/60 px-4 py-2 text-paper hover:bg-paper hover:text-navy">Sign in</button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <Link href="/app" className="btn-primary ml-2">Open board</Link>
            </Show>
          </nav>
        </header>

        <div className="relative z-10 mx-auto grid max-w-6xl items-center gap-14 px-6 pt-8 pb-28 lg:grid-cols-[1.3fr_1fr] lg:pt-14 lg:pb-36">
          <div className="rise">
            <p className="eyebrow mb-5 text-peri">A tool-lending board for your street</p>
            <h1 className="display text-[42px] leading-[1.05] sm:text-[56px] xl:text-[64px]">
              Borrow what you need.
              <br />
              Lend what you don&apos;t.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-paper/80">
              The ladder in your garage could save your neighbour a purchase this weekend. LendLoop handles the asking, the yes or no, and the
              friendly nudge to give it back.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Cta big />
              <a href="#board" className="btn px-5 py-3.5 text-base text-paper/85 hover:text-white">
                See what is on the board
              </a>
            </div>
          </div>

          {/* arch card with live numbers */}
          <div className="rise mx-auto w-full max-w-[360px]" style={{ animationDelay: "120ms" }}>
            <div className="rounded-t-[999px] bg-peri px-8 pt-16 pb-9 text-center text-navy">
              <span className="pill bg-navy px-3 text-[10px] tracking-[0.16em] text-paper">LIVE</span>
              <p className="display mt-5 text-[84px] leading-none">{stats?.tools ?? "–"}</p>
              <p className="mt-1 font-semibold">tools ready to lend</p>
              <div className="mt-8 grid grid-cols-3 border-t border-navy/15 pt-6">
                {(
                  [
                    [stats?.lenders, "lenders"],
                    [stats?.onLoanNow, "on loan"],
                    [stats?.completedLoans, "returned"],
                  ] as const
                ).map(([n, l]) => (
                  <div key={l}>
                    <p className="display text-3xl leading-none">{n ?? "–"}</p>
                    <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-navy/65">{l}</p>
                  </div>
                ))}
              </div>
              <div className="mt-8 [&>*]:w-full">
                <Cta variant="primary" label="Start lending" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ how it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-6 py-24">
        <p className="eyebrow text-indigo">How it works</p>
        <h2 className="display mt-3 max-w-2xl text-4xl text-navy sm:text-5xl">Three steps, and the loop closes itself</h2>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="bg-mist p-8">
              <div className="flex items-start justify-between">
                <Icon size={30} strokeWidth={1.5} className="text-indigo" />
                <span className="display text-5xl leading-none text-indigo/25">0{i + 1}</span>
              </div>
              <h3 className="display mt-10 text-[26px] text-navy">{title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ board preview */}
      <section id="board" className="scroll-mt-6 border-y border-line bg-white">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow text-indigo">On the board right now</p>
              <h2 className="display mt-3 text-4xl text-navy sm:text-5xl">What your neighbours can lend</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              Visitors see the tool and its category only. Who owns it, the details and the booked dates are for signed-in neighbours.
            </p>
          </div>
          {tools === undefined ? (
            <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-[76px] animate-pulse bg-mist/70" />
              ))}
            </div>
          ) : tools.length === 0 ? (
            <p className="mt-10 text-muted">Nothing listed yet. Be the first to lend something.</p>
          ) : (
            <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {tools.slice(0, 12).map((t, i) => (
                <li key={i} className="panel flex items-center gap-4 p-4 transition-colors hover:border-peri">
                  <CategoryTile category={t.category} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy">{t.name}</span>
                    <span className="text-xs capitalize text-muted">{t.category}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* ------------------------------------------------ automation */}
      <section id="automation" className="mx-auto max-w-6xl scroll-mt-6 px-6 py-24">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.25fr]">
          <div>
            <p className="eyebrow text-indigo">Under the hood</p>
            <h2 className="display mt-3 text-4xl text-navy sm:text-5xl">Automation you can trust with people&apos;s inboxes</h2>
            <p className="mt-5 text-[15px] leading-relaxed text-muted">
              Every loan event leaves Convex as a signed webhook. n8n verifies it, sends the email and writes the result back, so each loan shows what happened and
              when. Nothing is sent twice, and nothing fails quietly.
            </p>
            <a href={REPO} target="_blank" rel="noreferrer" className="btn-ghost mt-7">
              <GithubMark /> Code and design notes
            </a>
          </div>
          <div className="grid gap-px border border-line bg-line sm:grid-cols-2">
            {PROMISES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="bg-white p-6">
                <Icon size={22} strokeWidth={1.6} className="text-indigo" />
                <h3 className="mt-4 font-semibold text-navy">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ closing band */}
      <section className="relative overflow-hidden bg-navy text-paper">
        <Waves className="opacity-60" />
        <div className="relative z-10 mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-6 py-20 md:flex-row md:items-center">
          <h2 className="display max-w-2xl text-4xl sm:text-5xl">The best tool is the one your neighbour already owns.</h2>
          <Cta big />
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted">
        <Logo size={24} />
        <p>Next.js · Clerk · Convex · n8n</p>
        <a href={REPO} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 hover:text-navy">
          <GithubMark /> Source on GitHub
        </a>
      </footer>
    </div>
  );
}
