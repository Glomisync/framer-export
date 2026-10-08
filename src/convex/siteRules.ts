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

  // Any scheme other than http/https has to be rejected by name. Without this
  // "ftp://example.com" is read as a bare host, prefixed to
  // "https://ftp://example.com", and reported as an unreachable host called
  // "ftp" — which tells the user nothing about what actually went wrong.
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
  if (scheme && !/^https?$/i.test(scheme[1])) {
    throw new Error(
      `Only http and https addresses are supported — “${scheme[1]}:” is not.`,
    );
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

export interface PageDescription {
  /** The document's `<title>`, trimmed to something displayable. */
  title: string | null;
  /** The `<meta name="generator">` value, which often names the builder. */
  generator: string | null;
}

/** The named entities that turn up in page titles. */
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  hellip: "\u2026",
  mdash: "\u2014",
  ndash: "\u2013",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  trade: "\u2122",
  copy: "\u00a9",
  reg: "\u00ae",
};

/** A code point as text, or empty for anything out of range. */
function fromCodePoint(code: number): string {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return "";
  return String.fromCodePoint(code);
}

/**
 * Strip tags and decode entities so a page title is safe to show.
 *
 * Numeric references matter here: titles routinely contain `&#8212;` and
 * `&#8217;`, and leaving those raw would put mojibake in front of the user.
 */
function decodeHtmlText(value: string): string {
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, code: string) =>
      fromCodePoint(Number.parseInt(code, 10)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(
      /&([a-z][a-z0-9]*);/gi,
      (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match,
    )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * What a fetched document says about itself.
 *
 * Used to explain a rejection: when an address is not a Framer site we can
 * often still name what it is, which is far more useful to the user than a
 * bare "not supported".
 */
export function describePage(html: string): PageDescription {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  // Attribute order varies, so both shapes of the generator tag are matched.
  const generator =
    /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']*)["']/i.exec(
      html,
    ) ??
    /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']generator["']/i.exec(html);

  return {
    title: title ? decodeHtmlText(title[1]).slice(0, 120) || null : null,
    generator: generator
      ? decodeHtmlText(generator[1]).slice(0, 80) || null
      : null,
  };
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
