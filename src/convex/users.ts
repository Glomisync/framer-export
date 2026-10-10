import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/**
 * Get the current signed in user. Returns null if the user is not signed in.
 * Usage: const signedInUser = await ctx.runQuery(api.authHelpers.currentUser);
 * THIS FUNCTION IS READ-ONLY. DO NOT MODIFY.
 */
export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    return await ctx.db.get(userId);
  },
});

/**
 * Change the signed-in account's display name.
 *
 * The only profile field the account owns: the email belongs to the sign-in
 * provider and is deliberately not editable here. An empty name clears the
 * field rather than storing whitespace.
 */
export const updateProfile = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new Error("You must be signed in to update your profile.");
    }

    const name = args.name.trim();
    if (name.length > 80) {
      throw new Error("Please keep your name to 80 characters or fewer.");
    }

    await ctx.db.patch(userId, { name: name.length > 0 ? name : undefined });
    return { name };
  },
});
