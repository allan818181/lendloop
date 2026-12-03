"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowRight, BellRing, Check, Clock3, Inbox, Mail, Send, Undo2, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { CategoryTile } from "./brand";
import { Avatar, Dialog, Empty, ErrorLine, Skeleton, StatusBadge, TrustedBadge, ago, dayCount, fmtDate, useRun } from "./ui";

export type Loan = FunctionReturnType<typeof api.loans.myRequests>[number];
type View = "borrower" | "lender" | "admin";

const ACTIVITY: Record<string, { label: string; icon: typeof Mail }> = {
  request_notification: { label: "Email sent", icon: Mail },
  due_reminder: { label: "Due-tomorrow reminder sent", icon: BellRing },
  overdue_reminder: { label: "Overdue reminder sent", icon: BellRing },
  workflow_error: { label: "Automation error", icon: X },
};

function statusOf(l: Loan) {
  if (l.overdue) return "overdue";
  if (l.active) return "active";
  return l.status;
}

function Timeline({ loan }: { loan: Loan }) {
  if (loan.activity.length === 0) return null;
  return (
    <details className="group mt-4 border-t border-line pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-muted hover:text-navy">
        <Send size={13} className="text-indigo" />
        Automation · {ACTIVITY[loan.activity[0].kind]?.label ?? loan.activity[0].kind}
        {loan.activity[0].status === "failed" && " (failed)"} {ago(loan.activity[0].at)}
        {loan.activity.length > 1 && <span className="text-indigo group-open:hidden">· show all {loan.activity.length}</span>}
      </summary>
      <ol className="mt-3 grid gap-2 border-l border-line pl-4">
        {loan.activity.map((a, i) => {
          const meta = ACTIVITY[a.kind] ?? { label: a.kind, icon: Mail };
          const Icon = meta.icon;
          const failed = a.status === "failed";
          return (
            <li key={i} className="relative flex items-center gap-2 text-xs">
              <span className={`absolute -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-white ${failed ? "bg-bad" : "bg-indigo"}`} />
              <Icon size={13} className={failed ? "text-bad" : "text-muted"} />
              <span className={failed ? "font-semibold text-bad" : "text-ink"}>
                {meta.label}
                {failed && " failed"}
              </span>
              {a.detail && <span className="text-muted">· {a.detail}</span>}
              <span className="ml-auto text-muted">{ago(a.at)}</span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function LoanCard({ loan, view }: { loan: Loan; view: View }) {
  const decide = useMutation(api.loans.decide);
  const cancel = useMutation(api.loans.cancel);
  const returned = useMutation(api.loans.markReturned);
  const { busy, error, run } = useRun();
  const [confirm, setConfirm] = useState<null | "decline" | "cancel" | "return">(null);
  const status = statusOf(loan);
  const days = dayCount(loan.startDate, loan.endDate);
  const other = view === "borrower" ? loan.lenderName : loan.borrowerName;

  const confirmCopy = {
    decline: ["Decline this request?", `${loan.borrowerName} is told by email that the ${loan.toolName} is not available on these dates.`, "Decline request", () => decide({ loanId: loan._id, approve: false }), "Request declined"],
    cancel: ["Cancel your request?", `${loan.lenderName} is told you no longer need the ${loan.toolName}.`, "Cancel request", () => cancel({ loanId: loan._id }), "Request cancelled"],
    return: ["Mark as returned?", `Confirm the ${loan.toolName} is back with you. ${loan.borrowerName} gets a thank-you email and reminders stop.`, "Yes, it is back", () => returned({ loanId: loan._id }), "Marked as returned"],
  } as const;

  return (
    <li className={`panel p-5 ${status === "overdue" ? "border-l-4 border-l-bad" : status === "requested" && view === "lender" ? "border-l-4 border-l-warn" : ""}`}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <CategoryTile category={loan.category} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-semibold text-navy">{loan.toolName}</p>
            <StatusBadge status={status} />
            {loan.overdue && <span className="text-xs font-semibold text-bad">{loan.daysOverdue} day{loan.daysOverdue === 1 ? "" : "s"} late</span>}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-muted">
            {fmtDate(loan.startDate)} <ArrowRight size={13} /> {fmtDate(loan.endDate, true)}
            <span className="text-line">|</span> {days} day{days === 1 ? "" : "s"}
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {view === "admin" ? (
              <>
                <Avatar name={loan.lenderName} size={22} /> {loan.lenderName}
                <ArrowRight size={13} className="text-muted" />
                <Avatar name={loan.borrowerName} size={22} /> {loan.borrowerName}
              </>
            ) : (
              <>
                <Avatar name={other} size={22} />
                <span className="text-muted">{view === "borrower" ? "Lent by" : "Requested by"}</span>
                <span className="font-medium text-ink">{other}</span>
                {view === "borrower" && loan.lenderTrusted && <TrustedBadge />}
              </>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
          {view === "lender" && loan.status === "requested" && (
            <>
              <button className="btn-ghost" disabled={busy} onClick={() => setConfirm("decline")}>
                <X size={16} /> Decline
              </button>
              <button className="btn-primary" disabled={busy} onClick={() => run(() => decide({ loanId: loan._id, approve: true }), `Approved. ${loan.borrowerName} has been emailed`)}>
                <Check size={16} /> Approve
              </button>
            </>
          )}
          {view === "lender" && loan.status === "approved" && (
            <button className={loan.overdue ? "btn-primary" : "btn-ghost"} disabled={busy} onClick={() => setConfirm("return")}>
              <Undo2 size={16} /> Mark returned
            </button>
          )}
          {view === "borrower" && loan.status === "requested" && (
            <button className="btn-ghost" disabled={busy} onClick={() => setConfirm("cancel")}>
              Cancel request
            </button>
          )}
          {view === "borrower" && loan.status === "requested" && (
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <Clock3 size={13} /> Waiting for {loan.lenderName}
            </span>
          )}
        </div>
      </div>
      <ErrorLine error={error} />
      <Timeline loan={loan} />

      {confirm && (
        <Dialog open onClose={() => setConfirm(null)} title={confirmCopy[confirm][0]}>
          <p className="text-sm leading-relaxed text-ink">{confirmCopy[confirm][1]}</p>
          <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
            <button className="btn-ghost" onClick={() => setConfirm(null)}>
              Go back
            </button>
            <button
              className={confirm === "return" ? "btn-primary" : "btn-danger"}
              disabled={busy}
              onClick={async () => (await run(confirmCopy[confirm][3], confirmCopy[confirm][4])) && setConfirm(null)}
            >
              {confirmCopy[confirm][2]}
            </button>
          </div>
        </Dialog>
      )}
    </li>
  );
}

const ORDER: Record<string, number> = { overdue: 0, requested: 1, active: 2, approved: 3, returned: 4, declined: 5, cancelled: 6 };

export function LoanList({ loans, view, emptyTitle, emptyText }: { loans: Loan[] | undefined; view: View; emptyTitle: string; emptyText: string }) {
  const [showClosed, setShowClosed] = useState(false);
  if (loans === undefined) return <Skeleton />;
  if (loans.length === 0) return <Empty icon={<Inbox size={24} />} title={emptyTitle}>{emptyText}</Empty>;

  const sorted = [...loans].sort((a, b) => ORDER[statusOf(a)] - ORDER[statusOf(b)] || b._creationTime - a._creationTime);
  const open = sorted.filter((l) => l.status === "requested" || l.status === "approved");
  const closed = sorted.filter((l) => !(l.status === "requested" || l.status === "approved"));

  return (
    <div className="grid gap-8">
      <section>
        <h3 className="eyebrow mb-3 text-muted">Open · {open.length}</h3>
        {open.length === 0 ? (
          <p className="panel px-5 py-6 text-sm text-muted">Nothing open right now.</p>
        ) : (
          <ul className="grid gap-3">
            {open.map((l) => (
              <LoanCard key={l._id} loan={l} view={view} />
            ))}
          </ul>
        )}
      </section>
      {closed.length > 0 && (
        <section>
          <button className="eyebrow mb-3 text-muted hover:text-navy" onClick={() => setShowClosed((s) => !s)}>
            History · {closed.length} {showClosed ? "· hide" : "· show"}
          </button>
          {showClosed && (
            <ul className="grid gap-3 opacity-90">
              {closed.map((l) => (
                <LoanCard key={l._id} loan={l} view={view} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
