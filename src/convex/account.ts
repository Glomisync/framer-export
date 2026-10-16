import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation } from "./_generated/server";
import { grantsPro } from "./subscriptionRules";

/**
 * Deleting an account.
 *
 * The Terms promise that an account can be deleted at any time, so this is the
 * code that makes the promise true: the export records and the archives they
 * point at, the site verifications, the password-reset cooldown, and the auth
 * rows that let the address sign in at all go in one pass.
 *
 * The only part outside Convex is money. An account on Pro has a live Polar
 * subscription that would keep renewing after the account is gone, so it is
 * cancelled first — and when that cancellation cannot be confirmed, nothing is
 * deleted. That ordering is also why the public entry point is an action: a
 * mutation cannot reach the network, and the cancel has to be settled before
 * the purge rather than after it.
 */

/** What the client needs in order to say what happened. */
type DeletionReceipt = {
  /** True when a live subscription was stopped from renewing. */
  subscriptionCancelled: boolean;
  /** When a cancelled subscription's paid period ends, if Polar said. */
  endsAt: number | null;
};

/**
 * Delete the signed-in account.
 *
 * Nothing is kept: the address can sign up again afterwards as a new account,
 * with no history attached to it.
 */
export const deleteAccount = action({
  args: {},
  handler: async (ctx): Promise<DeletionReceipt> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) {
      throw new Error("You must be signed in to delete your account.");
    }
    const userId = String(authId);

    const account = await ctx.runQuery(internal.exports.billingAccount, {
      userId,
    });

    // The row can be missing while the token that identifies the caller is
    // still valid: a deletion that ran a moment ago and lost its answer on the
    // way back, or a row an operator removed from the dashboard. The purge is
    // still worth running — it clears anything the row's disappearance left
    // behind — but there is no subscription left to look up, so the cancel is
    // skipped rather than guessed at.

    // A subscription that will bill again is one whose status grants Pro:
    // `active` renews, `trialing` becomes the first charge, and `past_due` is
    // Polar still retrying the last one. A cancelled or paused subscription
    // bills nobody. The plan is checked as well, so an account marked Pro by
    // hand still has its subscription stopped when there is one to stop.
    // The lifetime tier is deliberately absent here: a one-time purchase has
    // no subscription, so there is nothing to cancel and nothing renews.
    const subscriptionId =
      account?.subscriptionId ?? null;
    let subscriptionCancelled = false;
    let endsAt: number | null = null;

    if (
      account !== null &&
      subscriptionId !== null &&
      (account.plan === "pro" ||
        (account.plan !== "lifetime" &&
          grantsPro(account.subscriptionStatus ?? "")))
    ) {
      // Deliberately before the purge: if Polar refuses, the account is left
      // exactly as it was, with the reason shown, rather than deleted while a
      // card is still on the hook for a renewal.
      const cancelled = await ctx.runAction(
        internal.polar.cancelSubscriptionAtPeriodEnd,
        { subscriptionId },
      );
      subscriptionCancelled = true;
      endsAt = cancelled.endsAt;
    }

    await ctx.runMutation(internal.account.purgeAccount, {
      userId,
      email: account?.email ?? undefined,
    });

    return { subscriptionCancelled, endsAt };
  },
});

/**
 * Remove everything belonging to one account.
 *
 * Internal, and keyed by an explicit user id like the billing mutations: the
 * action above is what reads the session, and this only ever runs with the id
 * that action resolved from it.
 *
 * The order matters in one place — an export's archive is deleted before its
 * row, so a failure part way through can never leave a row pointing at a file
 * that is already gone. A row without an archive is still a working row.
 */
export const purgeAccount = internalMutation({
  args: {
    userId: v.string(),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // The archives, then the records that point at them. The deploy bundle —
    // a derivative artifact generated on demand for paid exports — goes with
    // its source, or account deletion would orphan a blob nothing can reach.
    const rows = await ctx.db
      .query("exports")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const doc of rows) {
      if (doc.storageId) await ctx.storage.delete(doc.storageId);
      if (doc.deployStorageId) {
        try {
          await ctx.storage.delete(doc.deployStorageId);
        } catch {
          // Already gone — the row deletion below is what matters.
        }
      }
      await ctx.db.delete(doc._id);
    }

    // The one-device-one-account binding: reclaiming it is what lets the
    // device start (or sign into) another account afterwards, so it goes in
    // this purge rather than surviving as a lock nobody can release. One
    // binding is expected, but the index is cheap and a crash mid-rewrite
    // could have left two.
    await ctx.runMutation(internal.deviceGuard.unbindAccount, {
      userId: args.userId,
    });

    // Sites this account had proved it owned.
    const verifications = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const doc of verifications) await ctx.db.delete(doc._id);

    // The reset cooldown is keyed by the address, which is the last place the
    // address appears on its own.
    const email = args.email;
    if (email) {
      const request = await ctx.db
        .query("passwordResetRequests")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (request) await ctx.db.delete(request._id);
    }

    const accountId = ctx.db.normalizeId("users", args.userId);
    if (!accountId) return;

    // Sessions first, so nothing already in flight can keep using one. Their
    // refresh tokens go with them — the framework's own sign-out removes the
    // same pair, but that is never reached once the account is gone.
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("userId", (q) => q.eq("userId", accountId))
      .collect();
    for (const session of sessions) {
      const tokens = await ctx.db
        .query("authRefreshTokens")
        .withIndex("sessionId", (q) => q.eq("sessionId", session._id))
        .collect();
      for (const token of tokens) await ctx.db.delete(token._id);
      await ctx.db.delete(session._id);
    }

    // The provider accounts — the password itself lives on these — plus the
    // codes issued against them and the sign-in limits keyed by the address.
    // Removing them is what lets the same address start again from scratch; an
    // account row left behind would report the email as already taken.
    const accounts = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", (q) => q.eq("userId", accountId))
      .collect();
    for (const account of accounts) {
      const codes = await ctx.db
        .query("authVerificationCodes")
        .withIndex("accountId", (q) => q.eq("accountId", account._id))
        .collect();
      for (const code of codes) await ctx.db.delete(code._id);

      const limits = await ctx.db
        .query("authRateLimits")
        .withIndex("identifier", (q) =>
          q.eq("identifier", account.providerAccountId),
        )
        .collect();
      for (const limit of limits) await ctx.db.delete(limit._id);

      await ctx.db.delete(account._id);
    }

    // Finally the row everything above pointed at.
    if (await ctx.db.get(accountId)) await ctx.db.delete(accountId);

    // Two tables are left alone on purpose. `authVerifiers` holds short-lived
    // OAuth PKCE secrets, has no index back to a session, and this project
    // never signs in that way. `rateLimitEvents` holds counts keyed by an
    // opaque id rather than by a person, and expires on its own.
  },
});
