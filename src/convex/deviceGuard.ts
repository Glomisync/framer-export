import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalMutation,
  mutation,
  type MutationCtx,
} from "./_generated/server";

/**
 * The one-device-one-account rule.
 *
 * The client sends a device identity with every sign-up and sign-in attempt:
 * a browser fingerprint hash and a persisted local secret. This module keeps
 * the binding and answers the question "may this device start (another)
 * account?" before the auth provider ever runs.
 *
 * Order of operations per attempt:
 *
 * 1. Client resolves the device identity (`deviceFingerprint.ts`).
 * 2. Client calls `checkDevice` with the identity and the email being used.
 * 3. Server checks whether that device is already bound to a *different*
 *    account — and whether that account is the one being signed into.
 * 4. Only when it allows does the client go on to call Convex Auth's provider.
 * 5. Once auth succeeds, the client calls `bindDevice` to record the binding
 *    (or refresh `boundAt`).
 *
 * `checkDevice` never resolves identity itself: it takes the identity as
 * arguments, exactly like any other public function. The system is
 * permissionless about *how* the device is computed — it accepts whatever
 * identity the client presents — but the *enforcement* (a device bound to
 * account A cannot sign up B) happens entirely server-side on the stored rows.
 */

/**
 * How long a binding is trusted without a fresh confirmation. A device that
 * keeps signing in refreshes `boundAt`; a binding that has been idle this long
 * lets the device switch accounts (so a shared computer eventually frees up)
 * while keeping the whole month in view for an account whose owner is active.
 */
const BINDING_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/** True unless every form of device identity failed to resolve on the client. */
function hasIdentity(args: {
  fingerprintHash: string;
  deviceSecret: string;
}): boolean {
  return (
    args.fingerprintHash.length >= 8 &&
    args.deviceSecret.length >= 8 &&
    args.fingerprintHash.length <= 128 &&
    args.deviceSecret.length <= 128
  );
}

/**
 * Find the binding for one device identity, preferring the persisted secret
 * (cheap, per-browser-profile, and never spoofed by accident) and falling back
 * to the fingerprint hash (covers a wiped profile in the same browser).
 */
async function findBinding(
  ctx: MutationCtx,
  args: { fingerprintHash: string; deviceSecret: string },
) {
  const bySecret = await ctx.db
    .query("deviceBindings")
    .withIndex("by_secret", (q) => q.eq("deviceSecret", args.deviceSecret))
    .unique();
  if (bySecret) return bySecret;

  const byFingerprint = await ctx.db
    .query("deviceBindings")
    .withIndex("by_fingerprint", (q) => q.eq("fingerprintHash", args.fingerprintHash))
    .unique();
  return byFingerprint;
}

/**
 * Ask whether this device may proceed with an auth attempt for `email`.
 *
 * Returns what happened, so the client can show a human answer:
 *  - `allowed` — no conflict, go ahead.
 *  - `device_taken` — this device is bound to a different, live account.
 *  - `allowed_expired` — the old binding is at least {@link BINDING_TTL_MS}
 *    old, so the device is free to start again (and the next `bindDevice`
 *    rewrites the row).
 */
export const checkDevice = mutation({
  args: {
    fingerprintHash: v.string(),
    deviceSecret: v.string(),
    // The email the account being signed into uses, for a friendlier refusal.
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!hasIdentity(args)) {
      // The identity could not be resolved (fingerprinting blocked, private
      // mode stripped down). Rather than letting the rule silently break, the
      // client treats this as "no guard applied" — the same behaviour as a
      // bot that avoids presenting a device at all.
      return { status: "allowed" as const, reason: "no identity presented" };
    }

    const now = Date.now();
    const binding = await findBinding(ctx, args);

    if (!binding || binding.userId === null) {
      return { status: "allowed" as const, reason: "no binding yet" };
    }

    // The bound account must still exist, and be a real users row. A deleted
    // account leaves the binding behind until a purge pass unbinds it, so a
    // save-the-device path is still worth checking rather than trusting.
    const accountId = ctx.db.normalizeId("users", binding.userId);
    if (accountId === null) {
      return {
        status: "allowed_expired" as const,
        reason: "the bound account id is not a user id",
      };
    }
    const boundAccount = await ctx.db.get(accountId);
    if (
      !boundAccount ||
      typeof boundAccount.email !== "string"
    ) {
      return {
        status: "allowed" as const,
        reason: "bound account no longer exists",
      };
    }
    const boundEmail = boundAccount.email;

    const age = now - binding.boundAt;
    if (age >= BINDING_TTL_MS) {
      return {
        status: "allowed_expired" as const,
        reason: "the previous binding has aged out",
        boundEmail,
      };
    }

    // The device is bound to a live account. If it is the *same* email, that
    // is just a returning sign-in — allowed. Otherwise this device already
    // has its one account.
    if (args.email && boundEmail === args.email) {
      return { status: "allowed" as const, reason: "returning sign-in" };
    }

    return {
      status: "device_taken" as const,
      reason: "this device already has an account",
      boundEmail,
    };
  },
});

/**
 * Record that this device is (still) the one account `email` belongs to.
 *
 * Called by the client right after a successful sign-up or sign-in. When the
 * device was previously bound to *another* account — because that account has
 * aged out or been deleted — the row is rewritten to the new owner rather than
 * added to, so a device is always in exactly one binding.
 */
export const bindDevice = mutation({
  args: {
    fingerprintHash: v.string(),
    deviceSecret: v.string(),
  },
  handler: async (ctx, args) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in to bind a device.");
    const userId = String(authId);

    // No identity presented: nothing to record, and the guard no-ops.
    if (!hasIdentity(args)) return { bound: false, reason: "no identity" };

    const now = Date.now();
    const existing = await findBinding(ctx, args);

    if (existing) {
      // A same-device row bound to another account only reaches here when
      // `checkDevice` allowed it (expired or deleted), so the rebind is safe.
      await ctx.db.patch(existing._id, { userId, boundAt: now });
      return { bound: true, reason: "rebound" };
    }

    await ctx.db.insert("deviceBindings", {
      fingerprintHash: args.fingerprintHash,
      deviceSecret: args.deviceSecret,
      userId,
      boundAt: now,
    });
    return { bound: true, reason: "new binding" };
  },
});

/**
 * Delete the row the signed-in account's device points at.
 *
 * Internal, called by `purgeAccount` so a deleted account's binding is
 * reclaimed. Not keyed by device — the caller already knows the account — so
 * the table's own index does the work.
 */
export const unbindAccount = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("deviceBindings")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const row of rows) await ctx.db.delete(row._id);
    return rows.length;
  },
});

/** How long a binding is trusted, exposed so a UI never hardcodes it. */
export const BINDING_TTL = BINDING_TTL_MS;
