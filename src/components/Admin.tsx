"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Activity, BadgeCheck, CircleCheck, Mail, Search, Trash, Users, Webhook } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { CategoryTile } from "./brand";
import { LoanList } from "./LoanList";
import { Avatar, Dialog, ErrorLine, Skeleton, TrustedBadge, ago, useRun } from "./ui";

function Tile({ label, value, sub, tone }: { label: string; value: number | string; sub?: string; tone: "navy" | "indigo" | "peri" | "bad" }) {
  const cls = { navy: "bg-navy text-paper", indigo: "bg-indigo text-white", peri: "bg-peri text-navy", bad: "bg-bad text-white" }[tone];
  return (
    <div className={`${cls} p-5`}>
      <p className="eyebrow opacity-80">{label}</p>
      <p className="display mt-3 text-5xl leading-none">{value}</p>
      {sub && <p className="mt-2 text-xs opacity-80">{sub}</p>}
    </div>
  );
}

export function Admin() {
  const data = useQuery(api.loans.adminOverview);
  const health = useQuery(api.stats.adminHealth);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const removeTool = useMutation(api.tools.adminRemove);
  const act = useRun();
  const [removing, setRemoving] = useState<{ id: Id<"tools">; name: string } | null>(null);
  const [q, setQ] = useState("");

  if (data === undefined || health === undefined) return <Skeleton rows={4} />;

  const problems = data.failedDeliveries.length + data.workflowErrors.length;
  const tools = data.tools.filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || t.ownerName.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="grid gap-10">
      {/* health */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile tone="navy" label="Members" value={health.members} sub={`${health.trusted} trusted lender${health.trusted === 1 ? "" : "s"}`} />
        <Tile tone="indigo" label="Tools listed" value={health.tools} sub={`${health.active} on loan · ${health.returned} returned`} />
        <Tile tone="peri" label="Pending requests" value={health.pending} sub="waiting for a lender" />
        <Tile tone={health.overdue ? "bad" : "navy"} label="Overdue" value={health.overdue} sub={health.overdue ? "reminders go out daily" : "everything back on time"} />
      </section>

      {/* automation */}
      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h3 className="display text-2xl text-navy">Automation health</h3>
          {problems === 0 ? (
            <span className="pill bg-ok-bg text-ok">
              <CircleCheck size={14} /> All systems normal
            </span>
          ) : (
            <span className="pill bg-bad-bg text-bad">{problems} problem{problems === 1 ? "" : "s"} need attention</span>
          )}
        </div>
        <div className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy">
              <Webhook size={16} className="text-indigo" /> Webhooks to n8n
            </p>
            <p className="mt-3 text-sm text-muted">
              <b className="text-ink">{health.webhooks.delivered}</b> delivered · <b className="text-ink">{health.webhooks.pending}</b> retrying ·{" "}
              <b className={health.webhooks.failed ? "text-bad" : "text-ink"}>{health.webhooks.failed}</b> failed
            </p>
          </div>
          <div className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy">
              <Mail size={16} className="text-indigo" /> Emails, last 7 days
            </p>
            <p className="mt-3 text-sm text-muted">
              <b className="text-ink">{health.emails7d.sent}</b> sent · <b className={health.emails7d.failed ? "text-bad" : "text-ink"}>{health.emails7d.failed}</b> failed
            </p>
          </div>
          <div className="p-5">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy">
              <Activity size={16} className="text-indigo" /> Workflow errors, 7 days
            </p>
            <p className="mt-3 text-sm text-muted">
              <b className={health.emails7d.workflowErrors ? "text-bad" : "text-ink"}>{health.emails7d.workflowErrors}</b> reported by the error workflow
            </p>
          </div>
        </div>
        {problems > 0 && (
          <ul className="grid gap-px border-t border-line bg-line">
            {data.failedDeliveries.map((f, i) => (
              <li key={`d${i}`} className="flex flex-wrap items-center gap-2 bg-bad-bg/60 px-5 py-3 text-sm text-bad">
                <Webhook size={14} /> <b>{f.event}</b> not delivered after {f.attempts} tries: {f.lastError}
                <span className="ml-auto text-xs">{ago(f.at)}</span>
              </li>
            ))}
            {data.workflowErrors.map((e, i) => (
              <li key={`e${i}`} className="flex flex-wrap items-center gap-2 bg-bad-bg/60 px-5 py-3 text-sm text-bad">
                <Activity size={14} /> {e.detail}
                <span className="ml-auto text-xs">{ago(e.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* members */}
      <section>
        <h3 className="display mb-4 flex items-center gap-3 text-2xl text-navy">
          <Users size={22} className="text-indigo" /> Members
        </h3>
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="eyebrow px-5 py-3 text-muted">Member</th>
                <th className="eyebrow px-5 py-3 text-muted">Role</th>
                <th className="eyebrow px-5 py-3 text-muted">Trusted Lender</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u._id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-3">
                      <Avatar name={u.name} size={30} />
                      <span className="font-medium text-ink">{u.name}</span>
                      {u.trustedLender && <TrustedBadge compact />}
                    </span>
                  </td>
                  <td className="px-5 py-3 capitalize text-muted">{u.role}</td>
                  <td className="px-5 py-3">
                    <button
                      role="switch"
                      aria-checked={u.trustedLender}
                      disabled={act.busy}
                      onClick={() => act.run(() => setTrusted({ userId: u._id, trusted: !u.trustedLender }), u.trustedLender ? `${u.name} is no longer a Trusted Lender` : `${u.name} is now a Trusted Lender`)}
                      className="inline-flex items-center gap-2.5 font-medium text-ink"
                    >
                      <span className={`relative h-5 w-9 rounded-full transition-colors ${u.trustedLender ? "bg-indigo" : "bg-line"}`}>
                        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${u.trustedLender ? "left-[18px]" : "left-0.5"}`} />
                      </span>
                      {u.trustedLender ? <BadgeCheck size={16} className="text-indigo" /> : <span className="text-muted">Off</span>}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* listings */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="display text-2xl text-navy">All listings · {data.tools.length}</h3>
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input className="field pl-9" placeholder="Filter by tool or owner" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <ul className="grid gap-2 md:grid-cols-2">
          {tools.map((t) => (
            <li key={t._id} className="panel flex items-center gap-4 px-4 py-3">
              <CategoryTile category={t.category} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-navy">{t.name}</span>
                <span className="text-xs text-muted">{t.ownerName}</span>
              </span>
              <button className="btn-quiet hover:text-bad" onClick={() => setRemoving({ id: t._id, name: t.name })} aria-label={`Remove ${t.name}`}>
                <Trash size={16} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* loans */}
      <section>
        <h3 className="display mb-4 text-2xl text-navy">All loans</h3>
        <LoanList loans={data.loans} view="admin" emptyTitle="No loans yet" emptyText="Requests appear here as soon as neighbours start borrowing." />
      </section>

      <Dialog open={!!removing} onClose={() => setRemoving(null)} title="Remove listing as admin?">
        <p className="text-sm leading-relaxed text-ink">
          <b>{removing?.name}</b> is taken off the board for everyone. Open requests and loans for it are closed, and each borrower is told by email.
        </p>
        <ErrorLine error={act.error} />
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
          <button className="btn-ghost" onClick={() => setRemoving(null)}>
            Keep it
          </button>
          <button
            className="btn-danger"
            disabled={act.busy}
            onClick={async () => removing && (await act.run(() => removeTool({ toolId: removing.id }), "Listing removed")) && setRemoving(null)}
          >
            Remove listing
          </button>
        </div>
      </Dialog>
    </div>
  );
}
