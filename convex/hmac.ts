/**
 * HMAC-SHA256 signing shared by outgoing webhooks (Convex -> n8n) and
 * incoming calls (n8n -> Convex HTTP endpoints).
 *
 * Signature = hex(HMAC_SHA256(secret, `${timestamp}.${rawBody}`))
 * Headers:    X-LendLoop-Timestamp (unix seconds), X-LendLoop-Signature
 * Receivers reject requests older than 5 minutes (replay protection) and
 * compare signatures in constant time.
 */
const enc = new TextEncoder();
export const MAX_SKEW_SECONDS = 300;

async function key(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

function toHex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sign(secret: string, timestamp: string, rawBody: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await key(secret), enc.encode(`${timestamp}.${rawBody}`));
  return toHex(sig);
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verify(
  secret: string,
  timestamp: string | null,
  signature: string | null,
  rawBody: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!secret) return { ok: false, reason: "server secret not configured" };
  if (!timestamp || !signature) return { ok: false, reason: "missing signature headers" };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: "stale or invalid timestamp" };
  }
  const expected = await sign(secret, timestamp, rawBody);
  return safeEqual(expected, signature.toLowerCase()) ? { ok: true } : { ok: false, reason: "bad signature" };
}
