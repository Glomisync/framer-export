import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";

/**
 * Ownership-verification records.
 *
 * These stay in the default runtime because only actions may live in a
 * "use node" file; the fetching work happens in `verifySite.ts`.
 */

/** The stored verification for one (user, origin) pair, if any. */
export const findVerification = internalQuery({
  args: { userId: v.string(), origin: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("siteVerifications")
      .withIndex("by_user_origin", (q) =>
        q.eq("userId", args.userId).eq("origin", args.origin),
      )
      .unique();
  },
});

/**
 * Create the pending row for a site, or keep the existing one.
 *
 * A verified site stays verified. A pending site keeps the code already handed
 * out, so the page the user published does not have to be edited again.
 */
export const ensurePendingVerification = internalMutation({
  args: {
    userId: v.string(),
    origin: v.string(),
    siteUrl: v.string(),
    siteName: v.string(),
    token: v.string(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ token: string; status: "pending" | "verified" }> => {
    const existing = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user_origin", (q) =>
        q.eq("userId", args.userId).eq("origin", args.origin),
      )
      .unique();

    if (existing) {
      if (existing.status !== "verified") {
        await ctx.db.patch(existing._id, {
          siteUrl: args.siteUrl,
          siteName: args.siteName,
        });
      }
      return { token: existing.token, status: existing.status };
    }

    await ctx.db.insert("siteVerifications", {
      userId: args.userId,
      origin: args.origin,
      siteUrl: args.siteUrl,
      siteName: args.siteName,
      token: args.token,
      status: "pending",
      createdAt: Date.now(),
    });

    return { token: args.token, status: "pending" as const };
  },
});

/** Flip a pending row to verified once the code is found on the live site. */
export const markSiteVerified = internalMutation({
  args: { userId: v.string(), origin: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user_origin", (q) =>
        q.eq("userId", args.userId).eq("origin", args.origin),
      )
      .unique();

    if (!existing) return false;

    if (existing.status !== "verified") {
      await ctx.db.patch(existing._id, {
        status: "verified",
        verifiedAt: Date.now(),
      });
    }

    return true;
  },
});

// ---- Client-facing -------------------------------------------------------

/** The sites this account has verified, most recently verified first. */
export const myVerifiedSites = query({
  args: {},
  handler: async (ctx) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) return [];

    const rows = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user", (q) => q.eq("userId", String(authId)))
      .collect();

    return rows
      .filter((row) => row.status === "verified")
      .sort(
        (a, b) => (b.verifiedAt ?? b.createdAt) - (a.verifiedAt ?? a.createdAt),
      );
  },
});

/** Drop a verification, so the site has to be proven again before exporting. */
export const removeVerification = mutation({
  args: { origin: v.string() },
  handler: async (ctx, args) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in.");

    const existing = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user_origin", (q) =>
        q.eq("userId", String(authId)).eq("origin", args.origin),
      )
      .unique();

    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});
