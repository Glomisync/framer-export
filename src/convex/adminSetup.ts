import { mutation } from "./_generated/server";
import { ROLES } from "./schema";

/**
 * One-of setup: promote the deployment's owner account to admin.
 *
 * The operator's email is already public knowledge on the site (it is the
 * support address), so hard-coding it here adds no exposure. What it does add
 * is a single, auditable mutation the Convex dashboard can run once — no
 * toggling table cells by hand, no risk of mistyping a document id.
 *
 * Idempotent; refuses to silently apply a different role twice, so running it
 * again cannot accidentally downgrade someone to "admin" after an operator
 * manually set another role on purpose.
 */
export const promoteOwnerToAdmin = mutation({
  args: {},
  handler: async (ctx) => {
    const OWNER_EMAIL = "aerixlabs@gmail.com";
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

    if (pending.role === ROLES.ADMIN) {
      return { applied: false, reason: `${OWNER_EMAIL} is already an admin.` };
    }

    await ctx.db.patch(pending._id, { role: ROLES.ADMIN });
    return {
      applied: true,
      reason: `${OWNER_EMAIL} (${pending._id}) promoted to ${ROLES.ADMIN}.`,
    };
  },
});
