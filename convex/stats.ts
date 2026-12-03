import { query } from "./_generated/server";
import { requireAdmin, requireUser, today } from "./lib";

/** Public numbers for the landing page. Counts only: no names, no ids. */
export const publicStats = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").collect();
    const loans = await ctx.db.query("loans").collect();
    const day = today();
    const returned = loans.filter((l) => l.status === "returned");
    return {
      tools: tools.length,
      lenders: new Set(tools.map((t) => t.ownerId)).size,
      categories: new Set(tools.map((t) => t.category)).size,
      onLoanNow: loans.filter((l) => l.status === "approved" && l.startDate <= day).length,
      completedLoans: returned.length,
    };
  },
});

/** The signed-in user's own numbers for the board header. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const day = today();
    const [listed, lent, borrowed] = await Promise.all([
      ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", me._id)).collect(),
      ctx.db.query("loans").withIndex("by_lender", (q) => q.eq("lenderId", me._id)).collect(),
      ctx.db.query("loans").withIndex("by_borrower", (q) => q.eq("borrowerId", me._id)).collect(),
    ]);
    return {
      listed: listed.length,
      lentOut: lent.filter((l) => l.status === "approved" && l.startDate <= day).length,
      incomingPending: lent.filter((l) => l.status === "requested").length,
      borrowing: borrowed.filter((l) => l.status === "approved").length,
      myPending: borrowed.filter((l) => l.status === "requested").length,
      overdue: borrowed.filter((l) => l.status === "approved" && l.endDate < day).length,
      lentOverdue: lent.filter((l) => l.status === "approved" && l.endDate < day).length,
    };
  },
});

/** Admin: health of the whole loop, automations included. */
export const adminHealth = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const day = today();
    const since = Date.now() - 7 * 86_400_000;
    const [users, tools, loans, deliveries, events] = await Promise.all([
      ctx.db.query("users").collect(),
      ctx.db.query("tools").collect(),
      ctx.db.query("loans").collect(),
      ctx.db.query("webhookDeliveries").collect(),
      ctx.db.query("automationEvents").collect(),
    ]);
    const recent = events.filter((e) => e.at >= since);
    return {
      members: users.length,
      trusted: users.filter((u) => u.trustedLender).length,
      tools: tools.length,
      pending: loans.filter((l) => l.status === "requested").length,
      active: loans.filter((l) => l.status === "approved" && l.startDate <= day).length,
      overdue: loans.filter((l) => l.status === "approved" && l.endDate < day).length,
      returned: loans.filter((l) => l.status === "returned").length,
      webhooks: {
        delivered: deliveries.filter((d) => d.status === "delivered").length,
        pending: deliveries.filter((d) => d.status === "pending").length,
        failed: deliveries.filter((d) => d.status === "failed").length,
      },
      emails7d: {
        sent: recent.filter((e) => e.status === "sent" && e.kind !== "workflow_error").length,
        failed: recent.filter((e) => e.status === "failed" && e.kind !== "workflow_error").length,
        workflowErrors: recent.filter((e) => e.kind === "workflow_error").length,
      },
    };
  },
});
