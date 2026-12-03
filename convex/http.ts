import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { verify } from "./hmac";

/**
 * Endpoints called by n8n. Every request must carry a valid HMAC signature
 * (see hmac.ts) made with LENDLOOP_WEBHOOK_SECRET; anything else gets 401.
 */
const http = httpRouter();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function authorised(req: Request, rawBody: string) {
  const path = new URL(req.url).pathname;
  // GET requests sign "<path>" so the signature is bound to the endpoint.
  const signed = req.method === "GET" ? path : rawBody;
  return verify(
    process.env.LENDLOOP_WEBHOOK_SECRET ?? "",
    req.headers.get("X-LendLoop-Timestamp"),
    req.headers.get("X-LendLoop-Signature"),
    signed,
  );
}

http.route({
  path: "/n8n/daily-reminders",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const auth = await authorised(req, "");
    if (!auth.ok) return json(401, { error: auth.reason });
    return json(200, await ctx.runQuery(internal.automation.dailyReminders, {}));
  }),
});

http.route({
  path: "/n8n/automation-event",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const raw = await req.text();
    const auth = await authorised(req, raw);
    if (!auth.ok) return json(401, { error: auth.reason });
    let b: Record<string, unknown>;
    try {
      b = JSON.parse(raw);
    } catch {
      return json(400, { error: "invalid JSON" });
    }
    const kinds = ["request_notification", "overdue_reminder", "due_reminder", "workflow_error"];
    if (
      typeof b.idempotencyKey !== "string" ||
      b.idempotencyKey.length > 200 ||
      !kinds.includes(String(b.kind)) ||
      !["sent", "failed"].includes(String(b.status))
    ) {
      return json(400, { error: "idempotencyKey, kind and status are required" });
    }
    const result = await ctx.runMutation(internal.automation.recordEvent, {
      idempotencyKey: b.idempotencyKey,
      loanId: typeof b.loanId === "string" ? b.loanId : undefined,
      kind: b.kind as "request_notification" | "overdue_reminder" | "due_reminder" | "workflow_error",
      status: b.status as "sent" | "failed",
      detail: typeof b.detail === "string" ? b.detail : undefined,
    });
    return json(result.ok ? 200 : 404, result);
  }),
});

export default http;
