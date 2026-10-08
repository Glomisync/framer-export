import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalMutation,
  mutation,
  query,
} from "./_generated/server";

/**
 * VERSION 1: whole multi-page Framer sites, exported by Framer users only.
 *
 * Every row belongs to the signed-in user who created it. The heavy lifting
 * (fetching the live site, gathering assets, zipping them) happens in the
 * `buildExport` Node action; these functions own the record and its status.
 *
 * For free users the archive is stored only long enough to serve the download:
 * the build action schedules `reclaimFreeStorage` on a short timer, which
 * deletes the ZIP and clears `storageId`. Pro users keep their archives, up to
 * `MAX_STORED_ARCHIVES` at a time.
 */

/** How many full-site archives a pro account may keep stored at once. */
export const MAX_STORED_ARCHIVES = 10;

/**
 * Free-plan allowance per calendar month, counted in exports. A full-site run
 * and a single-page run each use one.
 */
export const FREE_MONTHLY_EXPORTS = 5;

/** How many of those monthly exports may be a whole-site run. */
export const FREE_FULL_SITE_PER_MONTH = 1;

/** What an export pulls down. */
export type ExportMode = "full" | "single";

// ---- Helpers -------------------------------------------------------------

/** The first instant of the current calendar month, UTC. */
function startOfMonth(now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

/** The first instant of the next calendar month, UTC. */
function startOfNextMonth(now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}

/** The fields monthly accounting needs from an export row. */
type UsageRow = {
  createdAt: number;
  status: string;
  mode?: ExportMode;
};

/**
 * How much of this month's free allowance a set of exports has used.
 *
 * Failed builds are not counted — a site that could not be reached should not
 * burn the month. Rows written before `mode` existed were all whole-site runs,
 * so a missing mode counts as "full".
 */
function monthlyUsage(rows: UsageRow[]): { used: number; fullSiteUsed: number } {
  const from = startOfMonth();
  const counted = rows.filter(
    (row) => row.createdAt >= from && row.status !== "failed",
  );
  return {
    used: counted.length,
    fullSiteUsed: counted.filter((row) => (row.mode ?? "full") === "full").length,
  };
}

/** The authenticated user's id as a stable string, for storing on rows. */
async function authIdString(ctx: any): Promise<string | null> {
  const id = await getAuthUserId(ctx);
  return id === null ? null : String(id);
}

/** Throw if there is no authenticated session, returning the auth id string. */
async function requireAuthId(ctx: any): Promise<string> {
  const id = await getAuthUserId(ctx);
  if (id === null) throw new Error("You must be signed in.");
  return String(id);
}

// ---- Mutations -----------------------------------------------------------

/** Create an export record for a published Framer site and start the build. */
export const createExport = mutation({
  args: {
    siteUrl: v.string(),
    // Defaults to a whole-site run so older clients keep working.
    mode: v.optional(v.union(v.literal("full"), v.literal("single"))),
  },
  handler: async (ctx, args) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in.");
    const userId = String(authId);

    const account = await ctx.db.get(authId);
    const isPro = account?.plan === "pro";
    const mode: ExportMode = args.mode ?? "full";

    const raw = args.siteUrl.trim();
    if (!raw) throw new Error("Enter the address of your published Framer site.");

    // Normalize into an absolute https URL before anything else touches it.
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    let parsed: URL;
    try {
      parsed = new URL(withProtocol);
    } catch {
      throw new Error("That does not look like a valid site address.");
    }
    if (!/^https?:$/.test(parsed.protocol)) {
      throw new Error("Only http and https addresses are supported.");
    }
    const siteUrl = parsed.toString();
    const siteName =
      parsed.hostname.replace(/^www\./, "") || "framer-site";

    // Only sites this account has proven it owns may be exported. Verification
    // is remembered per site, so this passes silently after the first success.
    const origin = parsed.origin;
    const verification = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user_origin", (q) =>
        q.eq("userId", userId).eq("origin", origin),
      )
      .unique();

    if (verification?.status !== "verified") {
      throw new Error("Verify that you own this site before exporting it.");
    }

    // Free accounts get a fixed number of exports each calendar month, only
    // one of which may be a whole-site run. Pro accounts are not limited.
    if (!isPro) {
      const { used, fullSiteUsed } = monthlyUsage(
        await ctx.db
          .query("exports")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
      );

      if (used >= FREE_MONTHLY_EXPORTS) {
        throw new Error(
          `You have used all ${FREE_MONTHLY_EXPORTS} free exports for this month. Your allowance resets on the 1st.`,
        );
      }
      if (mode === "full" && fullSiteUsed >= FREE_FULL_SITE_PER_MONTH) {
        throw new Error(
          "Free accounts get one full-site export a month. Pick a single page instead, or wait for your allowance to reset.",
        );
      }
    }

    // Pro accounts may keep up to MAX_STORED_ARCHIVES archives. When the limit
    // is reached, clear the oldest stored archive so there is room for this one.
    if (isPro) {
      const stored = (
        await ctx.db
          .query("exports")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect()
      ).filter((doc) => doc.storageId !== null);

      if (stored.length >= MAX_STORED_ARCHIVES) {
        stored.sort((a, b) => a.createdAt - b.createdAt);
        const oldest = stored[0];
        if (oldest.storageId) {
          await ctx.storage.delete(oldest.storageId);
          await ctx.db.patch(oldest._id, { storageId: null });
        }
      }
    }

    const id = await ctx.db.insert("exports", {
      userId,
      siteUrl,
      siteName,
      status: "queued",
      mode,
      summary: "Queued for export…",
      pages: JSON.stringify([]),
      assets: JSON.stringify([]),
      totalBytes: 0,
      fileCount: 0,
      storageId: null,
      createdAt: Date.now(),
    });

    // Type-safe scheduling: `internal` carries the real function reference.
    await ctx.scheduler.runAfter(0, internal.build.buildExport, {
      exportId: id,
      siteUrl,
      siteName,
      isPro,
      mode,
    });

    return id;
  },
});

/** Record a finished build and point the row at the generated archive. */
export const finalizeExport = internalMutation({
  args: {
    exportId: v.id("exports"),
    storageId: v.union(v.id("_storage"), v.null()),
    pages: v.array(v.string()),
    assets: v.array(v.string()),
    totalBytes: v.number(),
    fileCount: v.number(),
    referenceCount: v.number(),
    unresolvedCount: v.number(),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.exportId, {
      status: "ready",
      summary: args.summary,
      pages: JSON.stringify(args.pages),
      assets: JSON.stringify(args.assets),
      totalBytes: args.totalBytes,
      fileCount: args.fileCount,
      referenceCount: args.referenceCount,
      unresolvedCount: args.unresolvedCount,
      storageId: args.storageId,
      error: undefined,
    });
  },
});

/** Record that a build failed so the UI can show the error instead of "building…". */
export const failExport = internalMutation({
  args: {
    exportId: v.id("exports"),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.exportId, {
      status: "failed",
      error: args.error,
    });
  },
});

/**
 * Delete a free user's stored archive and clear the row.
 *
 * Scheduled by the build action a short time after the export completes, so a
 * free account never keeps the ZIP beyond its download window. Internal-only,
 * so it takes the export id directly rather than relying on an auth session.
 */
export const reclaimFreeStorage = internalMutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.exportId);
    if (!doc || !doc.storageId) return;
    await ctx.storage.delete(doc.storageId);
    await ctx.db.patch(args.exportId, { storageId: null });
  },
});

/**
 * Set an account's plan.
 *
 * Internal, so it can be run from the Convex dashboard (or later from a
 * billing webhook) and never from the client. Downgrading to "free" reclaims
 * every stored archive the account still has, so a downgrade cannot keep
 * holding server space.
 */
export const setUserPlan = internalMutation({
  args: {
    userId: v.id("users"),
    plan: v.union(v.literal("free"), v.literal("pro")),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, { plan: args.plan });
    if (args.plan !== "free") return;

    const userId = String(args.userId);
    const stored = (
      await ctx.db
        .query("exports")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect()
    ).filter((doc) => doc.storageId !== null);

    for (const doc of stored) {
      if (!doc.storageId) continue;
      await ctx.storage.delete(doc.storageId);
      await ctx.db.patch(doc._id, { storageId: null });
    }
  },
});

/** Mark an export as downloaded once the browser has received the archive. */
export const markDownloaded = mutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    const userId = await requireAuthId(ctx);
    const doc = await ctx.db.get(args.exportId);
    if (!doc) throw new Error("That export no longer exists.");
    if (doc.userId !== userId) throw new Error("That export belongs to another account.");
    await ctx.db.patch(args.exportId, {
      status: "downloaded",
      downloadedAt: Date.now(),
    });
  },
});

/**
 * Delete one of the signed-in user's exports.
 *
 * If the row still holds a stored archive (pro accounts keep them), the blob is
 * deleted too, which is what frees the account's storage slot.
 */
export const deleteExport = mutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    const userId = await requireAuthId(ctx);
    const doc = await ctx.db.get(args.exportId);
    if (!doc) return;
    if (doc.userId !== userId) {
      throw new Error("That export belongs to another account.");
    }
    if (doc.storageId) {
      await ctx.storage.delete(doc.storageId);
    }
    await ctx.db.delete(args.exportId);
  },
});

// ---- Queries -------------------------------------------------------------

/** Every export belonging to the signed-in user, newest first. */
export const listExports = query({
  args: {},
  handler: async (ctx) => {
    const userId = await authIdString(ctx);
    if (userId === null) return [];
    return await ctx.db
      .query("exports")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(100);
  },
});

/** A single export, only if it belongs to the signed-in user. */
export const getExport = query({
  args: { exportId: v.id("exports") },
  handler: async (ctx, args) => {
    const userId = await authIdString(ctx);
    if (userId === null) return null;
    const doc = await ctx.db.get(args.exportId);
    if (!doc || doc.userId !== userId) return null;
    return doc;
  },
});

/** The signed-in account's plan, storage use, and this month's allowance. */
export const myPlan = query({
  args: {},
  handler: async (ctx) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) {
      return {
        plan: "free" as const,
        stored: 0,
        limit: MAX_STORED_ARCHIVES,
        monthly: {
          used: 0,
          limit: FREE_MONTHLY_EXPORTS,
          fullSiteUsed: 0,
          fullSiteLimit: FREE_FULL_SITE_PER_MONTH,
          resetsAt: startOfNextMonth(),
        },
      };
    }
    const account = await ctx.db.get(authId);
    const userId = String(authId);
    const rows = await ctx.db
      .query("exports")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const { used, fullSiteUsed } = monthlyUsage(rows);

    return {
      plan: account?.plan === "pro" ? ("pro" as const) : ("free" as const),
      stored: rows.filter((doc) => doc.storageId !== null).length,
      limit: MAX_STORED_ARCHIVES,
      monthly: {
        used,
        limit: FREE_MONTHLY_EXPORTS,
        fullSiteUsed,
        fullSiteLimit: FREE_FULL_SITE_PER_MONTH,
        resetsAt: startOfNextMonth(),
      },
    };
  },
});

/** A short-lived download URL for a finished export's archive. */
export const getDownloadUrl = query({
  args: { exportId: v.id("exports") },
  handler: async (ctx, args) => {
    const userId = await authIdString(ctx);
    if (userId === null) return null;

    const doc = await ctx.db.get(args.exportId);
    if (!doc || doc.userId !== userId) return null;

    // No storage on the row means there is nothing to download.
    if (!doc.storageId) return null;

    return await ctx.storage.getUrl(doc.storageId);
  },
});
