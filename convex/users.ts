import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { currentUser, requireAdmin } from "./lib";

function adminEmails(): string[] {
  return (process.env.LENDLOOP_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Called by the app after Clerk sign-in. Creates or refreshes the user row.
 * The role is decided here on the server from LENDLOOP_ADMIN_EMAILS, never by the client.
 */
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Please sign in first.");
    const email = (identity.email ?? "").toLowerCase();
    const name = identity.name ?? identity.givenName ?? email.split("@")[0] ?? "Neighbour";
    const role = adminEmails().includes(email) ? "admin" : "user";

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (existing) {
      // Admin can be granted or removed by changing the env var; name/email follow Clerk.
      if (existing.name !== name || existing.email !== email || existing.role !== role) {
        await ctx.db.patch(existing._id, { name, email, role });
      }
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      name,
      email,
      role,
      trustedLender: false,
    });
  },
});

/** The signed-in user (without email of others, obviously). */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    return { _id: user._id, name: user.name, role: user.role, trustedLender: user.trustedLender };
  },
});

/** Admin: mark or unmark a lender as Trusted Lender. */
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError("User not found.");
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});
