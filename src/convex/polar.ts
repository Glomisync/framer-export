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
    return "Polar could not find that product. Check POLAR_PRO_PRODUCT_ID, and that the token belongs to the same organization.";
  }
  const suffix = detail ? ` — ${detail}` : "";
  return `Polar returned ${response.status}${suffix}`;
}

// ---- Actions the dashboard calls -----------------------------------------

/** Whether checkout and webhooks are wired up, for the setup hint on /billing. */
export const polarStatus = action({
  args: {},
  handler: async () => ({
    checkoutReady: checkoutConfigured(),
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

// ---- Webhook -------------------------------------------------------------

/** The account a subscription belongs to, from whichever field carries it. */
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

    const customerId =
      typeof subscription.customer_id === "string"
        ? subscription.customer_id
        : typeof subscription.customer?.id === "string"
          ? subscription.customer.id
          : undefined;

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
