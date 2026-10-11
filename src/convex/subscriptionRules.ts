/**
 * The rules that decide whether a Polar subscription event changes an account's
 * plan.
 *
 * Deliberately pure and free of Convex or Polar dependencies: these decide who
 * gets paid access, and a mistake here either hands out Pro for free or takes it
 * away from someone who is paying. Both are worth being able to test directly.
 *
 * The same module answers a second question: given a fresh read of what Polar
 * actually holds for an account, what should the plan be? Webhooks are the
 * normal path, but a delivery can be missed, and asking Polar directly is what
 * repairs that.
 */

/**
 * The paid tiers.
 *
 * "pro" is the Polar subscription; "lifetime" is the one-time $99 purchase,
 * which never expires and has no subscription behind it. Everything that
 * checks whether an account has paid access goes through `isPaidPlan`, so a
 * new tier can never be forgotten at one of the call sites.
 */
export type PaidPlan = "pro" | "lifetime";

/** True when the stored plan grants paid access, whatever tier bought it. */
export function isPaidPlan(
  plan: string | undefined | null,
): plan is PaidPlan {
  return plan === "pro" || plan === "lifetime";
}

/**
 * The statuses that entitle an account to Pro (the subscription tier).
 *
 * `past_due` still counts. Polar keeps retrying a failed renewal and only
 * revokes the subscription once it gives up, so cutting a paying customer off
 * the moment their card hiccups would punish them for something Polar is
 * already fixing. `canceled` does not count: by the time a subscription carries
 * that status it has been revoked for real.
 */
export const PRO_STATUSES = ["active", "trialing", "past_due"] as const;

/** True when this status should grant Pro. */
export function grantsPro(status: string): boolean {
  return (PRO_STATUSES as readonly string[]).includes(status);
}

/** One subscription event, plus what the account currently has stored. */
export interface SubscriptionEvent {
  /** The subscription this event describes. */
  subscriptionId: string;
  /** Polar's status for it. */
  status: string;
  /** The subscription the account is already linked to, if any. */
  storedSubscriptionId?: string;
}

/**
 * Whether this event should be applied to the account.
 *
 * Events that grant Pro always apply: a new subscription is the newest word on
 * the subject. Events that would revoke Pro are ignored when they describe a
 * subscription other than the one currently on the account, because cancel and
 * re-subscribe produces a second subscription id and the first one's closing
 * events can still arrive after the replacement is active. Applying those would
 * revoke access from someone who had just paid.
 *
 * When the account has no subscription stored, a revoking event is still
 * applied — the account should not be sitting on Pro with no live subscription
 * behind it.
 */
export function shouldApplyEvent(event: SubscriptionEvent): boolean {
  if (grantsPro(event.status)) return true;
  if (!event.storedSubscriptionId) return true;
  return event.storedSubscriptionId === event.subscriptionId;
}

// ---- Reconciling against Polar -------------------------------------------

/** One subscription as Polar reports it, reduced to what a decision needs. */
export interface PolarSubscription {
  subscriptionId: string;
  /** Polar's status: active | trialing | past_due | canceled | paused | … */
  status: string;
  /** When it started, used to pick the newest. Zero when Polar did not say. */
  startedAt: number;
  /** The customer Polar keeps for it, so the portal can still be opened. */
  customerId?: string;
  /** When the current paid period ends. */
  currentPeriodEnd?: number;
}

/** What a fresh read of Polar's records says about one account. */
export interface ReconciliationInput {
  /** Every subscription Polar reports for this account, in any order. */
  subscriptions: PolarSubscription[];
  /** The subscription the account is currently linked to, if any. */
  storedSubscriptionId?: string;
  /**
   * True only when the whole list was read and every row in it was recognisably
   * this account's. False means rows may be missing, which is not enough to
   * take Pro away from anyone.
   */
  complete: boolean;
}

/**
 * What to do with the account after a fresh read.
 *
 * - `keep`: the read did not tell us enough to change anything.
 * - `apply`: write this subscription onto the account (granting or revoking).
 * - `clear`: Polar has no subscription for this account at all, so the link to
 *   it is dropped along with Pro.
 */
export type Reconciliation =
  | { action: "keep"; reason: string }
  | {
      action: "apply";
      subscription: PolarSubscription;
      grantsPro: boolean;
      reason: string;
    }
  | { action: "clear"; reason: string };

/** The newest first, so the current subscription is the one we meet first. */
function newestFirst(rows: PolarSubscription[]): PolarSubscription[] {
  return [...rows].sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * Decide the account's plan from Polar's own records.
 *
 * The asymmetry is the point. A read that grants Pro is applied even when it is
 * incomplete, because the worst case is that an account waits a moment longer
 * and the webhook will correct it. A read that would take Pro away needs the
 * whole list: an account that pays must never lose access because a second page
 * failed to download or because a row could not be matched to it.
 */
export function reconcilePlan(input: ReconciliationInput): Reconciliation {
  const ordered = newestFirst(input.subscriptions);
  const stored = input.storedSubscriptionId
    ? ordered.find((row) => row.subscriptionId === input.storedSubscriptionId)
    : undefined;

  const granting = ordered.filter((row) => grantsPro(row.status));
  if (granting.length > 0) {
    // Keep the subscription already on the account when it is one of them, so
    // repeated reads cannot shuffle the account onto a different one.
    const chosen = stored && grantsPro(stored.status) ? stored : granting[0];
    return {
      action: "apply",
      subscription: chosen,
      grantsPro: true,
      reason: `Polar reports ${chosen.status}`,
    };
  }

  if (!input.complete) {
    return {
      action: "keep",
      reason: "only part of the subscription list could be read",
    };
  }
  if (!input.storedSubscriptionId) {
    return { action: "keep", reason: "this account has no subscription to check" };
  }
  if (stored) {
    // The subscription we already knew about, reported as no longer paying.
    return {
      action: "apply",
      subscription: stored,
      grantsPro: false,
      reason: `Polar reports ${stored.status}`,
    };
  }
  return { action: "clear", reason: "Polar has no subscription for this account" };
}
