/**
 * The rules that decide whether a Polar subscription event changes an account's
 * plan.
 *
 * Deliberately pure and free of Convex or Polar dependencies: these decide who
 * gets paid access, and a mistake here either hands out Pro for free or takes it
 * away from someone who is paying. Both are worth being able to test directly.
 */

/**
 * The statuses that entitle an account to Pro.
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
