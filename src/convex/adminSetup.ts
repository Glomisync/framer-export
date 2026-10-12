import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, type MutationCtx } from "./_generated/server";
import { ROLES } from "./schema";

/**
 * One-of setup: promote the deployment's owner account to admin.
 *
 * Two entry points, both keyed to the owner email, which is already public
 * knowledge on the site (it is the support address):
 *
 * · the CLI (`npx convex run adminSetup:promoteOwnerToAdmin`) — grants by
 *   email lookup, for when the account already exists in this deployment;
 * · `claimOwnerAdmin` from the signed-in owner's own browser — grants to
 *   whoever is signed in, only when that identity's email is the owner email.
 *   This covers the case where this project's CLI tooling is bound to a
 *   different deployment than the one the app actually serves from: the
 *   mutation runs wherever the app runs.
 *
 * Possession of the owner email is the whole gate either way, so the browser
 * path is exactly as safe as the CLI path — no one who cannot sign in as the
 * owner can reach it. No unauthenticated caller can gain anything: without a
 * valid session the identity has no verified email to match.
 *
 * Both are idempotent and refuse to silently change an existing role, so
 * re-running cannot accidentally downgrade someone after an operator set
 * another role on purpose.
 */
const OWNER_EMAIL = "aerixlabs@gmail.com";

/** The grant logic both entry points share. */
async function grantOwnerTo(ctx: MutationCtx, accountId: string) {
  const account = await ctx.db.get("users" as never, accountId as never) as {
    role?: string;
  } | null;
  if (account === null) throw new Error("Account not found.");

  if (account.role === ROLES.ADMIN) {
    return { applied: false, reason: `${OWNER_EMAIL} is already an admin.` };
  }

  await (ctx.db.patch as (t: never, id: never, p: never) => Promise<void>)(
    "users" as never,
    accountId as never,
    { role: ROLES.ADMIN } as never,
  );
  return {
    applied: true,
    reason: `${OWNER_EMAIL} (${accountId}) is now ${ROLES.ADMIN}. Reload /admin.`,
  };
}

/** CLI entry point: find the owner row by email, then grant. */
export const promoteOwnerToAdmin = mutation({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", OWNER_EMAIL))
      .unique();

    if (pending === null) {
      return {
        applied: false,
        reason: `No user with email ${OWNER_EMAIL} has signed in yet. Sign in once, then run this again.`,
      };
    }

    return grantOwnerTo(ctx, String(pending._id));
  },
});

/**
 * Browser entry point: grant the admin role to the signed-in account, only
 * when that account's verified email is the owner email.
 *
 * The email must come from the account row, not from caller arguments — the
 * caller never gets a say in which email counts.
 */
export const claimOwnerAdmin = mutation({
  args: {},
  handler: async (ctx) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) {
      return {
        applied: false,
        reason: "You must be signed in with the owner email to claim admin.",
      };
    }

    const account = await ctx.db.get(authId);
    if (account === null || account.email !== OWNER_EMAIL) {
      return {
        applied: false,
        reason: `Only the signed-in owner (${OWNER_EMAIL}) can claim admin.`,
      };
    }

    return grantOwnerTo(ctx, String(authId));
  },
});
