import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";

const http = httpRouter();

auth.addHttpRoutes(http);

/**
 * Polar webhook endpoint: POST <deployment>.convex.site/polar/webhook
 *
 * The route deliberately holds no logic. It forwards the raw body and the three
 * signature headers to the Node action, which verifies the signature and applies
 * the subscription change, then answers with the status the action chose: 202 to
 * acknowledge, 403 for a bad signature (Polar stops trying), 500 to ask for a
 * retry. The raw body matters — re-serialising the JSON would change the bytes
 * the signature was computed over.
 */
http.route({
  path: "/polar/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();

    try {
      const result = await ctx.runAction(internal.polar.handlePolarWebhook, {
        webhookId: request.headers.get("webhook-id") ?? "",
        webhookTimestamp: request.headers.get("webhook-timestamp") ?? "",
        webhookSignature: request.headers.get("webhook-signature") ?? "",
        body,
      });

      // Log every outcome. Without this, a missing secret and a failed
      // signature both look like "Polar isn't working" with nothing to go on.
      // The reason is also returned so a plain curl is enough to diagnose it;
      // it never contains the secret or the payload.
      console.log(`Polar webhook -> ${result.status} (${result.reason})`);
      if (result.status === 202) return new Response(null, { status: 202 });
      return new Response(result.reason, { status: result.status });
    } catch (error) {
      // Surface the failure and let Polar retry rather than swallowing it.
      console.error("Polar webhook failed", error);
      return new Response("Webhook handler failed", { status: 500 });
    }
  }),
});

export default http;
