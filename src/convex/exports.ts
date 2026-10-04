import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

/** VERSION 1: whole multi-page Framer sites, exported by Framer users only. */

// ---- Mutations -----------------------------------------------------------

/** Create an export record and kick off the build. */
export const createExport = mutation({
  args: {
    siteName: v.string(),
    delivery: v.literal("direct_download"),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("exports", {
      siteName: args.siteName,
      delivery: args.delivery,
      summary: "Building your export…",
      status: "queued",
      assetManifest: JSON.stringify([]),
      createdAt: Date.now(),
    });

    // Kick off the build in the background. The UI observes `status` while
    // `buildExport` runs and advances `summary`/`assetManifest`/`downloadedAt`.
    const scheduledId = await ctx.scheduler.runAfter(
      0,
      "exports:build",
      { id },
    );
    // Task handle is intentionally unused; the scheduler completes the build
    // asynchronously and reports status through the `exports` table.
    void scheduledId;
  },
});

/** Mark an export as downloaded so we can report completion and keep the row. */
export const markExported = mutation({
  args: {
    id: v.id("exports"),
    downloadedAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { downloadedAt: args.downloadedAt });
  },
});

// ---- Queries -------------------------------------------------------------

/** Return every export. Used by the /export dashboard so a user can reopen a history row. */
export const listExports = query({
  handler: async (ctx) => {
    return await ctx.db.query("exports").order("desc").take(100);
  },
});

/** Return a single export, or null if missing. */
export const getExport = query({
  args: { id: v.id("exports") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});
