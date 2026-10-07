/**
 * Shared, runtime-agnostic helpers for site addresses, Framer detection, and
 * ownership-code matching.
 *
 * This module is deliberately free of Convex imports so both the "use node"
 * actions and the default-runtime mutations can use it.
 */

/** Normalize a user-typed address into an absolute http(s) URL. */
export function normalizeSiteUrl(raw: string): URL {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Enter the address of your published Framer site.");
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("That does not look like a valid site address.");
  }

  if (!/^https?:$/.test(parsed.protocol)) {
    throw new Error("Only http and https addresses are supported.");
  }

  return parsed;
}

/** The origin we verify and store ownership against, e.g. https://a.framer.website */
export function siteOrigin(parsed: URL): string {
  return parsed.origin;
}

/** A human-friendly name derived from the host, e.g. "my-studio.framer.website". */
export function siteNameFrom(parsed: URL): string {
  return parsed.hostname.replace(/^www\./, "") || "framer-site";
}

/** Hosts that only ever serve Framer-published sites. */
const FRAMER_HOST_SUFFIXES = [
  ".framer.website",
  ".framer.app",
  ".framer.wiki",
  ".framer.media",
];

/**
 * Markers that only appear in Framer's own published output. Framer serves its
 * assets from `framerusercontent.com` and tags its DOM with `data-framer-*`, so
 * any one of these is conclusive enough on its own.
 */
const FRAMER_HTML_MARKERS = [
  "framerusercontent.com",
  "data-framer-",
  "__framer",
];

export interface SiteDetection {
  isFramer: boolean;
  /** Which signals matched, surfaced in the UI so the verdict is explainable. */
  signals: string[];
}

/** Decide whether a fetched document was published by Framer. */
export function detectFramer(html: string, parsed: URL): SiteDetection {
  const signals: string[] = [];
  const host = parsed.hostname.toLowerCase();
  const lower = html.toLowerCase();

  if (FRAMER_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    signals.push(`host ${host}`);
  }

  if (
    /<meta[^>]+name=["']generator["'][^>]+content=["'][^"']*framer/i.test(html)
  ) {
    signals.push("generator meta tag");
  }

  for (const marker of FRAMER_HTML_MARKERS) {
    if (lower.includes(marker)) signals.push(marker);
  }

  return { isFramer: signals.length > 0, signals };
}

/** Same-origin page links found in a document. */
export function extractLinks(html: string, base: string): string[] {
  const origin = new URL(base).origin;
  const out: string[] = [];
  const pattern = /<a\b[^>]*\bhref=["']([^"'#]+)["']/gi;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const resolved = new URL(match[1], base);
      if (resolved.origin === origin) out.push(resolved.toString());
    } catch {
      // Ignore anything that is not a usable URL.
    }
  }

  return out;
}

/** Page URLs listed in a sitemap document. */
export function extractSitemapLocs(xml: string): string[] {
  const out: string[] = [];
  const pattern = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;

  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    out.push(match[1]);
  }

  return out;
}

/**
 * Whether an ownership code appears in a page.
 *
 * Framer wraps text across elements when it wraps across lines, which would
 * split the code, so a tag-free and whitespace-free pass is checked as well.
 */
export function containsToken(html: string, token: string): boolean {
  if (html.includes(token)) return true;

  const stripped = html.replace(/<[^>]*>/g, "").replace(/\s+/g, "");
  return stripped.includes(token);
}
