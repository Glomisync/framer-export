"use node";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Polar webhook signature verification.
 *
 * Kept separate from the Convex functions in `polar.ts` and free of any Convex
 * or Polar API calls, so the whole scheme can be exercised directly — this is
 * the one piece of the billing path where a quiet mistake would either reject
 * real payments or accept forged ones.
 *
 * Polar signs `${webhookId}.${webhookTimestamp}.${body}` and sends the result as
 * `webhook-signature: v1,<base64 hmac-sha256>`. What changed on 8 September 2026
 * is the key: secrets created from then on follow Standard Webhooks, where the
 * base64 text after `whsec_` is the key material itself, while older secrets
 * sign with the raw `whsec_…` string. Polar's own SDKs try both keys, so a
 * deployment with either vintage of secret verifies — a wrong guess only costs
 * one HMAC.
 */

/** Standard Webhooks' recommended window for rejecting replayed deliveries. */
export const MAX_SIGNATURE_AGE_SECONDS = 5 * 60;

/** The exact bytes Polar signed. */
export function signedContent(
  webhookId: string,
  webhookTimestamp: string,
  body: string,
): string {
  return `${webhookId}.${webhookTimestamp}.${body}`;
}

/**
 * True when the signed timestamp is close enough to now to be a live delivery.
 * `webhook-timestamp` is seconds since the epoch.
 */
export function isFreshTimestamp(
  raw: string,
  nowSeconds: number = Date.now() / 1000,
): boolean {
  const signedAt = Number(raw);
  if (!Number.isFinite(signedAt)) return false;
  return Math.abs(nowSeconds - signedAt) <= MAX_SIGNATURE_AGE_SECONDS;
}

/** Pull the `v1` signatures out of a `webhook-signature` header. */
export function parseSignatures(header: string): string[] {
  const found: string[] = [];
  for (const part of header.split(" ")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const separator = trimmed.indexOf(",");
    if (separator === -1) continue;
    const scheme = trimmed.slice(0, separator);
    const value = trimmed.slice(separator + 1);
    if (scheme === "v1" && value) found.push(value);
  }
  return found;
}

/** The candidate HMAC keys for a secret, newest scheme first. */
export function candidateKeys(secret: string): Buffer[] {
  return [
    // Standard Webhooks: the key is the base64 text after the `whsec_` prefix.
    Buffer.from(secret.replace(/^whsec_/, ""), "base64"),
    // Polar's original scheme: the whole secret string, as UTF-8 bytes.
    Buffer.from(secret, "utf8"),
  ];
}

/** Compare two signatures without leaking where they first differ. */
function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * True when `header` carries a signature that matches this secret and body.
 * A signature is only accepted if it matches under one of the candidate keys.
 */
export function verifyWebhookSignature(
  secret: string,
  content: string,
  header: string,
): boolean {
  const presented = parseSignatures(header);
  if (presented.length === 0) return false;

  for (const key of candidateKeys(secret)) {
    const expected = createHmac("sha256", key).update(content).digest("base64");
    for (const signature of presented) {
      if (constantTimeEquals(expected, signature)) return true;
    }
  }
  return false;
}
