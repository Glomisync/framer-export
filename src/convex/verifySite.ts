"use node";

import { getAuthUserId } from "@convex-dev/auth/server";
import { randomBytes } from "node:crypto";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";
import {
  containsToken,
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
  | { kind: "not-framer"; origin: string; siteName: string }
  | { kind: "unreachable"; origin: string; siteName: string };

/** The stored verification state for one site. */
interface VerificationRecord {
  token: string;
  status: "pending" | "verified";
}

/** A short, unguessable code the user publishes on their own site. */
function newVerificationToken(): string {
  return `FRAMER-EXPORT-${randomBytes(6).toString("hex").toUpperCase()}`;
}

/** Fetch a URL as text, bounded so one slow host cannot stall the action. */
async function fetchText(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": USER_AGENT },
    });

    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") ?? "";
    if (
      contentType &&
      !/text\/html|application\/xml|text\/xml|text\/plain/i.test(contentType)
    ) {
      return null;
    }

    return await response.text();
  } catch {
    // Timeouts, DNS failures, and refused connections all read the same way.
    return null;
  } finally {
    clearTimeout(timer);
  }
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

    const parsed = normalizeSiteUrl(args.siteUrl);
    const origin = siteOrigin(parsed);
    const siteName = siteNameFrom(parsed);

    const html = await fetchText(`${origin}/`);
    if (html === null) {
      return { kind: "unreachable", origin, siteName };
    }

    const detection = detectFramer(html, parsed);
    if (!detection.isFramer) {
      return { kind: "not-framer", origin, siteName };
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
