/**
 * Password reset by emailed code.
 *
 * Convex Auth resets a forgotten password by emailing a short code and then
 * verifying it, which needs an email provider. This is that provider. It sends
 * the code through Resend and, on the way back, the framework does the rest:
 * the code is stored hashed, expires, is accepted only next to the address it
 * was sent to, and a successful reset replaces the password and signs every
 * other session out.
 *
 * Two deliberate constraints:
 *
 * - No `"use node"`. `src/convex/auth.ts` imports this module and runs in
 *   Convex's default runtime, so only Web APIs are used here: `fetch` for
 *   Resend, `crypto.getRandomValues` for the code.
 * - A cooldown per address. Asking for a reset is reachable by anyone, since it
 *   is part of signing in; without a limit it would cheerfully send mail to any
 *   address someone types. `passwordResetRequests` remembers the last send, so
 *   a second code for the same address waits its turn.
 *
 * Environment:
 *   RESEND_API_KEY   (or AUTH_RESEND_KEY) the Resend API key
 *   AUTH_EMAIL_FROM  optional sender; Resend only delivers from a domain you
 *                    have verified, so the default is their testing address
 */

import { Email } from "@convex-dev/auth/providers/Email";
import { v } from "convex/values";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";

/** How long an emailed code stays usable. */
export const CODE_TTL_SECONDS = 15 * 60;

/** Shortest gap between two codes for the same address. */
export const RESET_COOLDOWN_MS = 60 * 1000;

/** How long a send is remembered. Only the cooldown needs it. */
export const RESET_RECORD_TTL_MS = 60 * 60 * 1000;

/**
 * How long this address must wait for another code, in milliseconds. Zero means
 * one may be sent now.
 *
 * Pure, so the cooldown can be reasoned about (and tested) without a deployment
 * or an email service.
 */
export function cooldownRemainingMs(
  lastSentAt: number | undefined,
  now: number = Date.now(),
  cooldownMs: number = RESET_COOLDOWN_MS,
): number {
  if (lastSentAt === undefined) return 0;
  const waited = now - lastSentAt;
  if (waited >= cooldownMs) return 0;
  // A send recorded in the future (a clock that moved) tells us nothing about
  // how long ago it was, so it counts as the full cooldown rather than none.
  return waited <= 0 ? cooldownMs : cooldownMs - waited;
}

/** When the last reset code was sent to this address, if we remember it. */
export const lastResetRequest = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("passwordResetRequests")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
    return row?.sentAt ?? null;
  },
});

/**
 * Remember a send, so the next one for this address waits out the cooldown.
 *
 * One row per address, rewritten each time, and deleted an hour later — a
 * cooldown is the only thing this table is for, so it keeps nothing.
 */
export const recordResetRequest = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("passwordResetRequests")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, { sentAt: now });
    } else {
      await ctx.db.insert("passwordResetRequests", {
        email: args.email,
        sentAt: now,
      });
    }

    await ctx.scheduler.runAfter(
      RESET_RECORD_TTL_MS,
      internal.passwordReset.forgetResetRequest,
      { email: args.email, sentAt: now },
    );
  },
});

/** Delete a remembered send once it can no longer hold up a cooldown. */
export const forgetResetRequest = internalMutation({
  args: { email: v.string(), sentAt: v.number() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("passwordResetRequests")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
    // A later send scheduled its own cleanup; this run must not delete it.
    if (!row || row.sentAt !== args.sentAt) return;
    if (Date.now() - row.sentAt < RESET_RECORD_TTL_MS) return;
    await ctx.db.delete(row._id);
  },
});

/** The API key that pays for the email, under whichever name it was set. */
function resendKey(): string | undefined {
  return (
    process.env.RESEND_API_KEY?.trim() ||
    process.env.AUTH_RESEND_KEY?.trim() ||
    undefined
  );
}

/** Where reset mail is sent from. */
function senderAddress(): string {
  return (
    process.env.AUTH_EMAIL_FROM?.trim() || "Framer Copy <onboarding@resend.dev>"
  );
}

/**
 * The body of the reset email, in both flavours a mail client may ask for.
 * Pure, so the wording around a code can be checked without sending one.
 */
export function resetEmail(code: string) {
  const minutes = Math.round(CODE_TTL_SECONDS / 60);
  return {
    subject: `${code} is your Framer Copy reset code`,
    text: [
      `Your Framer Copy password reset code is ${code}.`,
      "",
      `It works for the next ${minutes} minutes, and only with this email address.`,
      "If you didn't ask to reset your password, you can ignore this message —",
      "your password stays as it is.",
    ].join("\n"),
    html: [
      `<div style="font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.6">`,
      `<p>Your Framer Copy password reset code is:</p>`,
      `<p style="font-size:28px;font-weight:700;letter-spacing:0.14em">${code}</p>`,
      `<p>It works for the next ${minutes} minutes, and only with this email address.</p>`,
      `<p style="color:#666">If you didn't ask to reset your password, you can ignore this message — your password stays as it is.</p>`,
      `</div>`,
    ].join(""),
  };
}

/** What Convex Auth hands a provider when it asks it to deliver a code. */
type ResetEmailParams = {
  identifier: string;
  token: string;
  provider: { from?: string };
};

/**
 * Six digits, which is what someone can retype from an email. The framework's
 * default is a 32-character string, which cannot be typed at all.
 */
async function generateResetCode(): Promise<string> {
  const draw = new Uint32Array(1);
  crypto.getRandomValues(draw);
  return String(100000 + (draw[0] % 900000));
}

/**
 * Send one code through Resend.
 *
 * Convex Auth passes the action's context as a second argument so a provider
 * can reach the database; its types do not admit that yet (the framework marks
 * its own call with a `@ts-expect-error`), so it is optional here and checked
 * rather than assumed.
 */
async function sendResetEmail(
  { identifier, token, provider }: ResetEmailParams,
  ctx?: ActionCtx,
): Promise<void> {
  if (!ctx) {
    throw new Error(
      "Password reset needs the Convex context Convex Auth passes with the code.",
    );
  }

  const key = resendKey();
  if (!key) {
    throw new Error(
      "Password reset is not set up on this deployment: set RESEND_API_KEY (or AUTH_RESEND_KEY) to a Resend API key.",
    );
  }

  const lastSentAt = await ctx.runQuery(
    internal.passwordReset.lastResetRequest,
    { email: identifier },
  );
  const wait = cooldownRemainingMs(lastSentAt ?? undefined);
  if (wait > 0) {
    throw new Error(
      `A reset code was just sent to ${identifier}. Wait ${Math.ceil(wait / 1000)} seconds before asking for another.`,
    );
  }

  const body = resetEmail(token);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: provider.from,
      to: [identifier],
      subject: body.subject,
      text: body.text,
      html: body.html,
    }),
  });

  if (!response.ok) {
    // Resend explains itself ("domain is not verified", …), and that text is
    // the only way to tell a misconfigured deployment from a real failure.
    const detail = (await response.text()).slice(0, 300);
    throw new Error(
      `Resend refused the reset email (${response.status})${detail ? `: ${detail}` : ""}`,
    );
  }

  await ctx.runMutation(internal.passwordReset.recordResetRequest, {
    email: identifier,
  });
}

/**
 * The reset provider.
 *
 * `Email()` supplies the framework's own check that a code is only accepted
 * alongside the address it was sent to — worth keeping, since six digits are
 * short enough to guess without it. It does not copy `id`, `from`, `maxAge` or
 * a code generator onto the provider it returns, though: those only travel in
 * its `options`, to be merged in later by the framework. Setting them here as
 * well keeps this file's own contract visible — and checkable — without a
 * deployment.
 */
export const PasswordResetEmail = {
  ...Email({ sendVerificationRequest: sendResetEmail }),
  id: "resend",
  from: senderAddress(),
  maxAge: CODE_TTL_SECONDS,
  generateVerificationToken: generateResetCode,
};
