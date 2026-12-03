"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { UserButton } from "@clerk/nextjs";
import { CircleCheck, Inbox, LayoutGrid, ListChecks, ShieldCheck, Wrench } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { Logo, LogoMark, Waves } from "@/components/brand";
import { AllTools, MyListings } from "@/components/Tools";
import { LoanList } from "@/components/LoanList";
import { Admin } from "@/components/Admin";
import { TrustedBadge } from "@/components/ui";

type Tab = "board" | "listings" | "requests" | "incoming" | "admin";
const TABS: Tab[] = ["board", "listings", "requests", "incoming", "admin"];

/** Creates or refreshes the Convex user row once Clerk has signed the user in. */
function useStoreUser() {
  const { isAuthenticated } = useConvexAuth();
  const store = useMutation(api.users.store);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!isAuthenticated) return;
    store().then(() => setReady(true));
  }, [isAuthenticated, store]);
  return ready;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Board />
    </Suspense>
  );
}

function Loading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper">
      <LogoMark size={44} className="animate-pulse" />
      <p className="text-sm text-muted">Opening your board…</p>
    </div>
  );
}

function Board() {
  const { isLoading } = useConvexAuth();
  const ready = useStoreUser();
  const me = useQuery(api.users.me, ready ? {} : "skip");
  const mine = useQuery(api.stats.mine, ready ? {} : "skip");
  const params = useSearchParams();
  const router = useRouter();
  const fromUrl = params.get("tab") as Tab | null;
  const tab: Tab = fromUrl && TABS.includes(fromUrl) ? fromUrl : "board";
  const setTab = (t: Tab) => router.replace(t === "board" ? "/app" : `/app?tab=${t}`, { scroll: false });

  if (isLoading || !ready || !me) return <Loading />;

  const firstName = me.name.split(" ")[0];
  const nav: { id: Tab; label: string; icon: typeof Wrench; count?: number; alert?: boolean }[] = [
    { id: "board", label: "Board", icon: LayoutGrid },
    { id: "listings", label: "My listings", icon: Wrench, count: mine?.listed },
    { id: "requests", label: "Borrowing", icon: ListChecks, count: (mine?.borrowing ?? 0) + (mine?.myPending ?? 0), alert: !!mine?.overdue },
    { id: "incoming", label: "Requests for me", icon: Inbox, count: mine?.incomingPending, alert: !!mine?.incomingPending },
  ];
  if (me.role === "admin") nav.push({ id: "admin", label: "Admin", icon: ShieldCheck });

  const headline =
    mine?.overdue
      ? `You have ${mine.overdue} tool${mine.overdue > 1 ? "s" : ""} to give back.`
      : mine?.incomingPending
        ? `${mine.incomingPending} neighbour${mine.incomingPending > 1 ? "s are" : " is"} waiting for your answer.`
        : "What do you need this week?";

  return (
    <div className="min-h-screen bg-paper">
      <header className="relative overflow-hidden bg-navy text-paper">
        <Waves className="top-1/2 opacity-70" />
        <div className="relative z-10 mx-auto max-w-6xl px-6">
          <div className="flex items-center justify-between py-5">
            <Link href="/" aria-label="LendLoop home">
              <Logo light />
            </Link>
            <div className="flex items-center gap-3">
              {me.role === "admin" && <span className="pill hidden bg-peri text-navy sm:inline-flex">Admin</span>}
              {me.trustedLender && <span className="hidden sm:inline-flex"><TrustedBadge /></span>}
              <UserButton appearance={{ elements: { avatarBox: "h-9 w-9 ring-2 ring-peri/60" } }} />
            </div>
          </div>

          <div className="grid items-end gap-8 pt-6 pb-10 lg:grid-cols-[1fr_auto]">
            <div className="rise">
              <p className="eyebrow text-peri">
                {greeting()}, {firstName}
              </p>
              <h1 className="display mt-3 text-4xl leading-tight sm:text-5xl">{headline}</h1>
            </div>
            <dl className="rise grid grid-cols-3 gap-px bg-paper/15" style={{ animationDelay: "80ms" }}>
              {(
                [
                  ["Listed", mine?.listed, "listings"],
                  ["Lent out", mine?.lentOut, "incoming"],
                  ["Borrowing", mine?.borrowing, "requests"],
                ] as const
              ).map(([label, n, t]) => (
                <button key={label} onClick={() => setTab(t)} className="bg-navy px-6 py-4 text-left transition-colors hover:bg-navy-2">
                  <dt className="text-[10px] font-bold uppercase tracking-[0.14em] text-peri">{label}</dt>
                  <dd className="display mt-1 text-4xl leading-none">{n ?? "–"}</dd>
                </button>
              ))}
            </dl>
          </div>
        </div>
      </header>

      <nav className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
          {nav.map(({ id, label, icon: Icon, count, alert }) => {
            const on = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`relative flex shrink-0 items-center gap-2 px-3.5 py-4 text-sm font-semibold transition-colors ${on ? "text-indigo" : "text-muted hover:text-navy"}`}
              >
                <Icon size={17} strokeWidth={1.9} />
                {label}
                {!!count && (
                  <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] leading-none ${alert ? "bg-bad text-white" : on ? "bg-indigo text-white" : "bg-mist text-indigo"}`}>
                    {count}
                  </span>
                )}
                {on && <span className="absolute inset-x-2 bottom-0 h-[3px] bg-indigo" />}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-6 py-10">
        {mine?.lentOverdue ? (
          tab !== "incoming" && (
            <button onClick={() => setTab("incoming")} className="mb-6 flex w-full items-center gap-3 border-l-4 border-bad bg-bad-bg px-5 py-3.5 text-left text-sm text-bad">
              <span className="font-semibold">{mine.lentOverdue} of your tools {mine.lentOverdue > 1 ? "are" : "is"} overdue.</span> The borrower gets a reminder every day until
              you mark it returned.
            </button>
          )
        ) : null}
        <div key={tab} className="rise">
          {tab === "board" && <AllTools />}
          {tab === "listings" && <MyListings />}
          {tab === "requests" && <Requests />}
          {tab === "incoming" && <Incoming />}
          {tab === "admin" && (me.role === "admin" ? <Admin /> : <p className="text-muted">Admins only.</p>)}
        </div>
      </main>

      <footer className="mx-auto flex max-w-6xl items-center gap-2 px-6 pb-10 text-xs text-muted">
        <CircleCheck size={14} className="text-ok" /> Emails and reminders are sent automatically. You only ever hear about your own loans.
      </footer>
    </div>
  );
}

function Requests() {
  const loans = useQuery(api.loans.myRequests);
  return (
    <LoanList
      loans={loans}
      view="borrower"
      emptyTitle="You are not borrowing anything"
      emptyText="Find a tool on the board and send a request. The lender is emailed right away."
    />
  );
}

function Incoming() {
  const loans = useQuery(api.loans.incoming);
  return (
    <LoanList
      loans={loans}
      view="lender"
      emptyTitle="No requests yet"
      emptyText="When a neighbour asks for one of your tools, it shows up here and in your inbox."
    />
  );
}
