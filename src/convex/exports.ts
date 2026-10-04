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
 */

// ---- Mutations -----------------------------------------------------------

/** Create an export record for a published Framer site and start the build. */
export const createExport = mutation({
  args: {
    siteUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("You must be signed in to export a site.");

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

    const id = await ctx.db.insert("exports", {
      userId,
      siteUrl,
      siteName,
      status: "queued",
      summary: "Queued for export…",
      pages: JSON.stringify([]),
      assets: JSON.stringify([]),
      totalBytes: 0,
      fileCount: 0,
      createdAt: Date.now(),
    });

    // Type-safe scheduling: `internal` carries the real function reference.
    await ctx.scheduler.runAfter(0, internal.build.buildExport, {
      exportId: id,
      siteUrl,
      siteName,
    });

    return id;
  },
});

/** Record a finished build and point the row at the generated archive. */
export const finalizeExport = internalMutation({
  args: {
    exportId: v.id("exports"),
    storageId: v.id("_storage"),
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

/** Record a failed build with a human-readable reason. */
export const failExport = internalMutation({
  args: {
    exportId: v.id("exports"),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.exportId, {
      status: "failed",
      error: args.error,
      summary: "Export failed",
    });
  },
});

/** Mark an export as downloaded once the browser has received the archive. */
export const markDownloaded = mutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new Error("You must be signed in.");
    const doc = await ctx.db.get(args.exportId);
    if (!doc) throw new Error("That export no longer exists.");
    if (doc.userId !== userId) throw new Error("That export belongs to another account.");
    await ctx.db.patch(args.exportId, {
      status: "downloaded",
      downloadedAt: Date.now(),
    });
  },
});

// ---- Queries -------------------------------------------------------------

/** Every export belonging to the signed-in user, newest first. */
export const listExports = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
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
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const doc = await ctx.db.get(args.exportId);
    if (!doc || doc.userId !== userId) return null;
    return doc;
  },
});

/** A short-lived download URL for a finished export's archive. */
export const getDownloadUrl = query({
  args: { exportId: v.id("exports") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const doc = await ctx.db.get(args.exportId);
    if (!doc || doc.userId !== userId || !doc.storageId) return null;
    return await ctx.storage.getUrl(doc.storageId);
  },
});
