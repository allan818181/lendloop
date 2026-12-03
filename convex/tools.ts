import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { CATEGORIES, CONDITIONS } from "./schema";
import { clean, firstName, isOnLoan, requireAdmin, requireToolOwner, requireUser, today } from "./lib";
import { emitLoanEvent } from "./notify";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

const toolFields = {
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
};

function validate(f: { name: string; category: string; condition: string; description: string }) {
  const name = clean(f.name, 80);
  const description = clean(f.description, 500);
  if (name.length < 2) throw new ConvexError("Give the tool a name.");
  if (!(CATEGORIES as readonly string[]).includes(f.category)) throw new ConvexError("Choose a category.");
  if (!(CONDITIONS as readonly string[]).includes(f.condition)) throw new ConvexError("Choose a condition.");
  return { name, category: f.category, condition: f.condition, description };
}

/** Public page: name and category only. No owner, no ids, no description. */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").take(200);
    return tools.map((t) => ({ name: t.name, category: t.category }));
  },
});

/** Signed-in board: every tool with availability, filterable by category. */
export const listAll = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, { category }) => {
    const me = await requireUser(ctx);
    const tools = category
      ? await ctx.db.query("tools").withIndex("by_category", (q) => q.eq("category", category)).collect()
      : await ctx.db.query("tools").order("desc").collect();
    const day = today();
    return await Promise.all(
      tools.map(async (t) => {
        const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", t._id)).collect();
        const owner = await ctx.db.get(t.ownerId);
        const myOpen = loans.find(
          (l) => l.borrowerId === me._id && (l.status === "requested" || (l.status === "approved" && l.endDate >= day)),
        );
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          available: !isOnLoan(loans, day),
          // Other users see only the lender's first name and badge, never email.
          ownerName: owner ? firstName(owner.name) : "Unknown",
          ownerTrusted: owner?.trustedLender ?? false,
          isMine: t.ownerId === me._id,
          myRequestStatus: myOpen?.status ?? null,
          // Approved loans still to come or still out (an overdue one stays "booked" until returned).
          bookedRanges: loans
            .filter((l) => l.status === "approved")
            .map((l) => ({ start: l.startDate, end: l.endDate, overdue: l.endDate < day })),
          overdue: loans.some((l) => l.status === "approved" && l.endDate < day),
        };
      }),
    );
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireUser(ctx);
    const tools = await ctx.db.query("tools").withIndex("by_owner", (q) => q.eq("ownerId", me._id)).collect();
    const day = today();
    return await Promise.all(
      tools.map(async (t) => {
        const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", t._id)).collect();
        return {
          ...t,
          available: !isOnLoan(loans, day),
          pendingRequests: loans.filter((l) => l.status === "requested").length,
        };
      }),
    );
  },
});

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    return await ctx.db.insert("tools", { ...validate(args), ownerId: me._id });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...fields }) => {
    await requireToolOwner(ctx, toolId);
    await ctx.db.patch(toolId, validate(fields));
  },
});

/** Close every open request/loan of a tool that is going away, and tell the borrowers. */
async function closeLoansForTool(ctx: MutationCtx, toolId: Id<"tools">) {
  const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId)).collect();
  for (const l of loans) {
    if (l.status === "requested" || l.status === "approved") {
      await ctx.db.patch(l._id, { status: "cancelled", decidedAt: Date.now() });
      await emitLoanEvent(ctx, l._id, "loan.withdrawn", "borrower");
    }
  }
}

/** Owner deletes own listing. Blocked while the tool is out on loan. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireToolOwner(ctx, toolId);
    const loans = await ctx.db.query("loans").withIndex("by_tool", (q) => q.eq("toolId", toolId)).collect();
    if (isOnLoan(loans)) throw new ConvexError("This tool is out on loan. Mark it returned first.");
    await closeLoansForTool(ctx, toolId);
    await ctx.db.delete(toolId);
  },
});

/** Admin removes any listing (moderation). Open loans are cancelled. */
export const adminRemove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError("Tool not found.");
    await closeLoansForTool(ctx, toolId);
    await ctx.db.delete(toolId);
  },
});
