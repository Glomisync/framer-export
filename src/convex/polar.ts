"use node";

import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import {
  isFreshTimestamp,
  signedContent,
  verifyWebhookSignature,
} from "./polarSignature";
import { reconcilePlan, type PolarSubscription } from "./subscriptionRules";

/**
 * Polar billing for the Pro plan.
 *
 * Everything that talks to Polar lives here, in a Node file, so the API token
 * never reaches the client and `process.env` is the Node implementation. The
 * plan itself is stored on the user row and only ever written by the webhook
 * (`applyPolarSubscription`) or by an operator running `setUserPlan` from the
 * Convex dashboard — never by anything the browser can call directly.
 *
 * Required environment variables:
 *   POLAR_ACCESS_TOKEN     organization access token (polar_oat_…)
 *   POLAR_PRO_PRODUCT_ID   the Pro product's id
 *   POLAR_WEBHOOK_SECRET   the endpoint's signing secret (whsec_…)
 *   POLAR_SERVER           "sandbox" to use Polar's sandbox, omit for production
 *   APP_URL                optional; the public site origin for checkout returns
 */

// ---- Helpers -------------------------------------------------------------

/** Which Polar environment to talk to. Sandbox lets you test end to end. */
function apiBase(): string {
  return process.env.POLAR_SERVER === "sandbox"
    ? "https://sandbox-api.polar.sh/v1"
    : "https://api.polar.sh/v1";
}

/** Read an env var, naming the variable when it is missing. */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set on this Convex deployment, so billing is not configured yet.`,
    );
  }
  return value;
}

/** True when a checkout can actually be started. */
function checkoutConfigured(): boolean {
  return Boolean(
    process.env.POLAR_ACCESS_TOKEN && process.env.POLAR_PRO_PRODUCT_ID,
  );
}

/**
 * Where Polar should send the buyer once checkout finishes.
 *
 * `APP_URL` wins when it is set, since that is the address a deployed site is
 * reached at. In a preview environment nothing server-side knows the origin, so
 * the caller's own origin is used instead. The value only decides where the
 * buyer is redirected after paying — it cannot change which account is granted
 * Pro, which is fixed by the authenticated user id and the webhook signature.
 */
function billingOrigin(supplied: string): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(supplied);
  } catch {
    throw new Error("Could not determine this site's address for the checkout.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Only http and https addresses are supported — '${parsed.protocol}' is not.`);
  }
  return parsed.origin;
}

/** Turn a failed Polar response into something worth showing a user. */
async function describeFailure(response: Response): Promise<string> {
  let detail = "";
  try {
    detail = (await response.text()).slice(0, 300);
  } catch {
    detail = "";
  }
  if (response.status === 401 || response.status === 403) {
    return "Polar rejected the access token. Check POLAR_ACCESS_TOKEN on this deployment.";
  }
  if (response.status === 404) {
    // Two shapes of 404 arrive here: a checkout naming a product this token
    // cannot see, and a subscription id that no longer exists (which is how a
    // cancelled-then-deleted subscription comes back at account deletion).
    return "Polar could not find that record. Check POLAR_PRO_PRODUCT_ID for a checkout, or that the subscription still exists, and that the token belongs to the same organization.";
  }
  const suffix = detail ? ` — ${detail}` : "";
  return `Polar returned ${response.status}${suffix}`;
}

/**
 * The account a subscription belongs to, from whichever field carries it.
 *
 * Shared by the webhook and by the reconcile read, so both paths agree on who a
 * subscription names. Checkout sets both `external_customer_id` and metadata,
 * and either is enough to identify the account.
 */
function resolveUserId(subscription: Record<string, any>): string | null {
  const candidates = [
    subscription.metadata?.userId,
    subscription.metadata?.user_id,
    subscription.metadata?.external_id,
    subscription.customer?.external_id,
    subscription.customer_external_id,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

/** The customer id Polar keeps for a subscription, from either of its shapes. */
function customerIdOf(subscription: Record<string, any>): string | undefined {
  if (typeof subscription.customer_id === "string") {
    return subscription.customer_id;
  }
  if (typeof subscription.customer?.id === "string") {
    return subscription.customer.id;
  }
  return undefined;
}

// ---- Actions the dashboard calls -----------------------------------------

/**
 * Start a Lifetime checkout — the one-time $99 purchase.
 *
 * Same Polar plumbing as the Pro subscription, but the product it names must
 * be a one-time product in Polar's catalog (no billing cycle), and the result
 * is granted by the `order.paid` webhook rather than subscription events.
 * Metadata carries the account id in, exactly like the subscription flow.
 */
export const createLifetimeCheckout = action({
  args: { origin: v.string() },
  handler: async (ctx, args): Promise<{ url: string }> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in to purchase.");

    const token = requireEnv("POLAR_ACCESS_TOKEN");
    const productId = requireEnv("POLAR_LIFETIME_PRODUCT_ID");
    const userId = String(authId);

    const account = await ctx.runQuery(internal.exports.billingAccount, {
      userId,
    });
    if (!account) throw new Error("Your account could not be found.");
    if (account.plan !== "free") {
      throw new Error(
        account.plan === "lifetime"
          ? "You already own Lifetime — nothing to buy."
          : "This account is already on Pro.",
      );
    }

    const base = billingOrigin(args.origin);
    const body: Record<string, unknown> = {
      products: [productId],
      success_url: `${base}/billing?lifetime=success`,
      return_url: `${base}/billing?lifetime=cancelled`,
      external_customer_id: userId,
      metadata: { userId },
    };
    if (account.email) body.customer_email = account.email;

    const response = await fetch(`${apiBase()}/checkouts/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) throw new Error(await describeFailure(response));

    const session = (await response.json()) as { url?: unknown };
    if (typeof session.url !== "string" || !session.url) {
      throw new Error("Polar did not return a checkout URL.");
    }
    return { url: session.url };
  },
});

/** Whether checkout and webhooks are wired up, for the setup hint on /billing. */
export const polarStatus = action({
  args: {},
  handler: async () => ({
    checkoutReady: checkoutConfigured(),
    // The one-time purchase is wired when its own product id is set.
    lifetimeCheckoutReady: Boolean(
      process.env.POLAR_ACCESS_TOKEN && process.env.POLAR_LIFETIME_PRODUCT_ID,
    ),
    // Reconciling only needs the access token, not the product, so an account
    // can still ask Polar what it holds while checkout is unconfigured.
    syncReady: Boolean(process.env.POLAR_ACCESS_TOKEN),
    webhookReady: Boolean(process.env.POLAR_WEBHOOK_SECRET),
    server: process.env.POLAR_SERVER === "sandbox" ? "sandbox" : "production",
    // The address to paste into Polar under Settings → Webhooks. Served from
    // the deployment's `.convex.site` domain, not the app's own domain.
    webhookUrl: `${(process.env.CONVEX_SITE_URL ?? "").replace(/\/+$/, "")}/polar/webhook`,
  }),
});

/** Start a Pro checkout for the signed-in account and return Polar's URL. */
export const createProCheckout = action({
  args: { origin: v.string() },
  handler: async (ctx, args): Promise<{ url: string }> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in to upgrade.");

    const token = requireEnv("POLAR_ACCESS_TOKEN");
    const productId = requireEnv("POLAR_PRO_PRODUCT_ID");
    const userId = String(authId);

    const account = await ctx.runQuery(internal.exports.billingAccount, {
      userId,
    });
    if (!account) throw new Error("Your account could not be found.");
    if (account.plan === "pro") {
      throw new Error("You are already on Pro. Use “Manage subscription” instead.");
    }

    const base = billingOrigin(args.origin);
    const body: Record<string, unknown> = {
      products: [productId],
      success_url: `${base}/billing?checkout=success`,
      return_url: `${base}/billing?checkout=cancelled`,
      // Two independent ways for the webhook to find this account: the customer
      // link Polar keeps, and metadata (which is copied onto the subscription).
      external_customer_id: userId,
      metadata: { userId },
    };
    if (account.email) body.customer_email = account.email;

    const response = await fetch(`${apiBase()}/checkouts/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) throw new Error(await describeFailure(response));

    const session = (await response.json()) as { url?: unknown };
    if (typeof session.url !== "string" || !session.url) {
      throw new Error("Polar did not return a checkout URL.");
    }
    return { url: session.url };
  },
});

/** Open Polar's customer portal, where a subscriber can cancel or change card. */
export const createBillingPortal = action({
  args: {},
  handler: async (ctx): Promise<{ url: string }> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in.");

    const token = requireEnv("POLAR_ACCESS_TOKEN");

    const response = await fetch(`${apiBase()}/customer-sessions/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ external_customer_id: String(authId) }),
    });

    if (!response.ok) throw new Error(await describeFailure(response));

    const session = (await response.json()) as {
      customer_portal_url?: unknown;
    };
    if (typeof session.customer_portal_url !== "string") {
      throw new Error("Polar did not return a portal URL.");
    }
    return { url: session.customer_portal_url };
  },
});

/**
 * Stop a subscription from renewing, at the end of the period already paid for.
 *
 * Called only while an account is being deleted (`./account.ts`), which is why
 * it is internal: there is no screen that cancels a subscription directly, and
 * subscribers use Polar's portal for that.
 *
 * Cancelling rather than revoking is deliberate. "Cancel at period end" keeps
 * what the customer paid for and stops the next charge, and it is reversible on
 * Polar's side; revoking would end access immediately with no refund. Either
 * way the account itself is about to disappear, so nothing is being taken away
 * from a living account.
 *
 * Throws when Polar refuses, which is what keeps a deletion from going ahead
 * while a card is still on the hook for a renewal.
 */
export const cancelSubscriptionAtPeriodEnd = internalAction({
  args: { subscriptionId: v.string() },
  handler: async (_ctx, args): Promise<{ endsAt: number | null }> => {
    const token = requireEnv("POLAR_ACCESS_TOKEN");

    const response = await fetch(
      `${apiBase()}/subscriptions/${encodeURIComponent(args.subscriptionId)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ cancel_at_period_end: true }),
      },
    );

    if (!response.ok) throw new Error(await describeFailure(response));

    const subscription = (await response.json()) as {
      ends_at?: unknown;
      current_period_end?: unknown;
    };
    // Polar reports when the subscription actually ends; either field answers
    // "how long does the paid time still run", which is all the caller needs.
    const reported =
      typeof subscription.ends_at === "string"
        ? subscription.ends_at
        : typeof subscription.current_period_end === "string"
          ? subscription.current_period_end
          : "";
    const endsAt = Date.parse(reported);
    return { endsAt: Number.isFinite(endsAt) ? endsAt : null };
  },
});

// ---- Reconciling with Polar ----------------------------------------------

/** A Polar list page holds at most this many rows. */
const SUBSCRIPTION_PAGE_LIMIT = 100;
/** Stop after this many pages rather than walking an unbounded list. */
const MAX_SUBSCRIPTION_PAGES = 5;

/**
 * Every subscription Polar holds for one account.
 *
 * `complete` is false when the picture is not the whole one — a page failed to
 * load, the page limit was reached, or a row came back that was not
 * recognisably this account's, which would mean the request's filter was not
 * applied. The plan rules will not revoke Pro on an incomplete answer, so an
 * uncertain read can only ever repair an upgrade.
 */
async function readSubscriptions(
  token: string,
  userId: string,
): Promise<{ subscriptions: PolarSubscription[]; complete: boolean }> {
  const subscriptions: PolarSubscription[] = [];
  let complete = true;
  let page = 1;
  let morePages = true;

  while (morePages) {
    if (page > MAX_SUBSCRIPTION_PAGES) {
      complete = false;
      break;
    }

    const url = new URL(`${apiBase()}/subscriptions/`);
    url.searchParams.set("external_customer_id", userId);
    url.searchParams.set("limit", String(SUBSCRIPTION_PAGE_LIMIT));
    url.searchParams.set("page", String(page));

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      // Nothing is known if the first page failed. A later page failing leaves
      // a partial list, which is still useful but cannot take Pro away.
      if (page === 1) throw new Error(await describeFailure(response));
      complete = false;
      break;
    }

    const body = (await response.json()) as {
      items?: unknown;
      pagination?: { max_page?: unknown };
    };
    const items = Array.isArray(body.items) ? body.items : [];

    for (const raw of items) {
      const item = (raw ?? {}) as Record<string, any>;

      // Never trust the filter on its own: only rows that name this account are
      // used, and a row that names nobody makes the whole list untrustworthy.
      if (resolveUserId(item) !== userId) {
        complete = false;
        continue;
      }

      const subscriptionId = typeof item.id === "string" ? item.id : "";
      if (!subscriptionId) continue;

      const periodEnd =
        typeof item.current_period_end === "string"
          ? Date.parse(item.current_period_end)
          : NaN;
      const startedAt = Date.parse(item.started_at ?? item.created_at ?? "");

      subscriptions.push({
        subscriptionId,
        status: typeof item.status === "string" ? item.status : "unknown",
        startedAt: Number.isFinite(startedAt) ? startedAt : 0,
        customerId: customerIdOf(item),
        currentPeriodEnd: Number.isFinite(periodEnd) ? periodEnd : undefined,
      });
    }

    const maxPage =
      typeof body.pagination?.max_page === "number" ? body.pagination.max_page : 1;
    morePages = items.length > 0 && page < maxPage;
    page += 1;
  }

  return { subscriptions, complete };
}

/**
 * Check this account against Polar directly and repair the plan if needed.
 *
 * Webhooks are the normal path, but a delivery can be missed — the secret added
 * after the first sale, the endpoint down for a few minutes, a retry window that
 * ran out. This is the way back: it asks Polar what it actually holds for the
 * signed-in account and writes the answer.
 *
 * It reads only. The write still goes through an internal mutation, it can only
 * ever touch the caller's own account, and an answer that is less than the whole
 * picture can only grant Pro — never take it away.
 */
export const reconcileProPlan = action({
  args: {},
  handler: async (
    ctx,
  ): Promise<{ plan: "free" | "pro" | "lifetime"; changed: boolean; summary: string }> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) {
      throw new Error("You must be signed in to check your subscription.");
    }
    const token = requireEnv("POLAR_ACCESS_TOKEN");
    const userId = String(authId);

    const account = await ctx.runQuery(internal.exports.billingAccount, {
      userId,
    });
    if (!account) throw new Error("Your account could not be found.");

    const { subscriptions, complete } = await readSubscriptions(token, userId);
    const decision = reconcilePlan({
      subscriptions,
      storedSubscriptionId: account.subscriptionId ?? undefined,
      complete,
    });

    if (decision.action === "keep") {
      return {
        plan: account.plan,
        changed: false,
        summary: `Nothing changed — ${decision.reason}.`,
      };
    }

    const subscription =
      decision.action === "apply" ? decision.subscription : undefined;
    const result = await ctx.runMutation(internal.exports.reconcilePolarPlan, {
      userId,
      subscriptionId: subscription?.subscriptionId,
      status: subscription?.status,
      customerId: subscription?.customerId,
      currentPeriodEnd: subscription?.currentPeriodEnd,
      grantsPro: decision.action === "apply" && decision.grantsPro,
      expectedStoredSubscriptionId: account.subscriptionId,
    });

    console.log(
      `Polar reconcile for ${userId} -> ${decision.action} (${result.reason})`,
    );

    if (!result.changed) {
      return {
        plan: result.plan,
        changed: false,
        summary: `Nothing changed — ${result.reason}.`,
      };
    }

    const status = subscription?.status ?? "";
    return {
      plan: result.plan,
      changed: true,
      summary:
        result.plan === "pro"
          ? `Polar confirms the subscription is ${status} — you're on Pro.`
          : decision.action === "clear"
            ? "Polar has no subscription for this account, so it's on Free."
            : `Polar reports the subscription as ${status}, so the account is on Free.`,
    };
  },
});

// ---- Webhook -------------------------------------------------------------

type WebhookResult = {
  /** What the HTTP route should answer with. */
  status: 202 | 403 | 500;
  /** True when this delivery changed something. */
  handled: boolean;
  /** Why — recorded so a misconfigured endpoint is diagnosable from logs. */
  reason: string;
};

/**
 * Verify and apply one Polar webhook delivery.
 *
 * The HTTP route holds no logic: it hands the raw body and headers here, then
 * answers with the status this returns. A 5xx tells Polar to retry, which is
 * what we want when the secret is missing or the database write failed; a 403
 * tells it the signature was wrong.
 */
export const handlePolarWebhook = internalAction({
  args: {
    webhookId: v.string(),
    webhookTimestamp: v.string(),
    webhookSignature: v.string(),
    body: v.string(),
  },
  handler: async (ctx, args): Promise<WebhookResult> => {
    const secret = process.env.POLAR_WEBHOOK_SECRET;
    if (!secret) {
      return {
        status: 500,
        handled: false,
        reason: "POLAR_WEBHOOK_SECRET is not set on this deployment",
      };
    }

    if (!args.webhookId || !args.webhookTimestamp || !args.webhookSignature) {
      return { status: 403, handled: false, reason: "missing signature headers" };
    }
    if (!isFreshTimestamp(args.webhookTimestamp)) {
      return { status: 403, handled: false, reason: "stale timestamp" };
    }

    const content = signedContent(
      args.webhookId,
      args.webhookTimestamp,
      args.body,
    );
    if (!verifyWebhookSignature(secret, content, args.webhookSignature)) {
      return { status: 403, handled: false, reason: "signature" };
    }

    let event: { type?: unknown; data?: unknown };
    try {
      event = JSON.parse(args.body) as { type?: unknown; data?: unknown };
    } catch {
      return { status: 500, handled: false, reason: "unreadable JSON body" };
    }

    const type = typeof event.type === "string" ? event.type : "";

    // The one-time purchase. `order.paid` names the checkout metadata, the
    // paying customer, and the product — enough to grant Lifetime safely.
    if (type === "order.paid") {
      const order = (event.data ?? {}) as Record<string, any>;
      const orderId = typeof order.id === "string" ? order.id : "";
      if (!orderId) {
        return { status: 202, handled: false, reason: "order.paid carried no order id" };
      }

      // The product must be the Lifetime product: a different product's
      // order.paid must never upgrade anyone.
      const lifetimeProductId = process.env.POLAR_LIFETIME_PRODUCT_ID;
      const orderProductId =
        typeof order.product_id === "string"
          ? order.product_id
          : typeof order.product?.id === "string"
            ? order.product.id
            : "";
      if (
        !lifetimeProductId ||
        !orderProductId ||
        orderProductId !== lifetimeProductId
      ) {
        return {
          status: 202,
          handled: false,
          reason: `order.paid is not the lifetime product (${orderProductId || "unknown"})`,
        };
      }

      const orderUserId = resolveUserId(order);
      if (!orderUserId) {
        return {
          status: 202,
          handled: false,
          reason: "order carried no account id",
        };
      }

      const customerId = customerIdOf(order);
      const result = await ctx.runMutation(internal.exports.applyLifetimeOrder, {
        userId: orderUserId,
        orderId,
        customerId,
      });
      return {
        status: 202,
        handled: result.applied,
        reason: `order.paid: ${result.reason}`,
      };
    }

    // Refunds and chargebacks of the one-time purchase revoke it — the one
    // way Lifetime goes away. Other event types arrive at 202/ignored.
    if (type === "order.refunded") {
      const order = (event.data ?? {}) as Record<string, any>;
      const orderId = typeof order.id === "string" ? order.id : "";
      const orderUserId = resolveUserId(order);
      if (!orderId || !orderUserId) {
        return { status: 202, handled: false, reason: `ignored ${type}` };
      }
      const result = await ctx.runMutation(internal.exports.revokeLifetime, {
        userId: orderUserId,
        orderId,
      });
      return {
        status: 202,
        handled: result.applied,
        reason: `order.refunded: ${result.reason}`,
      };
    }

    if (!type.startsWith("subscription.")) {
      return { status: 202, handled: false, reason: `ignored ${type || "event"}` };
    }

    const subscription = (event.data ?? {}) as Record<string, any>;
    const subscriptionId =
      typeof subscription.id === "string" ? subscription.id : "";
    if (!subscriptionId) {
      return { status: 202, handled: false, reason: "event carried no subscription id" };
    }

    const userId = resolveUserId(subscription);
    if (!userId) {
      return {
        status: 202,
        handled: false,
        reason: "subscription carried no account id",
      };
    }

    const customerId = customerIdOf(subscription);

    const periodEnd =
      typeof subscription.current_period_end === "string"
        ? Date.parse(subscription.current_period_end)
        : undefined;

    const result = await ctx.runMutation(
      internal.exports.applyPolarSubscription,
      {
        userId,
        subscriptionId,
        status: typeof subscription.status === "string" ? subscription.status : "unknown",
        customerId,
        currentPeriodEnd: Number.isFinite(periodEnd) ? periodEnd : undefined,
      },
    );

    return {
      status: 202,
      handled: result.applied,
      reason: `${type}: ${result.reason}`,
    };
  },
});
