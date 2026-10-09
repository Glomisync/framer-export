"use node";

import { getAuthUserId } from "@convex-dev/auth/server";
import { randomBytes } from "node:crypto";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";
import { safeFetch } from "./safeFetch";
import {
  containsToken,
  describePage,
  detectFramer,
  extractLinks,
  extractSitemapLocs,
  normalizeSiteUrl,
  siteNameFrom,
  siteOrigin,
} from "./siteRules";

/**
 * Site checks that need the network, so the app can tell a Framer site apart
 * from anything else and prove the account actually owns it before exporting.
 *
 * The record itself lives in `siteVerifications.ts`; Node is used here so
 * `fetch`, `AbortController`, and `crypto` are all available.
 *
 * Every handler below declares its return type explicitly. These actions import
 * `internal` from the generated API, which in turn refers back to this module,
 * so an inferred return type would be circular.
 */

const FETCH_TIMEOUT_MS = 12_000;
const MAX_VERIFY_PAGES = 30;
const USER_AGENT = "FramerExportBot/1.0 (+ownership-verification)";

/** What a site check concluded, as returned to the dashboard. */
export type SiteInspection =
  | { kind: "verified"; origin: string; siteName: string }
  | {
      kind: "needs-verification";
      origin: string;
      siteName: string;
      token: string;
    }
  | {
      kind: "not-framer";
      origin: string;
      siteName: string;
      /** What the page said about itself, so the verdict is explainable. */
      title: string | null;
      generator: string | null;
    }
  | { kind: "unreachable"; origin: string; siteName: string; reason: string }
  /** The typed address could not be read as a web address at all. */
  | { kind: "invalid"; message: string };

/** The stored verification state for one site. */
interface VerificationRecord {
  token: string;
  status: "pending" | "verified";
}

/** A short, unguessable code the user publishes on their own site. */
function newVerificationToken(): string {
  return `FRAMER-EXPORT-${randomBytes(6).toString("hex").toUpperCase()}`;
}

/** The outcome of loading a page, with enough detail to explain a failure. */
type FetchOutcome =
  | { ok: true; html: string }
  | { ok: false; reason: string };

/**
 * Load a URL, bounded so one slow host cannot stall the action.
 *
 * Every address here came from a user, so the request goes through
 * `safeFetch`, which refuses private and local addresses and checks each
 * redirect hop as its own request. `reasons` are full sentences, because they
 * are shown to the person who typed the address.
 */
async function fetchDocument(url: string): Promise<FetchOutcome> {
  const outcome = await safeFetch(url, FETCH_TIMEOUT_MS, USER_AGENT);
  if (!outcome.ok) return { ok: false, reason: outcome.reason };

  const { response } = outcome;
  if (!response.ok) {
    const status = `${response.status}${
      response.statusText ? ` ${response.statusText}` : ""
    }`;
    return { ok: false, reason: `The server answered with ${status}.` };
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (
    contentType &&
    !/text\/html|application\/xml|text\/xml|text\/plain/i.test(contentType)
  ) {
    const type = contentType.split(";")[0].trim();
    return {
      ok: false,
      reason: `That address returned ${type} instead of a web page.`,
    };
  }

  return { ok: true, html: await response.text() };
}

/** Fetch a URL's text, or null when it could not be loaded. */
async function fetchText(url: string): Promise<string | null> {
  const outcome = await fetchDocument(url);
  return outcome.ok ? outcome.html : null;
}

/** Walk the site's own pages looking for the ownership code. */
async function crawlForToken(origin: string, token: string): Promise<boolean> {
  const seen = new Set<string>();
  const queue: string[] = [`${origin}/`];

  // Framer publishes a sitemap, which also reaches pages kept out of the menu.
  const sitemap = await fetchText(`${origin}/sitemap.xml`);
  if (sitemap) {
    for (const loc of extractSitemapLocs(sitemap)) {
      if (loc.startsWith(origin)) queue.push(loc);
    }
  }

  while (queue.length > 0 && seen.size < MAX_VERIFY_PAGES) {
    const next = queue.shift();
    if (!next || seen.has(next)) continue;
    seen.add(next);

    const html = await fetchText(next);
    if (html === null) continue;
    if (containsToken(html, token)) return true;

    for (const link of extractLinks(html, next)) {
      if (!seen.has(link)) queue.push(link);
    }
  }

  return false;
}

/**
 * Classify a pasted address. Returns `verified` for a site this account already
 * owns, `needs-verification` with the code to publish, `not-framer` when the
 * site was not built with Framer, or `unreachable` when we could not load it.
 */
export const inspectSite = action({
  args: { siteUrl: v.string() },
  handler: async (ctx, args): Promise<SiteInspection> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in.");
    const userId = String(authId);

    // A check reads a site over the network, so it is counted before it starts.
    await ctx.runMutation(internal.rateLimits.consumeSiteCheck, { userId });

    let parsed: URL;
    try {
      parsed = normalizeSiteUrl(args.siteUrl);
    } catch (error) {
      // Reported as a result rather than thrown, so the dashboard can explain
      // it in place instead of only flashing a toast.
      return {
        kind: "invalid",
        message:
          error instanceof Error
            ? error.message
            : "That does not look like a valid site address.",
      };
    }

    const origin = siteOrigin(parsed);
    const siteName = siteNameFrom(parsed);

    const loaded = await fetchDocument(`${origin}/`);
    if (!loaded.ok) {
      return { kind: "unreachable", origin, siteName, reason: loaded.reason };
    }

    // Only Framer output can be exported, and this is the first of two places
    // that is enforced: here, and again inside the build itself.
    const detection = detectFramer(loaded.html, parsed);
    if (!detection.isFramer) {
      const { title, generator } = describePage(loaded.html);
      return { kind: "not-framer", origin, siteName, title, generator };
    }

    // A site verified once stays verified for this account.
    const record: VerificationRecord = await ctx.runMutation(
      internal.siteVerifications.ensurePendingVerification,
      {
        userId,
        origin,
        siteUrl: origin,
        siteName,
        token: newVerificationToken(),
      },
    );

    if (record.status === "verified") {
      return { kind: "verified", origin, siteName };
    }

    return {
      kind: "needs-verification",
      origin,
      siteName,
      token: record.token,
    };
  },
});

/**
 * Crawl the live site for the code we handed out. Marks the site owned when the
 * code is found, so later exports skip the check entirely.
 */
export const verifySiteOwnership = action({
  args: { origin: v.string() },
  handler: async (ctx, args): Promise<{ verified: boolean }> => {
    const authId = await getAuthUserId(ctx);
    if (authId === null) throw new Error("You must be signed in.");
    const userId = String(authId);

    // Verifying walks up to thirty pages, so it is the most expensive check
    // there is and shares the same allowance as checking a site.
    await ctx.runMutation(internal.rateLimits.consumeSiteCheck, { userId });

    let origin: string;
    try {
      origin = new URL(args.origin).origin;
    } catch {
      throw new Error("That is not a site we are checking.");
    }

    const record = await ctx.runQuery(
      internal.siteVerifications.findVerification,
      { userId, origin },
    );

    if (!record) {
      throw new Error("Check that site before verifying it.");
    }
    if (record.status === "verified") {
      return { verified: true };
    }

    // A site that has since moved to another platform must not be marked as
    // owned, or it would later appear in the dashboard as a verified Framer
    // site. Ownership codes only count on Framer output.
    const loaded = await fetchDocument(`${origin}/`);
    if (!loaded.ok) {
      throw new Error(
        `We could not load ${origin} to check it. ${loaded.reason} Publish it and try again.`,
      );
    }
    if (!detectFramer(loaded.html, new URL(`${origin}/`)).isFramer) {
      throw new Error(
        "That address is not serving a Framer site, so it cannot be exported. Only sites published by Framer are supported.",
      );
    }

    if (!(await crawlForToken(origin, record.token))) {
      return { verified: false };
    }

    await ctx.runMutation(internal.siteVerifications.markSiteVerified, {
      userId,
      origin,
    });

    return { verified: true };
  },
});
