import { internalMutation, internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { firstName, today } from "./lib";

const DAY = 86_400_000;
export const reminderKey = (kind: "overdue" | "due", loanId: string, day: string) => `${kind}:${loanId}:${day}`;

async function alreadySent(ctx: QueryCtx, key: string) {
  const row = await ctx.db.query("automationEvents").withIndex("by_key", (q) => q.eq("idempotencyKey", key)).unique();
  return row?.status === "sent";
}

async function people(ctx: QueryCtx, loan: Doc<"loans">) {
  const [borrower, lender] = await Promise.all([ctx.db.get(loan.borrowerId), ctx.db.get(loan.lenderId)]);
  return { borrower, lender };
}

/**
 * Everything the daily workflow has to send today, in one signed call:
 *  - overdue:     approved, end date passed, not returned
 *  - dueTomorrow: approved, end date is tomorrow (a friendly heads-up)
 * Each item carries its idempotency key. Items already reminded today are left out,
 * so re-running the workflow (or a retried HTTP call) never sends twice.
 */
export const dailyReminders = internalQuery({
  args: {},
  handler: async (ctx) => {
    const day = today();
    const tomorrow = today(Date.parse(day) + DAY);

    const overdueLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", day))
      .take(500);
    const overdue = [];
    for (const loan of overdueLoans) {
      const key = reminderKey("overdue", loan._id, day);
      if (await alreadySent(ctx, key)) continue;
      const { borrower, lender } = await people(ctx, loan);
      if (!borrower) continue;
      overdue.push({
        loanId: loan._id,
        idempotencyKey: key,
        toolName: loan.toolName,
        startDate: loan.startDate,
        endDate: loan.endDate,
        daysOverdue: Math.round((Date.parse(day) - Date.parse(loan.endDate)) / DAY),
        borrower: { firstName: firstName(borrower.name), email: borrower.email },
        lender: { firstName: lender ? firstName(lender.name) : "the lender" },
      });
    }

    const dueLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").eq("endDate", tomorrow))
      .take(500);
    const dueTomorrow = [];
    for (const loan of dueLoans) {
      const key = reminderKey("due", loan._id, day);
      if (await alreadySent(ctx, key)) continue;
      const { borrower, lender } = await people(ctx, loan);
      if (!borrower) continue;
      dueTomorrow.push({
        loanId: loan._id,
        idempotencyKey: key,
        toolName: loan.toolName,
        startDate: loan.startDate,
        endDate: loan.endDate,
        borrower: { firstName: firstName(borrower.name), email: borrower.email },
        lender: { firstName: lender ? firstName(lender.name) : "the lender" },
      });
    }
    return { date: day, overdue, dueTomorrow };
  },
});

/**
 * Idempotent write-back from n8n. The same idempotencyKey always maps to one row:
 * a retry updates it (attempts + 1) instead of creating a duplicate, and a row
 * that is already "sent" is never downgraded by a late failure.
 */
export const recordEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.optional(v.string()),
    kind: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder"),
      v.literal("due_reminder"),
      v.literal("workflow_error"),
    ),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    const loanId = a.loanId ? (ctx.db.normalizeId("loans", a.loanId) ?? undefined) : undefined;
    if (a.loanId && !loanId) return { ok: false as const, reason: "unknown loan" };
    const detail = a.detail?.slice(0, 300);
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", a.idempotencyKey))
      .unique();
    if (existing) {
      if (existing.status === "sent") return { ok: true as const, duplicate: true };
      await ctx.db.patch(existing._id, { status: a.status, detail, at: Date.now(), attempts: existing.attempts + 1 });
      return { ok: true as const, duplicate: true };
    }
    await ctx.db.insert("automationEvents", {
      idempotencyKey: a.idempotencyKey,
      loanId,
      kind: a.kind,
      status: a.status,
      detail,
      at: Date.now(),
      attempts: 1,
    });
    return { ok: true as const, duplicate: false };
  },
});
