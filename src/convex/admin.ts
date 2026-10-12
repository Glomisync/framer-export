import { getAuthUserId } from "@convex-dev/auth/server";
import type { QueryCtx } from "./_generated/server";
import { query } from "./_generated/server";
import { ROLES } from "./schema";

/**
 * Operator-only views for /admin, guarded by the account's `role` field.
 *
 * `role` already exists on the users table ("admin" | "user" | "member") and
 * is never written by anything the browser can call — setting yourself admin
 * requires the Convex dashboard, which is exactly the security we want:
 * whoever controls the deployment controls the panel.
 */

/**
 * The admin's account id, or null when the caller may not see the panel.
 *
 * Returning null instead of throwing keeps a failed subscription off the
 * page's render path — Convex surfaces a thrown server error through useQuery
 * as a render-time error, which the error boundary would turn into a full
 * "something went wrong" screen. Null carries no data, so refusing this way is
 * exactly as safe as refusing by throwing.
 */
async function requireAdmin(ctx: QueryCtx): Promise<string | null> {
  const authId = await getAuthUserId(ctx);
  if (authId === null) return null;
  const account = await ctx.db.get(authId);
  if (account?.role !== ROLES.ADMIN) return null;
  return String(authId);
}

/**
 * Everything the panel's top row shows, in one query.
 *
 * All of it is page-loads worth of indexed reads; nothing here is a decision an
 * untrusted input can influence, so the aggregation runs freely.
 */
export const adminStats = query({
  args: {},
  handler: async (ctx) => {
    if ((await requireAdmin(ctx)) === null) return null;

    const monthStart = (() => {
      const date = new Date();
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
    })();

    const exports = await ctx.db.query("exports").collect();
    const rateEvents = await ctx.db.query("rateLimitEvents").collect();

    let users = 0;
    let proCount = 0;
    let lifetimeCount = 0;
    let paidCount = 0;
    for await (const user of ctx.db.query("users")) {
      users += 1;
      if (user.plan === "pro") proCount += 1;
      if (user.plan === "lifetime") lifetimeCount += 1;
      if (user.plan === "pro" || user.plan === "lifetime") paidCount += 1;
    }

    let storedCount = 0;
    let storedBytes = 0;
    let finishedCount = 0;
    let failedCount = 0;
    let buildingCount = 0;
    let monthCount = 0;
    let fullSiteCount = 0;
    let totalBytesAll = 0;
    let totalFiles = 0;
    for (const row of exports) {
      if (row.storageId !== null) {
        storedCount += 1;
        storedBytes += row.totalBytes ?? 0;
      }
      if (row.status === "failed") failedCount += 1;
      else if (row.status === "queued" || row.status === "building")
        buildingCount += 1;
      else finishedCount += 1;
      if (row.createdAt >= monthStart) {
        monthCount += 1;
        if ((row.mode ?? "full") === "full") fullSiteCount += 1;
      }
      if (row.status !== "failed") {
        totalBytesAll += row.totalBytes ?? 0;
        totalFiles += row.fileCount ?? 0;
      }
    }

    return {
      users: { total: users, paid: paidCount, pro: proCount, lifetime: lifetimeCount },
      exports: {
        total: exports.length,
        finished: finishedCount,
        failed: failedCount,
        building: buildingCount,
        thisMonth: monthCount,
        fullSiteThisMonth: fullSiteCount,
      },
      bytes: {
        storedNow: storedBytes,
        downloadedAllTime: totalBytesAll,
      },
      files: {
        downloadedAllTime: totalFiles,
        storedNow: storedCount,
      },
      rateEvents: rateEvents.length,
    };
  },
});

/**
 * The users behind the totals, newest first.
 *
 * Returns only fields an operator needs at a glance — no Polar linkage, no
 * subscription internals. Counting each account's rows separately keeps the
 * shape flat and the table simple.
 */
export const adminUsers = query({
  args: {},
  handler: async (ctx) => {
    if ((await requireAdmin(ctx)) === null) return null;

    const rows: {
      id: string;
      email: string | null;
      plan: string;
      createdAt: number | null;
      role: string | null;
      exports: number;
      failedExports: number;
      storedCount: number;
    }[] = [];

    for await (const user of ctx.db.query("users").order("desc")) {
      const userId = String(user._id);
      const userExports = await ctx.db
        .query("exports")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect();

      rows.push({
        id: userId,
        email: user.email ?? null,
        plan: user.plan ?? "free",
        createdAt: null,
        role: user.role ?? null,
        exports: userExports.length,
        failedExports: userExports.filter((row) => row.status === "failed")
          .length,
        storedCount: userExports.filter((row) => row.storageId !== null).length,
      });
    }

    return rows;
  },
});
