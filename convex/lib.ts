import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

/** Today in UTC as YYYY-MM-DD. Loans use whole days. */
export function today(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function isIsoDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

/** The signed-in user's row, or null when signed out / not yet stored. */
export async function currentUser(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

/** Every protected function starts here. Throws when not signed in. */
export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Doc<"users">> {
  const user = await currentUser(ctx);
  if (!user) throw new ConvexError("Please sign in first.");
  return user;
}

export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new ConvexError("Only admins can do this.");
  return user;
}

/** Owner of the tool, or an admin. */
export async function requireToolOwner(
  ctx: MutationCtx,
  toolId: Id<"tools">,
): Promise<{ user: Doc<"users">; tool: Doc<"tools"> }> {
  const user = await requireUser(ctx);
  const tool = await ctx.db.get(toolId);
  if (!tool) throw new ConvexError("Tool not found.");
  if (tool.ownerId !== user._id) throw new ConvexError("You can only change your own listings.");
  return { user, tool };
}

/**
 * A tool is out when an approved loan has started and has not been marked returned.
 * An overdue loan still counts: the tool is not back, whatever the end date says.
 */
export function isOnLoan(loans: Doc<"loans">[], day = today()): boolean {
  return loans.some((l) => l.status === "approved" && l.startDate <= day);
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || "Neighbour";
}

export function clean(s: string, max: number) {
  return s.replace(/\s+/g, " ").trim().slice(0, max);
}
