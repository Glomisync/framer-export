import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import {
  internalMutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import {
  EXPORT_STARTS_FREE,
  EXPORT_STARTS_PER_SITE,
  EXPORT_STARTS_PRO,
  SITE_CHECKS,
  decideRateLimit,
  describeWait,
  describeWindow,
  type RateRule,
  type RateRules,
} from "./rateRules";
import { isPaidPlan } from "./subscriptionRules";

/**
 * Rate limits, enforced from one place.
 *
 * A row is written for each action that is allowed through, and rows that can
 * no longer affect a decision are deleted on the next call for that key — so a
 * key holds roughly one window's worth of history and nothing else. Keys whose
 * owner never comes back keep at most a handful of rows; that is the whole
 * footprint of this table.
 *
 * Keys are account ids, or a site's origin. Convex hands a function no way to
 * see the caller's IP address, so an account is the only subject available —
 * which is exactly why `EXPORT_STARTS_PER_SITE` exists, to bound a site rather
 * than the account asking for it.
 */

/** One limit to apply to one key. */
interface RateRequest {
  key: string;
  rules: RateRules;
  /** What to say when this one refuses, using the rule and the wait. */
  refusal: (rule: RateRule, retryAfterMs: number) => string;
}

/**
 * Apply every request, and record all of them only if all of them allow it.
 *
 * Deciding before writing is what keeps a refusal from spending someone's
 * allowance: someone who trips the per-site rule has not used up one of their
 * three bursts, because nothing was recorded.
 */
export async function enforceRateLimits(
  ctx: MutationCtx,
  requests: RateRequest[],
  now: number = Date.now(),
): Promise<void> {
  for (const request of requests) {
    const rows = await ctx.db
      .query("rateLimitEvents")
      .withIndex("by_key", (q) => q.eq("key", request.key))
      .collect();

    // Rows older than the longest window can never affect a decision again.
    const longest = Math.max(...request.rules.map((rule) => rule.windowMs));
    for (const row of rows) {
      if (row.at < now - longest) await ctx.db.delete(row._id);
    }

    const decision = decideRateLimit(
      rows.map((row) => row.at),
      request.rules,
      now,
    );
    if (!decision.allowed && decision.rule) {
      throw new Error(request.refusal(decision.rule, decision.retryAfterMs));
    }
  }

  for (const request of requests) {
    await ctx.db.insert("rateLimitEvents", { key: request.key, at: now });
  }
}

/** The limits that apply to starting one export, as requests to enforce. */
export function exportStartRequests(args: {
  userId: string;
  isPro: boolean;
  origin: string;
}): RateRequest[] {
  const requests: RateRequest[] = [
    {
      key: `export:${args.userId}`,
      rules: args.isPro ? EXPORT_STARTS_PRO : EXPORT_STARTS_FREE,
      refusal: (rule, wait) =>
        `You have started ${rule.limit} exports in the last ${describeWindow(
          rule.windowMs,
        )}. Try again in ${describeWait(wait)}.`,
    },
  ];

  // Only free accounts are capped per site: Pro is sold as unlimited, and a
  // paying customer re-exporting their own site all afternoon is normal.
  if (!args.isPro) {
    requests.push({
      key: `site:${args.origin}`,
      rules: EXPORT_STARTS_PER_SITE,
      refusal: (rule, wait) =>
        `${args.origin} has been exported ${rule.limit} times in the last ${describeWindow(
          rule.windowMs,
        )} from free accounts. Pro has no per-site limit. Try again in ${describeWait(
          wait,
        )}.`,
    });
  }

  return requests;
}

/**
 * Spend one site check, for the actions that go and read a site.
 *
 * Internal, and takes the account id from the caller's own session, so the
 * subject cannot be chosen by whoever is asking.
 */
export const consumeSiteCheck = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    await enforceRateLimits(ctx, [
      {
        key: `site-check:${args.userId}`,
        rules: SITE_CHECKS,
        refusal: (rule, wait) =>
          `You have asked us to check a site ${rule.limit} times in the last ${describeWindow(
            rule.windowMs,
          )}, and every check reads the site. Try again in ${describeWait(wait)}.`,
      },
    ]);
  },
});

/** How many site origins one allowance lookup may cover. */
const MAX_ORIGINS = 20;

/**
 * What this account has used of each limit, as the raw events behind it.
 *
 * The rules and the arithmetic live in `rateRules.ts` and run on the client,
 * which is what keeps a "resets in 42 minutes" countdown honest as the page
 * sits open: time passing changes no rows, so a summary computed here would
 * stay frozen until something wrote to the table. Nothing that decides an
 * action ever reads this query — every decision is still made server-side at
 * the moment of the request, from `enforceRateLimits`.
 */
export const myLimits = query({
  args: { origins: v.optional(v.array(v.string())) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;

    const account = await ctx.db.get(userId);
    // "pro" here means "has paid access", which is both paid tiers — the
    // subscription and the one-time Lifetime purchase.
    const isPro = isPaidPlan(account?.plan);

    const eventsFor = async (key: string): Promise<number[]> => {
      const rows = await ctx.db
        .query("rateLimitEvents")
        .withIndex("by_key", (q) => q.eq("key", key))
        .collect();
      return rows.map((row) => row.at);
    };

    const exportStarts = await eventsFor(`export:${userId}`);
    const siteChecks = await eventsFor(`site-check:${userId}`);

    // Per-site counters are keyed by origin across every account, and Pro is
    // never capped per site — so only free accounts read them. Each origin a
    // client asks for is one indexed point lookup.
    const sites: { origin: string; events: number[] }[] = [];
    if (!isPro) {
      const origins = (args.origins ?? []).filter(
        (origin) => origin.length > 0 && origin.length <= 300,
      );
      for (const origin of origins.slice(0, MAX_ORIGINS)) {
        sites.push({ origin, events: await eventsFor(`site:${origin}`) });
      }
    }

    return { exportStarts, siteChecks, sites };
  },
});
