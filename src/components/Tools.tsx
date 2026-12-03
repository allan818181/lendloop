"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CalendarDays, Info, Pencil, Plus, Search, Trash, Wrench } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { CATEGORY_ICON, CategoryTile } from "./brand";
import {
  Availability,
  Avatar,
  CATEGORIES,
  CONDITIONS,
  Dialog,
  Empty,
  ErrorLine,
  Skeleton,
  StatusBadge,
  TrustedBadge,
  dayCount,
  fmtDate,
  todayIso,
  useRun,
} from "./ui";

type BoardTool = FunctionReturnType<typeof api.tools.listAll>[number];
const MAX_DAYS = 30;

const overlaps = (a: string, b: string, c: string, d: string) => a <= d && c <= b;

/* ---------------------------------------------------------------- request dialog */
function RequestDialog({ tool, onClose }: { tool: BoardTool; onClose: () => void }) {
  const request = useMutation(api.loans.request);
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(todayIso());
  const { busy, error, run } = useRun();

  const days = start && end && end >= start ? dayCount(start, end) : 0;
  const clash = tool.bookedRanges.find((r) => overlaps(r.start, r.end, start, end));
  const problem =
    !start || !end
      ? "Choose both dates."
      : end < start
        ? "The return date must be on or after the start date."
        : days > MAX_DAYS
          ? `Loans can be at most ${MAX_DAYS} days.`
          : clash
            ? `Already booked ${fmtDate(clash.start)} to ${fmtDate(clash.end)}.`
            : null;

  return (
    <Dialog open onClose={onClose} title="Request to borrow">
      <div className="flex items-center gap-4 bg-mist p-4">
        <CategoryTile category={tool.category} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-semibold text-navy">{tool.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            Lent by {tool.ownerName} {tool.ownerTrusted && <TrustedBadge />}
          </p>
        </div>
      </div>

      <form
        className="mt-5 grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (problem) return;
          if (await run(() => request({ toolId: tool._id, startDate: start, endDate: end }), `Request sent to ${tool.ownerName}`)) onClose();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">From</span>
            <input type="date" className="field" min={todayIso()} value={start} onChange={(e) => (setStart(e.target.value), e.target.value > end && setEnd(e.target.value))} required />
          </label>
          <label>
            <span className="label">Return by</span>
            <input type="date" className="field" min={start} value={end} onChange={(e) => setEnd(e.target.value)} required />
          </label>
        </div>

        <div className={`flex items-center gap-2.5 px-3.5 py-3 text-sm ${problem ? "bg-warn-bg text-warn" : "bg-ok-bg text-ok"}`}>
          {problem ? <Info size={16} /> : <CalendarDays size={16} />}
          {problem ?? `${days} day${days === 1 ? "" : "s"}, ${fmtDate(start)} to ${fmtDate(end)}`}
        </div>

        {tool.bookedRanges.length > 0 && (
          <div>
            <p className="label">Already booked</p>
            <div className="flex flex-wrap gap-2">
              {tool.bookedRanges.map((r) => (
                <span key={r.start} className={`pill font-medium ${r.overdue ? "bg-bad-bg text-bad" : "bg-line/60 text-muted"}`}>
                  {fmtDate(r.start)} – {fmtDate(r.end)}
                  {r.overdue && " · overdue"}
                </span>
              ))}
            </div>
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted">
          {tool.ownerName} gets an email right away. You will hear back by email too, and get a reminder the day before it is due.
        </p>
        <ErrorLine error={error} />
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={busy || !!problem}>
            {busy ? "Sending…" : "Send request"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- board */
export function AllTools() {
  const tools = useQuery(api.tools.listAll, {});
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [open, setOpen] = useState<BoardTool | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of tools ?? []) c[t.category] = (c[t.category] ?? 0) + 1;
    return c;
  }, [tools]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (tools ?? []).filter(
      (t) =>
        (!category || t.category === category) &&
        (!onlyAvailable || t.available) &&
        (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.category.includes(q)),
    );
  }, [tools, category, query, onlyAvailable]);

  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input className="field py-3 pl-11" placeholder="Search drills, ladders, tents…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <label className="flex cursor-pointer select-none items-center gap-3 border border-line bg-white px-4 py-3 text-sm font-medium">
          <span className={`relative h-5 w-9 rounded-full transition-colors ${onlyAvailable ? "bg-indigo" : "bg-line"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${onlyAvailable ? "left-[18px]" : "left-0.5"}`} />
          </span>
          <input type="checkbox" className="sr-only" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} />
          Available now
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {["", ...CATEGORIES].map((c) => {
          const Icon = c ? CATEGORY_ICON[c] : null;
          const active = category === c;
          return (
            <button
              key={c || "all"}
              onClick={() => setCategory(c)}
              className={`inline-flex shrink-0 items-center gap-2 border px-3.5 py-2 text-sm font-medium capitalize transition-colors ${
                active ? "border-navy bg-navy text-paper" : "border-line bg-white text-ink hover:border-peri"
              }`}
            >
              {Icon && <Icon size={15} strokeWidth={1.8} />}
              {c || "All tools"}
              <span className={`text-xs ${active ? "text-peri" : "text-muted"}`}>{c ? (counts[c] ?? 0) : (tools?.length ?? "")}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6">
        {tools === undefined ? (
          <Skeleton rows={4} />
        ) : shown.length === 0 ? (
          <Empty icon={<Search size={24} />} title="Nothing matches yet">
            Try another category or clear the search. Or list the tool yourself and lend it out.
          </Empty>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((t, i) => (
              <li key={t._id} className="panel rise flex flex-col p-5 transition-colors hover:border-peri" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                <div className="flex items-start gap-4">
                  <CategoryTile category={t.category} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug text-navy">{t.name}</p>
                    <p className="mt-0.5 text-xs capitalize text-muted">
                      {t.category} · {t.condition}
                    </p>
                  </div>
                  <Availability available={t.available} />
                </div>
                {t.description && <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-ink/80">{t.description}</p>}
                {t.overdue ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-bad">
                    <CalendarDays size={13} /> Overdue: not back yet, the borrower is being reminded
                  </p>
                ) : (
                  t.bookedRanges.length > 0 && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
                      <CalendarDays size={13} /> Booked {t.bookedRanges.map((r) => `${fmtDate(r.start)}–${fmtDate(r.end)}`).join(", ")}
                    </p>
                  )
                )}
                <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4 mt-5">
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <Avatar name={t.isMine ? "You" : t.ownerName} size={26} />
                    <span className="truncate text-muted">{t.isMine ? "Your listing" : t.ownerName}</span>
                    {t.ownerTrusted && <TrustedBadge compact />}
                  </span>
                  {!t.isMine &&
                    (t.myRequestStatus ? (
                      <StatusBadge status={t.myRequestStatus} />
                    ) : (
                      <button className="btn-primary px-3.5 py-2" onClick={() => setOpen(t)}>
                        Request
                      </button>
                    ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {open && <RequestDialog tool={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/* ---------------------------------------------------------------- my listings */
type Draft = { name: string; category: string; condition: string; description: string };
const EMPTY: Draft = { name: "", category: CATEGORIES[0], condition: CONDITIONS[1], description: "" };

function ToolForm({ initial, onSave, onDone, submitLabel }: { initial: Draft; onSave: (d: Draft) => Promise<unknown>; onDone: () => void; submitLabel: string }) {
  const [d, setD] = useState(initial);
  const { busy, error, run } = useRun();
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => onSave(d), submitLabel === "Add to the board" ? `${d.name} is on the board` : "Changes saved")) onDone();
      }}
    >
      <label>
        <span className="label">Tool name</span>
        <input className="field" placeholder="e.g. Cordless drill with bits" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} required minLength={2} maxLength={80} autoFocus />
      </label>
      <div>
        <span className="label">Category</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICON[c];
            const on = d.category === c;
            return (
              <button
                type="button"
                key={c}
                onClick={() => setD({ ...d, category: c })}
                className={`flex flex-col items-center gap-1.5 border px-2 py-3 text-xs font-medium capitalize transition-colors ${
                  on ? "border-indigo bg-mist text-indigo" : "border-line bg-white text-muted hover:border-peri"
                }`}
              >
                <Icon size={20} strokeWidth={1.6} />
                {c}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <span className="label">Condition</span>
        <div className="flex flex-wrap gap-2">
          {CONDITIONS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setD({ ...d, condition: c })}
              className={`border px-3.5 py-2 text-sm font-medium capitalize ${d.condition === c ? "border-navy bg-navy text-paper" : "border-line bg-white text-ink hover:border-peri"}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <label>
        <span className="label">Notes for borrowers (optional)</span>
        <textarea className="field" rows={3} placeholder="What is included, how to use it, pickup tips" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} maxLength={500} />
        <span className="mt-1 block text-right text-xs text-muted">{d.description.length}/500</span>
      </label>
      <ErrorLine error={error} />
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn-ghost" onClick={onDone}>
          Cancel
        </button>
        <button className="btn-primary" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export function MyListings() {
  const tools = useQuery(api.tools.myListings);
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<"new" | Id<"tools"> | null>(null);
  const [deleting, setDeleting] = useState<{ id: Id<"tools">; name: string } | null>(null);
  const del = useRun();
  const current = tools?.find((t) => t._id === editing);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{tools ? `${tools.length} tool${tools.length === 1 ? "" : "s"} listed` : " "}</p>
        <button className="btn-primary" onClick={() => setEditing("new")}>
          <Plus size={18} /> List a tool
        </button>
      </div>

      {tools === undefined ? (
        <Skeleton />
      ) : tools.length === 0 ? (
        <Empty icon={<Wrench size={24} />} title="Nothing listed yet" action={<button className="btn-primary" onClick={() => setEditing("new")}><Plus size={18} /> List your first tool</button>}>
          A drill, a ladder, a tent: whatever sits unused at home can help a neighbour this week.
        </Empty>
      ) : (
        <ul className="grid gap-3">
          {tools.map((t) => (
            <li key={t._id} className="panel flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
              <CategoryTile category={t.category} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-navy">{t.name}</p>
                <p className="mt-0.5 text-xs capitalize text-muted">
                  {t.category} · {t.condition}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {t.pendingRequests > 0 && (
                  <span className="pill bg-warn-bg text-warn">
                    {t.pendingRequests} request{t.pendingRequests > 1 ? "s" : ""} waiting
                  </span>
                )}
                <Availability available={t.available} />
                <button className="btn-quiet" onClick={() => setEditing(t._id)} aria-label={`Edit ${t.name}`}>
                  <Pencil size={16} /> Edit
                </button>
                <button className="btn-quiet hover:text-bad" onClick={() => setDeleting({ id: t._id, name: t.name })} aria-label={`Delete ${t.name}`}>
                  <Trash size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "List a tool" : "Edit listing"} wide>
        {editing === "new" && <ToolForm initial={EMPTY} submitLabel="Add to the board" onSave={(d) => create(d)} onDone={() => setEditing(null)} />}
        {current && (
          <ToolForm
            key={current._id}
            initial={{ name: current.name, category: current.category, condition: current.condition, description: current.description }}
            submitLabel="Save changes"
            onSave={(d) => update({ toolId: current._id, ...d })}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Remove this listing?">
        <p className="text-sm leading-relaxed text-ink">
          <b>{deleting?.name}</b> will leave the board. Anyone waiting on a request for it is told by email. A tool that is out on loan cannot be removed until it is
          returned.
        </p>
        <ErrorLine error={del.error} />
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
          <button className="btn-ghost" onClick={() => setDeleting(null)}>
            Keep it
          </button>
          <button
            className="btn-danger"
            disabled={del.busy}
            onClick={async () => deleting && (await del.run(() => remove({ toolId: deleting.id }), "Listing removed")) && setDeleting(null)}
          >
            Remove listing
          </button>
        </div>
      </Dialog>
    </div>
  );
}
