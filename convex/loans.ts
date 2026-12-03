import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { firstName, isIsoDate, rangesOverlap, requireAdmin, requireUser, today } from "./lib";
import { emitLoanEvent } from "./notify";

const MAX_DAYS = 30;

/** Automation activity shown on each loan ("Reminder sent 2 days ago"). */
async function activity(ctx: QueryCtx, loan: Doc<"loans">) {
  const events = await ctx.db
    .query("automationEvents")
    .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
    .order("desc")
    .take(8);
  return events.map((e) => ({ kind: e.kind, status: e.status, at: e.at, detail: e.detail ?? null }));
}

async function present(ctx: QueryCtx, loan: Doc<"loans">, meId: Doc<"users">["_id"]) {
  const [lender, borrower, tool] = await Promise.all([ctx.db.get(loan.lenderId), ctx.db.get(loan.borrowerId), ctx.db.get(loan.toolId)]);
  const day = today();
  return {
    _id: loan._id,
    toolName: loan.toolName,
    category: tool?.category ?? "other",
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    overdue: loan.status === "approved" && loan.endDate < day,
    daysOverdue: loan.status === "approved" && loan.endDate < day ? Math.round((Date.parse(day) - Date.parse(loan.endDate)) / 86_400_000) : 0,
    active: loan.status === "approved" && loan.startDate <= day && day <= loan.endDate,
    decidedAt: loan.decidedAt ?? null,
    returnedAt: loan.returnedAt ?? null,
    lenderName: lender ? firstName(lender.name) : "Unknown",
    borrowerName: borrower ? firstName(borrower.name) : "Unknown",
    lenderTrusted: lender?.trustedLender ?? false,
    iAmLender: loan.lenderId === meId,
    iAmBorrower: loan.borrowerId === meId,
    activity: await activity(ctx, loan),
    _creationTime: loan._creationTime,
  };
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const me = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("Tool not found.");
    if (tool.ownerId === me._id) throw new ConvexError("You cannot borrow your own tool.");
    if (!isIsoDate(startDate) || !isIsoDate(endDate)) throw new ConvexError("Choose valid dates.");
    if (startDate < today()) throw new ConvexError("The start date cannot be in the past.");
    if (endDate < startDate) throw new ConvexError("The end date must be on or after the start date.");
    const days = (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000 + 1;
    if (days > MAX_DAYS) throw new ConvexError(`Loans can be at most ${MAX_DAYS} days.`);

    const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId)).collect();
    if (loans.some((l) => l.status === "approved" && rangesOverlap(l.startDate, l.endDate, startDate, endDate))) {
      throw new ConvexError("The tool is already booked for some of those days.");
    }
    if (loans.some((l) => l.borrowerId === me._id && l.status === "requested")) {
      throw new ConvexError("You already have a pending request for this tool.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      toolName: tool.name,
      lenderId: tool.ownerId,
      borrowerId: me._id,
      startDate,
      endDate,
      status: "requested",
    });
    await emitLoanEvent(ctx, loanId, "loan.requested", "lender");
    return loanId;
  },
});

/** Borrower withdraws a pending request. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan || loan.borrowerId !== me._id) throw new ConvexError("Request not found.");
    if (loan.status !== "requested") throw new ConvexError("Only pending requests can be cancelled.");
    await ctx.db.patch(loanId, { status: "cancelled", decidedAt: Date.now() });
    await emitLoanEvent(ctx, loanId, "loan.cancelled", "lender");
  },
});

/** Lender approves or declines a request on their own tool. */
export const decide = mutation({
  args: { loanId: v.id("loans"), approve: v.boolean() },
  handler: async (ctx, { loanId, approve }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan || loan.lenderId !== me._id) throw new ConvexError("Request not found.");
    if (loan.status !== "requested") throw new ConvexError("This request was already handled.");
    const now = Date.now();
    if (approve) {
      if (loan.endDate < today()) throw new ConvexError("These dates have already passed. Decline it and ask for new dates.");
      const others = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", loan.toolId)).collect();
      const clash = others.some(
        (l) => l._id !== loan._id && l.status === "approved" && rangesOverlap(l.startDate, l.endDate, loan.startDate, loan.endDate),
      );
      if (clash) throw new ConvexError("You already approved another loan for some of those days.");
      // The tool cannot be in two places: pending requests for overlapping days are declined now,
      // and each of those borrowers is told, instead of waiting on a request that can never be approved.
      for (const l of others) {
        if (l._id !== loan._id && l.status === "requested" && rangesOverlap(l.startDate, l.endDate, loan.startDate, loan.endDate)) {
          await ctx.db.patch(l._id, { status: "declined", decidedAt: now });
          await emitLoanEvent(ctx, l._id, "loan.declined", "borrower");
        }
      }
    }
    await ctx.db.patch(loanId, { status: approve ? "approved" : "declined", decidedAt: now });
    await emitLoanEvent(ctx, loanId, approve ? "loan.approved" : "loan.declined", "borrower");
  },
});

/** Lender marks an approved loan as returned. */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const me = await requireUser(ctx);
    const loan = await ctx.db.get(loanId);
    if (!loan || loan.lenderId !== me._id) throw new ConvexError("Loan not found.");
    if (loan.status !== "approved") throw new ConvexError("Only approved loans can be marked returned.");
    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await emitLoanEvent(ctx, loanId, "loan.returned", "borrower");
  },
});

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", me._id)).order("desc").take(100);
    return await Promise.all(loans.map((l) => present(ctx, l, me._id)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const loans = await ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", me._id)).order("desc").take(100);
    return await Promise.all(loans.map((l) => present(ctx, l, me._id)));
  },
});

/** Admin: every loan, every user, and webhook deliveries that failed. */
export const adminOverview = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    const users = await ctx.db.query("users").collect();
    const tools = await ctx.db.query("tools").order("desc").take(200);
    const failed = await ctx.db.query("webhookDeliveries").withIndex("by_status", (q) => q.eq("status", "failed")).take(50);
    const errors = await ctx.db.query("automationEvents").order("desc").take(100);
    const byId = new Map(users.map((u) => [u._id, u]));
    return {
      loans: await Promise.all(loans.map((l) => present(ctx, l, me._id))),
      tools: tools.map((t) => ({
        _id: t._id,
        name: t.name,
        category: t.category,
        ownerName: byId.get(t.ownerId)?.name ?? "Unknown",
      })),
      users: users.map((u) => ({ _id: u._id, name: u.name, role: u.role, trustedLender: u.trustedLender })),
      failedDeliveries: failed.map((f) => ({ event: f.event, attempts: f.attempts, lastError: f.lastError ?? "" , at: f._creationTime })),
      workflowErrors: errors
        .filter((e) => e.status === "failed")
        .slice(0, 20)
        .map((e) => ({ kind: e.kind, detail: e.detail ?? "", at: e.at })),
    };
  },
});
