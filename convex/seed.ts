import { internalMutation } from "./_generated/server";
import { emitLoanEvent } from "./notify";

/**
 * Development data: two neighbours, a few tools, one overdue loan and one
 * pending request (which also fires a webhook to n8n).
 *   npx convex run seed:demo
 * Internal: it cannot be called from the browser. Emails are Amazon SES simulator
 * addresses, so the full email path runs without mailing anyone.
 */
export const demo = internalMutation({
  args: {},
  handler: async (ctx) => {
    if ((await ctx.db.query("tools").take(1)).length > 0) return "already seeded";
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

    const amina = await ctx.db.insert("users", {
      clerkId: "seed|amina",
      name: "Amina Juma",
      email: "success+amina@simulator.amazonses.com",
      role: "user",
      trustedLender: true,
    });
    const peter = await ctx.db.insert("users", {
      clerkId: "seed|peter",
      name: "Peter Mushi",
      email: "success+peter@simulator.amazonses.com",
      role: "user",
      trustedLender: false,
    });

    const drill = await ctx.db.insert("tools", {
      ownerId: amina,
      name: "Cordless drill",
      category: "power tools",
      condition: "good",
      description: "18V with two batteries and a bit set.",
    });
    const ladder = await ctx.db.insert("tools", {
      ownerId: amina,
      name: "Aluminium ladder 3 m",
      category: "ladders",
      condition: "like new",
      description: "",
    });
    await ctx.db.insert("tools", {
      ownerId: peter,
      name: "Hedge trimmer",
      category: "garden",
      condition: "fair",
      description: "Electric, needs an extension cable.",
    });
    await ctx.db.insert("tools", {
      ownerId: peter,
      name: "Camping tent (4 people)",
      category: "camping",
      condition: "good",
      description: "",
    });

    // Overdue: approved, ended 3 days ago, not returned.
    await ctx.db.insert("loans", {
      toolId: drill,
      toolName: "Cordless drill",
      lenderId: amina,
      borrowerId: peter,
      startDate: day(-6),
      endDate: day(-3),
      status: "approved",
      decidedAt: Date.now() - 7 * 86_400_000,
    });

    // Pending request: notifies the lender through n8n.
    const pending = await ctx.db.insert("loans", {
      toolId: ladder,
      toolName: "Aluminium ladder 3 m",
      lenderId: amina,
      borrowerId: peter,
      startDate: day(1),
      endDate: day(2),
      status: "requested",
    });
    await emitLoanEvent(ctx, pending, "loan.requested", "lender");
    return "seeded";
  },
});
