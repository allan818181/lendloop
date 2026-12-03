import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const CATEGORIES = [
  "power tools",
  "hand tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "ladders",
  "other",
] as const;

export const CONDITIONS = ["like new", "good", "fair", "worn"] as const;

export const LOAN_STATUS = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export default defineSchema({
  // One row per Clerk user. Role lives here, not in the browser.
  users: defineTable({
    clerkId: v.string(), // identity.subject from the Clerk JWT
    name: v.string(),
    email: v.string(), // used only for notifications, never shown to other users
    role: v.union(v.literal("admin"), v.literal("user")),
    trustedLender: v.boolean(),
  }).index("by_clerkId", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    toolName: v.string(), // snapshot, so history still reads well if the listing is removed
    lenderId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD
    endDate: v.string(), // YYYY-MM-DD, inclusive
    status: LOAN_STATUS,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool", ["toolId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_end", ["status", "endDate"]),

  // Outgoing webhook calls from Convex to n8n (one row per loan event).
  webhookDeliveries: defineTable({
    eventId: v.string(), // unique, also sent to n8n as the idempotency key
    loanId: v.id("loans"),
    event: v.string(), // loan.requested, loan.approved, ...
    recipient: v.union(v.literal("lender"), v.literal("borrower")),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed")),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_eventId", ["eventId"])
    .index("by_status", ["status"]),

  // Results that n8n writes back (notification sent, reminder sent, failures).
  automationEvents: defineTable({
    idempotencyKey: v.string(), // unique: retries update the same row
    loanId: v.optional(v.id("loans")),
    kind: v.union(
      v.literal("request_notification"),
      v.literal("overdue_reminder"),
      v.literal("due_reminder"),
      v.literal("workflow_error"),
    ),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.optional(v.string()),
    at: v.number(),
    attempts: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),
});
