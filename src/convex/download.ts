import { v } from "convex/values";
import { mutation } from "./_generated/server";

/**
 * VERSION 1: mark a completed export as downloaded.
 *
 * The `buildExport` action runs on the server and writes the exact site files
 * into the custodial mounted directory. Once that succeeds, the browser
 * downloads the ZIP. This mutation only needs to record the moment the
 * download began, so the UI can show a completed state and we do not revisit
 * the same row on a retried build.
 */

export const markExported = mutation({
  args: {
    exportId: v.id("exports"),
    downloadedAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.exportId, {
      downloadedAt: args.downloadedAt,
      status: "downloaded",
    });
  },
});
