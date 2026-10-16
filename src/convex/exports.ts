import type { Id } from "./_generated/dataModel";
import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { enforceRateLimits, exportStartRequests } from "./rateLimits";
import {
  MAX_CONCURRENT_BUILDS_FREE,
  MAX_CONCURRENT_BUILDS_PRO,
} from "./rateRules";
import { normalizeSiteUrl, siteNameFrom, siteOrigin } from "./siteRules";
import { grantsPro, isPaidPlan, shouldApplyEvent } from "./subscriptionRules";

/**
 * VERSION 1: whole multi-page Framer sites, exported by Framer users only.
 *
 * Every row belongs to the signed-in user who created it. The heavy lifting
 * (fetching the live site, gathering assets, zipping them) happens in the
 * `buildExport` Node action; these functions own the record and its status.
 *
 * Where the archives live depends on the plan. Free and Lifetime accounts
 * keep none: the build action schedules `reclaimAfterWindow` on a short timer,
 * which deletes the ZIP and clears `storageId`. Pro (the $9/month subscription)
 * is the storage plan — the timer keeps the account's archives instead, up to
 * `PRO_MAX_STORED_ARCHIVES` at a time, evicting the oldest beyond that.
 */

/**
 * How many archives an active Pro subscription may keep stored at once.
 * Reaching the cap never blocks a new export — the oldest saved ZIP is
 * evicted to make room.
 */
export const PRO_MAX_STORED_ARCHIVES = 20;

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
async function authIdString(
  ctx: QueryCtx | MutationCtx,
): Promise<string | null> {
  const id = await getAuthUserId(ctx);
  return id === null ? null : String(id);
}

/** Throw if there is no authenticated session, returning the auth id string. */
async function requireAuthId(ctx: QueryCtx | MutationCtx): Promise<string> {
  const id = await getAuthUserId(ctx);
  if (id === null) throw new Error("You must be signed in.");
  return String(id);
}

/**
 * Delete every archive this account still has stored, clearing `storageId` on
 * each row. Called when an account drops to free, whether from a billing
 * webhook or from an operator, so a downgrade can never keep holding space.
 */
async function reclaimStoredArchives(
  ctx: MutationCtx,
  userId: string,
): Promise<void> {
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
    const isPro = isPaidPlan(account?.plan);
    const mode: ExportMode = args.mode ?? "full";

    // The same parser the dashboard uses, so the two can never disagree about
    // what a pasted address means.
    const parsed = normalizeSiteUrl(args.siteUrl);
    const siteUrl = parsed.toString();
    const siteName = siteNameFrom(parsed);

    // Only sites this account has proven it owns may be exported. Verification
    // is remembered per site, so this passes silently after the first success.
    const origin = siteOrigin(parsed);
    const verification = await ctx.db
      .query("siteVerifications")
      .withIndex("by_user_origin", (q) =>
        q.eq("userId", userId).eq("origin", origin),
      )
      .unique();

    if (verification?.status !== "verified") {
      throw new Error("Verify that you own this site before exporting it.");
    }

    // Read this account's exports once; every check below is about them.
    const rows = await ctx.db
      .query("exports")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    // Free accounts get a fixed number of exports each calendar month, only
    // one of which may be a whole-site run. Pro accounts are not limited.
    if (!isPro) {
      const { used, fullSiteUsed } = monthlyUsage(rows);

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

    // A build that is still running is still fetching a site. Letting one
    // account start the next one mid-build is how a queue becomes a stall.
    const building = rows.filter(
      (doc) => doc.status === "queued" || doc.status === "building",
    ).length;
    const allowedBuilding = isPro
      ? MAX_CONCURRENT_BUILDS_PRO
      : MAX_CONCURRENT_BUILDS_FREE;
    if (building >= allowedBuilding) {
      throw new Error(
        building === 1
          ? "You already have an export building. Wait for it to finish, then start the next one."
          : `You already have ${building} exports building. Wait for them to finish, then start the next one.`,
      );
    }

    // Bursts, and how much of one site free accounts may export in a day.
    // Recorded only if every limit allows this one, so a refusal never spends
    // an allowance.
    await enforceRateLimits(ctx, exportStartRequests({ userId, isPro, origin }));

    // Whether an archive stays is decided by the reclaim timer, an hour after
    // the build: it re-reads the account's plan at that moment, so buying or
    // losing Pro between here and then lands on the right side either way.
    // Nothing to evict at creation — the cap is enforced when the timer runs.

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
    // The account may have been deleted while this build was running. There is
    // no row left to record the result on, so the finished upload is dropped
    // rather than left in storage as an orphan nobody can reach.
    if (!(await ctx.db.get(args.exportId))) {
      if (args.storageId) await ctx.storage.delete(args.storageId);
      return;
    }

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
    // A deleted account has no row to fail: deleting the account mid-build is a
    // legitimate end to the build, not an error worth recording anywhere.
    if (!(await ctx.db.get(args.exportId))) return;

    await ctx.db.patch(args.exportId, {
      status: "failed",
      error: args.error,
    });
  },
});

/**
 * Delete a stored archive and clear its row.
 *
 * Internal-only, so it takes the export id directly rather than relying on an
 * auth session. Safety-first against a double delete: a blob already gone (or
 * reclaimed by an eviction) resolves without throwing, since a dangling row is
 * worth less than a failed reclaim blocking the scheduler.
 */
export const reclaimFreeStorage = internalMutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    await deleteStoredArchive(ctx, args.exportId);
  },
});

/**
 * Run one hour after every build, and decide the archive's fate there.
 *
 * Reading the plan at timer time rather than build time means an upgrade or a
 * downgrade inside the hour lands on the right side of the storage policy
 * either way. On Pro the archive stays (up to the cap, evicting the oldest
 * when a new one would overflow it); on Free and Lifetime it is deleted.
 */
export const reclaimAfterWindow = internalMutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.exportId);
    if (!doc) return;

    if (typeof doc.userId !== "string") return;
    const accountId = ctx.db.normalizeId("users", doc.userId);
    if (accountId === null) return;
    const account = await ctx.db.get(accountId);
    if (!account) return;

    // Only the Pro subscription keeps archives. Lifetime is paid-once access
    // with the same delete-an-hour rule as Free, which is exactly what makes
    // Pro the storage plan rather than just the unlimited-exports plan.
    if (account.plan === "pro") {
      await enforceStoredCap(ctx, String(accountId));
      return;
    }

    await deleteStoredArchive(ctx, args.exportId);
  },
});

/**
 * Keep an account honest against `PRO_MAX_STORED_ARCHIVES`.
 *
 * Superset of the caller's own archive: the newest ones win, the oldest are
 * deleted — which is also what evicts when a fresh export overflows the cap.
 */
async function enforceStoredCap(ctx: MutationCtx, userId: string): Promise<void> {
  const stored = (
    await ctx.db
      .query("exports")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .collect()
  ).filter((doc) => doc.storageId !== null);

  for (const doc of stored.slice(PRO_MAX_STORED_ARCHIVES)) {
    await deleteStoredArchive(ctx, doc._id);
  }
}

/** Delete one export's blob if it still has one, and clear the row. */
async function deleteStoredArchive(
  ctx: MutationCtx,
  exportId: Id<"exports">,
): Promise<void> {
  const doc = await ctx.db.get(exportId);
  if (!doc || !doc.storageId) return;
  try {
    await ctx.storage.delete(doc.storageId);
  } catch {
    // Already gone — the clearing below is what matters.
  }
  await ctx.db.patch(exportId, { storageId: null });
}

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
    plan: v.union(v.literal("free"), v.literal("pro"), v.literal("lifetime")),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, { plan: args.plan });
    if (args.plan !== "free") return;
    await reclaimStoredArchives(ctx, String(args.userId));
  },
});

/**
 * Apply a Polar subscription event to an account.
 *
 * Only the webhook calls this, and only after the signature has been verified,
 * so the arguments are trusted. It is still defensive about the account id,
 * because a subscription can name an account that no longer exists.
 */
export const applyPolarSubscription = internalMutation({
  args: {
    userId: v.string(),
    subscriptionId: v.string(),
    status: v.string(),
    customerId: v.optional(v.string()),
    currentPeriodEnd: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const accountId = ctx.db.normalizeId("users", args.userId);
    if (accountId === null) {
      return { applied: false, reason: "no such account" };
    }
    const account = await ctx.db.get(accountId);
    if (!account) return { applied: false, reason: "no such account" };

    if (
      !shouldApplyEvent({
        subscriptionId: args.subscriptionId,
        status: args.status,
        storedSubscriptionId: account.polarSubscriptionId,
      })
    ) {
      return { applied: false, reason: "superseded by a newer subscription" };
    }
    const isPro = grantsPro(args.status);

    // The subscription tier never revokes a lifetime purchase: a paid-once
    // customer stays paid even if they later add (and cancel) a subscription.
    const currentPlan = await ctx.db.get(accountId).then(
      (row) => row?.plan,
    );
    if (currentPlan === "lifetime" && !isPro) {
      return { applied: false, reason: "lifetime tier is not affected by subscriptions" };
    }

    await ctx.db.patch(accountId, {
      plan: isPro ? "pro" : "free",
      polarSubscriptionId: args.subscriptionId,
      subscriptionStatus: args.status,
      ...(args.customerId ? { polarCustomerId: args.customerId } : {}),
      ...(args.currentPeriodEnd !== undefined
        ? { subscriptionCurrentPeriodEnd: args.currentPeriodEnd }
        : {}),
    });

    if (!isPro) await reclaimStoredArchives(ctx, args.userId);

    return {
      applied: true,
      reason: `${args.status} → ${isPro ? "pro" : "free"}`,
    };
  },
});

/**
 * Write the plan a fresh read of Polar returned for an account.
 *
 * Unlike `applyPolarSubscription`, nothing here is signed: this is the result of
 * asking Polar directly, which is what repairs a webhook that never arrived. It
 * therefore refuses to write when the account changed since the caller read it
 * — that means a webhook landed mid-read, and a webhook saw the payment when
 * this read did not.
 *
 * `subscriptionId` is absent when Polar has no subscription for the account at
 * all, which clears the linkage rather than inventing a status for it.
 */
export const reconcilePolarPlan = internalMutation({
  args: {
    userId: v.string(),
    subscriptionId: v.optional(v.string()),
    status: v.optional(v.string()),
    customerId: v.optional(v.string()),
    currentPeriodEnd: v.optional(v.number()),
    grantsPro: v.boolean(),
    // The subscription the caller saw stored before it asked Polar.
    expectedStoredSubscriptionId: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const accountId = ctx.db.normalizeId("users", args.userId);
    const account = accountId ? await ctx.db.get(accountId) : null;
    // A lifetime purchase is not something a subscription read can downgrade.
    if (account?.plan === "lifetime") {
      return {
        changed: false,
        plan: "lifetime" as const,
        status: account.subscriptionStatus ?? null,
        reason: "a lifetime purchase is not affected by subscriptions",
      };
    }
    const storedPlan = isPaidPlan(account?.plan)
      ? (account.plan as "pro" | "lifetime")
      : ("free" as const);
    if (!accountId || !account) {
      return {
        changed: false,
        plan: storedPlan,
        status: null as string | null,
        reason: "no such account",
      };
    }

    if ((account.polarSubscriptionId ?? null) !== args.expectedStoredSubscriptionId) {
      return {
        changed: false,
        plan: storedPlan,
        status: account.subscriptionStatus ?? null,
        reason: "the subscription changed while Polar was being read, so try again",
      };
    }

    const plan = args.grantsPro
      ? ("pro" as const)
      : ("free" as const);
    const changed =
      storedPlan !== plan ||
      (account.polarSubscriptionId ?? null) !== (args.subscriptionId ?? null) ||
      (account.subscriptionStatus ?? null) !== (args.status ?? null) ||
      (account.subscriptionCurrentPeriodEnd ?? null) !==
        (args.currentPeriodEnd ?? null);

    if (!changed) {
      return {
        changed: false,
        plan,
        status: args.status ?? null,
        reason: "it already matches Polar",
      };
    }

    await ctx.db.patch(accountId, {
      plan,
      polarSubscriptionId: args.subscriptionId,
      subscriptionStatus: args.status,
      ...(args.customerId ? { polarCustomerId: args.customerId } : {}),
      // A period end is only kept while there is a subscription for it to
      // describe. When Polar has none, the stale one goes with it — otherwise
      // the row says "paid until March" while the account is free.
      ...(args.subscriptionId === undefined
        ? { subscriptionCurrentPeriodEnd: undefined }
        : args.currentPeriodEnd !== undefined
          ? { subscriptionCurrentPeriodEnd: args.currentPeriodEnd }
          : {}),
    });

    if (plan === "free") await reclaimStoredArchives(ctx, args.userId);

    return { changed: true, plan, status: args.status ?? null, reason: plan };
  },
});

/**
 * Grant Lifetime from a verified `order.paid` for the one-time product.
 *
 * Idempotent: replayed deliveries find the order id already recorded and
 * answer "already granted" without writing. Deliberately preserves any
 * subscription linkage in case the account holds both — if one of the two
 * access paths later ends, `shouldApplyEvent` and the reconcile read know a
 * lifetime purchase outlives subscriptions.
 */
export const applyLifetimeOrder = internalMutation({
  args: {
    userId: v.string(),
    orderId: v.string(),
    customerId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const accountId = ctx.db.normalizeId("users", args.userId);
    if (accountId === null) {
      return { applied: false, reason: "no such account" };
    }
    const account = await ctx.db.get(accountId);
    if (!account) return { applied: false, reason: "no such account" };

    if (account.lifetimeOrderId) {
      return {
        applied: account.plan === "lifetime",
        reason:
          account.plan === "lifetime"
            ? "lifetime was already granted for this order"
            : "an order id was already recorded but the plan is not lifetime",
      };
    }

    await ctx.db.patch(accountId, {
      plan: "lifetime",
      lifetimeOrderId: args.orderId,
      lifetimePaidAt: Date.now(),
      ...(args.customerId ? { polarCustomerId: args.customerId } : {}),
    });
    return { applied: true, reason: "lifetime granted" };
  },
});

/**
 * Take Lifetime away — only ever from a refund or chargeback webhook.
 * Refuses unless the recorded order id matches, so one customer's refund
 * event cannot touch another account that bought its own access.
 */
export const revokeLifetime = internalMutation({
  args: {
    userId: v.string(),
    orderId: v.string(),
  },
  handler: async (ctx, args) => {
    const accountId = ctx.db.normalizeId("users", args.userId);
    if (accountId === null) return { applied: false, reason: "no such account" };
    const account = await ctx.db.get(accountId);
    if (!account) return { applied: false, reason: "no such account" };

    if (account.plan !== "lifetime" || account.lifetimeOrderId !== args.orderId) {
      return { applied: false, reason: "not this account's lifetime order" };
    }

    await ctx.db.patch(accountId, {
      plan: "free",
      lifetimeOrderId: undefined,
      lifetimePaidAt: undefined,
    });

    await reclaimStoredArchives(ctx, args.userId);
    return { applied: true, reason: "lifetime revoked after refund" };
  },
});

/**
 * The email, plan, and stored subscription for an account, for the billing
 * actions to read.
 *
 * Internal, and takes the user id as an argument rather than reading the
 * session, so the caller decides which account is being billed.
 */
export const billingAccount = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const accountId = ctx.db.normalizeId("users", args.userId);
    if (accountId === null) return null;
    const account = await ctx.db.get(accountId);
    if (!account) return null;
    return {
      email: account.email ?? null,
      plan: isPaidPlan(account.plan)
        ? (account.plan as "pro" | "lifetime")
        : ("free" as const),
      // True when Pro was bought once, so the UI shows "Lifetime" not
      // "renews on…".
      lifetime: account.plan === "lifetime",
      // Null when the account has never completed a checkout.
      subscriptionId: account.polarSubscriptionId ?? null,
      // Polar's status for that subscription, so a caller can tell one that
      // will bill again from one that is finished. Deleting an account cancels
      // the live ones and leaves the rest alone.
      subscriptionStatus: account.subscriptionStatus ?? null,
    };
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
 * deleted too, which is what frees the account's storage slot. The deploy
 * bundle, if one was generated for this export, goes with them — it is a
 * derivative of the archive, never a reason to keep its row.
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
    if (doc.deployStorageId) {
      try {
        await ctx.storage.delete(doc.deployStorageId);
      } catch {
        // Already gone — the row deletion below is what matters.
      }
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

/** The signed-in account's plan and this month's allowance. */
export const myPlan = query({
  args: {},
  handler: async (ctx) => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) {
      return {
        plan: "free" as const,
        stored: 0,
        storedLimit: PRO_MAX_STORED_ARCHIVES,
        storedEvictsOldest: false,
        monthly: {
          used: 0,
          limit: FREE_MONTHLY_EXPORTS,
          fullSiteUsed: 0,
          fullSiteLimit: FREE_FULL_SITE_PER_MONTH,
          resetsAt: startOfNextMonth(),
        },
        subscription: {
          status: null as string | null,
          currentPeriodEnd: null as number | null,
          hasSubscription: false,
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

    // Only the Pro subscription keeps archives; the two numbers below only
    // mean anything on that plan, and the UI reads them as "of 20 saved".
    const storedCount = rows.filter((doc) => doc.storageId !== null).length;

    return {
      plan: isPaidPlan(account?.plan)
        ? (account!.plan as "pro" | "lifetime")
        : ("free" as const),
      // True when paid access came from the one-time purchase, so the UI says
      // "Lifetime — paid once" instead of showing renewal copy.
      lifetime: account?.plan === "lifetime",
      // When the lifetime purchase was confirmed, for the "paid once on…" line.
      lifetimePaidAt: account?.lifetimePaidAt ?? null,
      // Archives this account is currently keeping server-side, and the cap
      // Pro allows — which is the whole product difference of the $9 plan.
      stored: storedCount,
      storedLimit: PRO_MAX_STORED_ARCHIVES,
      // Reaching the cap evicts the oldest: new exports are never refused.
      storedEvictsOldest: storedCount >= PRO_MAX_STORED_ARCHIVES,
      monthly: {
        used,
        limit: FREE_MONTHLY_EXPORTS,
        fullSiteUsed,
        fullSiteLimit: FREE_FULL_SITE_PER_MONTH,
        resetsAt: startOfNextMonth(),
      },
      // What Polar last told us about this account's subscription, so billing
      // can show "renews on…" or "cancelled" instead of guessing from `plan`.
      subscription: {
        status: account?.subscriptionStatus ?? null,
        currentPeriodEnd: account?.subscriptionCurrentPeriodEnd ?? null,
        hasSubscription: Boolean(account?.polarSubscriptionId),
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

/**
 * The fields the deploy-bundle action needs from an export row, ownership
 * checked.
 *
 * An action cannot use `ctx.db` directly, so this internal query is its read
 * path — exactly like `billingAccount` is the read path for the plan. It
 * returns only what the bundle needs and nothing else, and refuses when the
 * caller is not the row's owner so the action cannot even learn another
 * account's export status.
 */
export const exportForDeploy = internalQuery({
  args: { exportId: v.id("exports"), userId: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.exportId);
    if (!doc || String(doc.userId) !== args.userId) return null;
    return {
      status: doc.status,
      storageId: doc.storageId ?? null,
      deployStorageId: doc.deployStorageId ?? null,
    };
  },
});

/**
 * Record a freshly built deploy bundle on an export row.
 *
 * Called only by the buildDeployBundle action, after it has stored the blob;
 * nothing here can mis-attribute because ownership was checked before the
 * bundle was built. Drops the new blob entirely when the row went away while
 * the bundle was being generated, so no orphan survives a mid-build deletion.
 */
export const setDeployBundle = internalMutation({
  args: {
    exportId: v.id("exports"),
    deployStorageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    if (!(await ctx.db.get(args.exportId))) {
      await ctx.storage.delete(args.deployStorageId);
      return;
    }
    await ctx.db.patch(args.exportId, {
      deployStorageId: args.deployStorageId,
      deployGeneratedAt: Date.now(),
    });
  },
});

/**
 * Delete one export's deploy bundle and clear its row.
 *
 * Bundle-only: the archive's `storageId` is untouched, because deleting the
 * derived artifact must never shorten the life of the artifact it came from.
 * Safe on a double delete the same way `deleteStoredArchive` is.
 */
export const reclaimDeployBundle = internalMutation({
  args: {
    exportId: v.id("exports"),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.exportId);
    if (!doc?.deployStorageId) return;
    try {
      await ctx.storage.delete(doc.deployStorageId);
    } catch {
      // Already gone — clearing the row below is what matters.
    }
    await ctx.db.patch(args.exportId, {
      deployStorageId: undefined,
      deployGeneratedAt: undefined,
    });
  },
});

/**
 * A short-lived download URL for an export's deploy-ready bundle.
 *
 * The bundle is ephemeral and only ever exists between its generation and the
 * reclaim timer, so this returns null when there is none rather than erroring
 * — the button on the page recovers by building a fresh one.
 */
export const getDeployUrl = query({
  args: { exportId: v.id("exports") },
  handler: async (ctx, args) => {
    const userId = await authIdString(ctx);
    if (userId === null) return null;

    const doc = await ctx.db.get(args.exportId);
    if (!doc || doc.userId !== userId || !doc.deployStorageId) return null;

    return await ctx.storage.getUrl(doc.deployStorageId);
  },
});
