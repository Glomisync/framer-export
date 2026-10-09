/**
 * How often one account — or one site — may do the expensive things.
 *
 * Signing up takes seconds and costs nothing, so a limit per account is not a
 * limit per person: anyone can make another account. What these rules bound is
 * what a single account can cost the deployment (an export fetches up to 25
 * pages and 250 assets) and, in the rule for a site, how much one site can be
 * exported for free however many accounts ask for it. That second rule is the
 * one that makes a new account stop being worth the trouble.
 *
 * Pure, so the waiting time and the arithmetic can be checked directly.
 */

export interface RateRule {
  /** How many actions are allowed inside the window. */
  limit: number;
  /** How long the window is, in milliseconds. */
  windowMs: number;
}

/** The rules applied together to one key. */
export type RateRules = readonly RateRule[];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Starting exports, free. The month already caps a free account at five, so
 * this is about bursts: five builds kicked off at once is five sites being
 * fetched and zipped, and one account should not be able to do that.
 */
export const EXPORT_STARTS_FREE: RateRules = [{ limit: 3, windowMs: 10 * MINUTE }];

/** Starting exports, Pro. Pro is sold as unlimited, so this only catches abuse. */
export const EXPORT_STARTS_PRO: RateRules = [{ limit: 20, windowMs: HOUR }];

/**
 * Starting exports of the same site, counted across every account.
 *
 * A free account may export a site five times a month, and accounts are free to
 * make; this is what stops that from adding up to unlimited exports of one
 * site. It is deliberately loose enough that a real user cannot reach it — five
 * a month can never hit six in a day.
 */
export const EXPORT_STARTS_PER_SITE: RateRules = [
  { limit: 6, windowMs: 24 * HOUR },
];

/**
 * Asking us to go and read a site. Each check loads the site's home page, and
 * verifying it walks up to thirty pages, so this is the most expensive thing a
 * signed-in account can ask for.
 */
export const SITE_CHECKS: RateRules = [{ limit: 10, windowMs: HOUR }];

/**
 * How many builds one account may have running at once. Each build fetches a
 * whole site, so this is the most expensive thing an account can ask for and
 * the one worth queueing. Pro buys volume, not the right to run an unbounded
 * number of scrapes.
 */
export const MAX_CONCURRENT_BUILDS_FREE = 1;
export const MAX_CONCURRENT_BUILDS_PRO = 3;

/** A window, described for the person reading the refusal ("10 minutes"). */
export function describeWindow(windowMs: number): string {
  const minutes = Math.round(windowMs / MINUTE);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** How long a wait is, rounded up to something a person can act on. */
export function describeWait(ms: number): string {
  return describeWindow(Math.max(MINUTE, Math.ceil(ms / MINUTE) * MINUTE));
}

export interface RateDecision {
  allowed: boolean;
  /** How long until the next action is allowed. Zero when allowed now. */
  retryAfterMs: number;
  /** The rule that refused, when one did. */
  rule: RateRule | null;
}

/**
 * Whether one more action is allowed, given when the recent ones happened.
 *
 * The wait is not the whole window: it is when enough of the recorded actions
 * have aged out that a slot is free again, which is what makes "try again in
 * about four minutes" true rather than a guess.
 */
export function decideRateLimit(
  events: readonly number[],
  rules: RateRules,
  now: number,
): RateDecision {
  let retryAfterMs = 0;
  let refusing: RateRule | null = null;

  for (const rule of rules) {
    const inside = events
      .filter((at) => at > now - rule.windowMs)
      .sort((a, b) => a - b);
    if (inside.length < rule.limit) continue;

    // One slot frees when the (length - limit + 1)-th oldest action ages out,
    // which is the entry at `length - limit` counting from zero.
    const freeing = inside[inside.length - rule.limit];
    const wait = freeing + rule.windowMs - now;
    if (wait > retryAfterMs) {
      retryAfterMs = wait;
      refusing = rule;
    }
  }

  return {
    allowed: refusing === null,
    retryAfterMs: refusing === null ? 0 : retryAfterMs,
    rule: refusing,
  };
}

/** What one rule has used and has left, for showing where someone stands. */
export interface WindowUsage {
  limit: number;
  windowMs: number;
  used: number;
  remaining: number;
  /** When the oldest action in the window ages out, or null when none is pending. */
  resetsAt: number | null;
}

/**
 * What one rule has used and has left, so a person can be told *before* they
 * ask for something that would be refused.
 *
 * `resetsAt` is the moment the used count next drops — the oldest in-window
 * action plus the window. When the rule is at its limit that is also the moment
 * a slot frees, which is what makes "try again in 42 minutes" true rather than
 * a guess. Null when nothing has been used, because there is nothing to reset.
 */
export function summarizeWindow(
  events: readonly number[],
  rule: RateRule,
  now: number,
): WindowUsage {
  const inside = events.filter((at) => at > now - rule.windowMs);
  return {
    limit: rule.limit,
    windowMs: rule.windowMs,
    used: inside.length,
    remaining: Math.max(rule.limit - inside.length, 0),
    resetsAt: inside.length === 0 ? null : Math.min(...inside) + rule.windowMs,
  };
}
