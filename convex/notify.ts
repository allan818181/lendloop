import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { firstName } from "./lib";
import { sign } from "./hmac";

export type LoanEvent =
  | "loan.requested" // borrower asked -> lender
  | "loan.approved" // lender said yes -> borrower
  | "loan.declined" // lender said no, or another overlapping request was approved -> borrower
  | "loan.cancelled" // borrower withdrew a pending request -> lender
  | "loan.withdrawn" // listing removed by its owner or an admin -> borrower
  | "loan.returned"; // lender confirmed the return -> borrower

const MAX_ATTEMPTS = 5;

/**
 * Called inside the same mutation that changes the loan, so the outbox row and the
 * status change commit together (no lost events). Delivery happens in an action.
 */
export async function emitLoanEvent(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  event: LoanEvent,
  recipient: "lender" | "borrower",
) {
  const eventId = `${event}:${loanId}:${Date.now()}`;
  await ctx.db.insert("webhookDeliveries", { eventId, loanId, event, recipient, status: "pending", attempts: 0 });
  await ctx.scheduler.runAfter(0, internal.notify.deliver, { eventId });
}

/**
 * Builds the smallest payload n8n needs: who to notify (first name + email),
 * the tool name, dates and status. No ids of users, no other personal data.
 */
export const payloadFor = internalQuery({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    const d = await ctx.db.query("webhookDeliveries").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique();
    if (!d) return null;
    const loan = await ctx.db.get(d.loanId);
    if (!loan) return null;
    const toLender = d.recipient === "lender";
    const [recipient, counterpart] = await Promise.all([
      ctx.db.get(toLender ? loan.lenderId : loan.borrowerId),
      ctx.db.get(toLender ? loan.borrowerId : loan.lenderId),
    ]);
    if (!recipient) return null;
    const days = Math.round((Date.parse(loan.endDate) - Date.parse(loan.startDate)) / 86_400_000) + 1;
    return {
      eventId: d.eventId,
      event: d.event,
      occurredAt: new Date(d._creationTime).toISOString(),
      loan: {
        id: loan._id,
        toolName: loan.toolName,
        startDate: loan.startDate,
        endDate: loan.endDate,
        days,
        status: loan.status,
      },
      // First name only: enough for a human email, nothing more.
      counterpart: { firstName: counterpart ? firstName(counterpart.name) : "A neighbour" },
      recipient: { firstName: firstName(recipient.name), email: recipient.email, role: toLender ? "lender" : "borrower" },
    };
  },
});

export const markDelivery = internalMutation({
  args: {
    eventId: v.string(),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed")),
    error: v.optional(v.string()),
    countAttempt: v.optional(v.boolean()),
  },
  handler: async (ctx, { eventId, status, error, countAttempt = true }) => {
    const d = await ctx.db.query("webhookDeliveries").withIndex("by_eventId", (q) => q.eq("eventId", eventId)).unique();
    if (!d) return 0;
    const attempts = d.attempts + (countAttempt ? 1 : 0);
    await ctx.db.patch(d._id, {
      status,
      attempts,
      lastError: error,
      deliveredAt: status === "delivered" ? Date.now() : d.deliveredAt,
    });
    return attempts;
  },
});

/** Sends one event to the n8n webhook. Retries with backoff, then marks it failed (visible to admins). */
export const deliver = internalAction({
  args: { eventId: v.string() },
  handler: async (ctx, { eventId }) => {
    const url = process.env.N8N_LOAN_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.notify.markDelivery, { eventId, status: "failed", error: "N8N_LOAN_WEBHOOK_URL or LENDLOOP_WEBHOOK_SECRET not set" });
      return;
    }
    const payload = await ctx.runQuery(internal.notify.payloadFor, { eventId });
    if (!payload) {
      await ctx.runMutation(internal.notify.markDelivery, { eventId, status: "failed", error: "loan or recipient missing" });
      return;
    }
    const body = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1000));
    let error: string | undefined;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": await sign(secret, timestamp, body),
          "X-LendLoop-Event-Id": eventId,
        },
        body,
      });
      if (res.ok) {
        await ctx.runMutation(internal.notify.markDelivery, { eventId, status: "delivered" });
        return;
      }
      error = `n8n answered HTTP ${res.status}`;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    const attempts = await ctx.runMutation(internal.notify.markDelivery, {
      eventId,
      status: "pending",
      error,
    });
    if (attempts >= MAX_ATTEMPTS) {
      await ctx.runMutation(internal.notify.markDelivery, { eventId, status: "failed", error, countAttempt: false });
      return;
    }
    // 30s, 2m, 8m, 32m
    await ctx.scheduler.runAfter(30_000 * 4 ** (attempts - 1), internal.notify.deliver, { eventId });
  },
});
