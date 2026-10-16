"use node";

import { zipSync } from "fflate";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { safeFetch } from "./safeFetch";
import { detectFramer } from "./siteRules";

/**
 * VERSION 1: export a whole multi-page Framer site as a direct download.
 *
 * The action fetches the published site, walks its same-origin pages, gathers
 * the assets those pages reference (CSS, JS, images, fonts, media), and packs
 * everything into a ZIP.
 *
 * For free users the archive is stored only long enough to serve the download,
 * then deleted on a short timer so nothing persists for the account. Paid users
 * keep the archive stored against their account.
 */

// ---- Limits --------------------------------------------------------------

// Largest site we will walk. "Full site" runs may reach this many pages.
const MAX_PAGES = 25;
// A single-page run captures the submitted address and nothing else.
const SINGLE_PAGE_LIMIT = 1;
const MAX_ASSETS = 250;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 45 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;

// Asset extensions worth pulling alongside the pages.
const ASSET_EXTENSIONS = new Set([
  "css", "js", "mjs", "cjs", "json", "txt", "xml", "svg",
  "png", "jpg", "jpeg", "gif", "webp", "avif", "ico", "bmp",
  "woff", "woff2", "ttf", "otf", "eot",
  "mp4", "webm", "mp3", "wav", "ogg",
  "pdf",
]);

// Published Framer sites keep their markup on the site origin but serve every
// stylesheet, script, image, and font from Framer's own CDNs. Cross-origin
// assets are only pulled from these hosts, never from arbitrary links.
const ASSET_HOST_SUFFIXES = [
  "framerusercontent.com",
  // Module chunks and the editor bundle are served from here.
  "framerstatic.com",
  "framer.com",
  "fonts.gstatic.com",
  "fonts.googleapis.com",
];

// ---- Helpers -------------------------------------------------------------

/** Decode the handful of HTML entities that appear inside attribute values. */
function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#0?38;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/** Whether a host is one of Framer's own asset/CDN domains. */
function isFramerAssetHost(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return ASSET_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

/** Whether an asset may be fetched: the site itself or a known Framer CDN. */
function isAllowedAssetHost(url: URL, siteOrigin: string): boolean {
  return url.origin === siteOrigin || isFramerAssetHost(url);
}

/**
 * Fetch with a timeout so a slow host cannot stall the whole export.
 *
 * The entry page and the assets under a site origin all come from addresses a
 * user supplied, so this goes through `safeFetch`: private and local addresses
 * are refused, and so is a redirect pointing at one. Callers treat a throw as
 * "could not fetch", which is why the refusal is raised rather than returned.
 */
async function fetchWithTimeout(url: string): Promise<Response> {
  const outcome = await safeFetch(
    url,
    FETCH_TIMEOUT_MS,
    "FramerExportBot/1.0 (+site-exporter)",
  );
  if (!outcome.ok) throw new Error(outcome.reason);
  return outcome.response;
}

/** Every asset-bearing reference found in an HTML document. */
function collectReferences(html: string, base: URL): URL[] {
  const found: URL[] = [];

  const push = (raw: string) => {
    const value = decodeEntities(raw.trim());
    if (
      !value ||
      value.startsWith("data:") ||
      value.startsWith("blob:") ||
      value.startsWith("#") ||
      value.startsWith("mailto:") ||
      value.startsWith("tel:") ||
      value.startsWith("javascript:")
    ) {
      return;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        found.push(resolved);
      }
    } catch {
      // Ignore values that are not valid URLs.
    }
  };

  // Ordinary `href` / `src` attributes.
  const attrPattern = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(html)) !== null) {
    push(match[1]);
  }

  // Responsive images: `srcset` holds one candidate per comma, each followed
  // by an optional descriptor such as `960w` or `2x`.
  const srcsetPattern = /(?:srcset|imagesrcset)\s*=\s*["']([^"']+)["']/gi;
  while ((match = srcsetPattern.exec(html)) !== null) {
    for (const candidate of decodeEntities(match[1]).split(",")) {
      const url = candidate.trim().split(/\s+/)[0];
      if (url) push(url);
    }
  }

  // Video posters are single URLs that the attribute scan above would miss.
  const posterPattern = /poster\s*=\s*["']([^"']+)["']/gi;
  while ((match = posterPattern.exec(html)) !== null) {
    push(match[1]);
  }

  return found;
}

/** Every asset URL referenced by a stylesheet, resolved against it. */
function collectCssUrls(css: string, base: URL): URL[] {
  const found: URL[] = [];

  const push = (raw: string) => {
    const value = raw.trim();
    if (
      !value ||
      value.startsWith("data:") ||
      value.startsWith("blob:") ||
      value.startsWith("#")
    ) {
      return;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        found.push(resolved);
      }
    } catch {
      // Ignore values that are not valid URLs.
    }
  };

  const pattern = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(css)) !== null) {
    push(match[2]);
  }

  // `@import "other.css";` carries a bare string, not a `url()` wrapper.
  const importPattern = /@import\s+(?:url\(\s*)?["']([^"']+)["']/gi;
  while ((match = importPattern.exec(css)) !== null) {
    push(match[1]);
  }

  return found;
}

/**
 * Import specifiers inside a JavaScript module. Framer's bundles import their
 * siblings relatively, so following these completes the module graph in the
 * archive instead of leaving dangling imports behind.
 */
function collectModuleUrls(js: string, base: URL): URL[] {
  const found: URL[] = [];
  const pattern = /(?:from|import)\s*\(?\s*["']([^"']+)["']\s*\)?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(js)) !== null) {
    const value = match[1].trim();
    if (!value || value.startsWith("data:") || value.startsWith("node:")) {
      continue;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        found.push(resolved);
      }
    } catch {
      // Not a URL we can fetch.
    }
  }
  return found;
}

/** The last path segment's extension, lowercased, or an empty string. */
function extensionOf(url: URL): string {
  const segment = url.pathname.split("/").pop() ?? "";
  const dot = segment.lastIndexOf(".");
  if (dot === -1 || dot === segment.length - 1) return "";
  return segment.slice(dot + 1).toLowerCase();
}

/** Turn a page URL into a stable, browsable path inside the archive. */
function archivePathForPage(url: URL): string {
  const path = url.pathname.replace(/^\/+/, "").replace(/\/+$/, "");
  if (!path) return "index.html";
  const last = path.split("/").pop() ?? "";
  if (last.includes(".")) return path;
  return `${path}/index.html`;
}

/** Turn an asset URL into a stable path inside the archive, grouped by host. */
function archivePathForAsset(url: URL): string {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.replace(/^\/+/, "");
  if (!path) return `assets/${host}/asset`;
  return `assets/${host}/${path}`;
}

/** A path from one archive file to another, e.g. `work/index.html` → `assets/x.png`. */
function relativeArchivePath(fromFile: string, toFile: string): string {
  const fromParts = fromFile.split("/");
  fromParts.pop();
  const toParts = toFile.split("/");
  let shared = 0;
  while (
    shared < fromParts.length &&
    shared < toParts.length &&
    fromParts[shared] === toParts[shared]
  ) {
    shared += 1;
  }
  const ups = fromParts.length - shared;
  const rel = [
    ...Array.from({ length: ups }, () => ".."),
    ...toParts.slice(shared),
  ].join("/");
  return rel || toFile;
}

/**
 * Point a page's `href`/`src` attributes and inline `url(...)` styles at the
 * files we actually captured, so the archive renders without the live CDN.
 * References we did not download are left exactly as they were.
 */
function rewriteAssetUrls(
  html: string,
  pageUrl: URL,
  pagePath: string,
  capturedByUrl: Map<string, string>,
): string {
  const localFor = (raw: string): string | null => {
    const value = decodeEntities(raw.trim());
    if (
      !value ||
      value.startsWith("data:") ||
      value.startsWith("blob:") ||
      value.startsWith("#")
    ) {
      return null;
    }
    let resolved: URL;
    try {
      resolved = new URL(value, pageUrl);
    } catch {
      return null;
    }
    const local = capturedByUrl.get(resolved.toString());
    return local ? relativeArchivePath(pagePath, local) : null;
  };

  let out = html.replace(
    /((?:href|src)\s*=\s*["'])([^"']+)(["'])/gi,
    (match, pre: string, value: string, post: string) => {
      const local = localFor(value);
      return local === null ? match : `${pre}${local}${post}`;
    },
  );
  out = out.replace(
    /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
    (match, quote: string, value: string) => {
      const local = localFor(value);
      return local === null ? match : `url(${quote}${local}${quote})`;
    },
  );
  return out;
}

/**
 * Measure how self-contained an exported page is: references that now resolve
 * to a file inside the archive versus ones still pointing at the live site.
 */
function measureCompleteness(html: string): {
  local: number;
  remote: number;
} {
  let local = 0;
  let remote = 0;

  const consider = (raw: string) => {
    const value = decodeEntities(raw.trim());
    if (
      !value ||
      value.startsWith("data:") ||
      value.startsWith("blob:") ||
      value.startsWith("#")
    ) {
      return;
    }
    if (value.includes("assets/")) {
      local += 1;
      return;
    }
    if (!/^https?:\/\//i.test(value)) return;
    let resolved: URL;
    try {
      resolved = new URL(value);
    } catch {
      return;
    }
    // Only count references that are genuinely downloadable assets. Analytics
    // endpoints and "Made in Framer" badge links also live on these hosts but
    // are not files the archive is missing.
    if (!isFramerAssetHost(resolved)) return;
    if (!ASSET_EXTENSIONS.has(extensionOf(resolved))) return;
    remote += 1;
  };

  let match: RegExpExecArray | null;
  const attrPattern = /(?:href|src|poster)\s*=\s*["']([^"']+)["']/gi;
  while ((match = attrPattern.exec(html)) !== null) {
    consider(match[1]);
  }
  const urlPattern = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  while ((match = urlPattern.exec(html)) !== null) {
    consider(match[2]);
  }
  return { local, remote };
}

/** Human-readable byte size, e.g. "2.4 MB". */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

// ---- Action --------------------------------------------------------------

export const buildExport = internalAction({
  args: {
    exportId: v.id("exports"),
    siteUrl: v.string(),
    siteName: v.string(),
    isPro: v.boolean(),
    // "full" walks every page linked from the entry page; "single" captures
    // only the entry page itself.
    mode: v.union(v.literal("full"), v.literal("single")),
  },
  handler: async (ctx, args) => {
    const { exportId, siteUrl, mode } = args;
    // `args.isPro` is deliberately not relied on here: the archive's fate is
    // decided by the reclaim timer an hour later, which re-reads the plan at
    // that moment so an upgrade or downgrade inside the hour lands correctly.
    try {
      const origin = new URL(siteUrl).origin;
      const maxPages = mode === "single" ? SINGLE_PAGE_LIMIT : MAX_PAGES;

      // Only Framer output is ever exported, and this is the second place that
      // is enforced. Checking again here means a site that was verified while
      // it was a Framer site, but has since been republished on another
      // platform, is refused instead of being scraped and zipped. A refused
      // build is marked failed, and failed builds do not use up the month's
      // allowance.
      let entryStatus: number | null = null;
      let entryHtml: string | null = null;
      let entryRefusal: string | null = null;
      try {
        const entry = await fetchWithTimeout(`${origin}/`);
        entryStatus = entry.status;
        if (entry.ok) entryHtml = await entry.text();
      } catch (error) {
        // A refusal — a private address, a port we do not fetch from — is a
        // fact about the address and is worth repeating to whoever asked. A
        // timeout or a refused connection is not, and keeps the generic text.
        entryRefusal = error instanceof Error ? error.message : null;
      }

      if (entryHtml === null) {
        if (entryStatus === null && entryRefusal) throw new Error(entryRefusal);
        throw new Error(
          entryStatus === null
            ? "We could not load that site to confirm it is published by Framer. Check that it is live, then try again."
            : `That site answered with ${entryStatus} when we asked for its home page, so there was nothing to export.`,
        );
      }

      if (!detectFramer(entryHtml, new URL(`${origin}/`)).isFramer) {
        throw new Error(
          "That address is not serving a Framer site, so it cannot be exported. Only sites published by Framer are supported.",
        );
      }

      const files: Record<string, Uint8Array> = {};
      const pageList: string[] = [];
      const pageUrls = new Map<string, URL>();
      const pendingAssets = new Map<string, string>();
      let totalBytes = 0;

      const encoder = new TextEncoder();

      // 1. Fetch the entry page and crawl same-origin page links.
      const queue: URL[] = [new URL(siteUrl)];
      const visited = new Set<string>();

      while (
        queue.length > 0 &&
        pageList.length < maxPages &&
        totalBytes < MAX_TOTAL_BYTES
      ) {
        const pageUrl = queue.shift()!;
        const key = pageUrl.origin + pageUrl.pathname;
        if (visited.has(key)) continue;
        visited.add(key);

        let pageResponse: Response;
        try {
          pageResponse = await fetchWithTimeout(pageUrl.toString());
        } catch {
          continue;
        }
        if (!pageResponse.ok) continue;

        const contentType = pageResponse.headers.get("content-type") ?? "";
        if (!contentType.includes("text/html")) continue;

        const html = await pageResponse.text();
        const bytes = encoder.encode(html);
        const archivePath = archivePathForPage(pageUrl);
        if (!files[archivePath]) {
          files[archivePath] = bytes;
          pageList.push(archivePath);
          pageUrls.set(archivePath, pageUrl);
          totalBytes += bytes.byteLength;
        }

        const assetRefs = [
          ...collectReferences(html, pageUrl),
          // Framer declares fonts and background images inside inline styles.
          ...collectCssUrls(html, pageUrl),
        ];

        for (const ref of assetRefs) {
          const ext = extensionOf(ref);
          if (ext === "" || ext === "html" || ext === "htm") {
            // Only walk pages that live on the same site.
            if (ref.origin !== origin) continue;
            if (queue.length + pageList.length < maxPages * 3) {
              queue.push(ref);
            }
          } else if (ASSET_EXTENSIONS.has(ext)) {
            // Assets may live on Framer's CDNs, so an origin check is not enough.
            if (!isAllowedAssetHost(ref, origin)) continue;
            if (pendingAssets.size < MAX_ASSETS) {
              const assetPath = archivePathForAsset(ref);
              if (!pendingAssets.has(assetPath) && !files[assetPath]) {
                pendingAssets.set(assetPath, ref.toString());
              }
            }
          }
        }
      }

      // 2. Fetch every discovered asset. Stylesheets are scanned for the fonts
      //    and images they reference, which are added to the queue as we go.
      const assetQueue = [...pendingAssets.entries()].map(
        ([archivePath, sourceUrl]) => ({ archivePath, sourceUrl }),
      );
      const seenAssetPaths = new Set(assetQueue.map((a) => a.archivePath));

      for (let i = 0; i < assetQueue.length; i++) {
        if (totalBytes >= MAX_TOTAL_BYTES) break;
        if (i >= MAX_ASSETS) break;
        const { archivePath, sourceUrl } = assetQueue[i];
        if (files[archivePath]) continue;
        try {
          const response = await fetchWithTimeout(sourceUrl);
          if (!response.ok) continue;
          const buffer = await response.arrayBuffer();
          if (buffer.byteLength > MAX_FILE_BYTES) continue;
          const bytes = new Uint8Array(buffer);
          files[archivePath] = bytes;
          totalBytes += bytes.byteLength;

          // Follow references inside fetched code: stylesheets point at fonts
          // and images, and modules import the siblings they need.
          const cleanUrl = sourceUrl.split("?")[0];
          const isScript = /\.(?:mjs|cjs|js)$/.test(cleanUrl);
          if (cleanUrl.endsWith(".css") || isScript) {
            const text = new TextDecoder().decode(bytes);
            const nested = isScript
              ? collectModuleUrls(text, new URL(sourceUrl))
              : collectCssUrls(text, new URL(sourceUrl));
            for (const ref of nested) {
              const ext = extensionOf(ref);
              if (!ASSET_EXTENSIONS.has(ext)) continue;
              if (!isAllowedAssetHost(ref, origin)) continue;
              const nextPath = archivePathForAsset(ref);
              if (seenAssetPaths.has(nextPath) || files[nextPath]) continue;
              seenAssetPaths.add(nextPath);
              assetQueue.push({ archivePath: nextPath, sourceUrl: ref.toString() });
            }
          }
        } catch {
          // A single unavailable asset should not fail the whole export.
        }
      }

      const writtenAssets = assetQueue
        .map((a) => a.archivePath)
        .filter((path) => files[path] !== undefined);

      // 3. Point each page at the files we captured so the archive is portable.
      const capturedByUrl = new Map<string, string>();
      for (const asset of assetQueue) {
        if (files[asset.archivePath]) {
          capturedByUrl.set(asset.sourceUrl, asset.archivePath);
        }
      }
      const decoder = new TextDecoder();
      let referenceCount = 0;
      let unresolvedCount = 0;
      for (const pagePath of pageList) {
        const pageUrl = pageUrls.get(pagePath);
        if (!pageUrl) continue;
        const original = decoder.decode(files[pagePath]);
        const rewritten = rewriteAssetUrls(
          original,
          pageUrl,
          pagePath,
          capturedByUrl,
        );
        const completeness = measureCompleteness(rewritten);
        referenceCount += completeness.local;
        unresolvedCount += completeness.remote;
        files[pagePath] = encoder.encode(rewritten);
      }

      // Rewriting can shave a few bytes off the pages; recount for an exact size.
      totalBytes = Object.values(files).reduce(
        (sum, bytes) => sum + bytes.byteLength,
        0,
      );

      if (pageList.length === 0) {
        throw new Error(
          "No pages could be read from that address. Check that the site is published and publicly reachable.",
        );
      }

      // 4. Pack everything into a ZIP.
      const zipped = zipSync(files, { level: 6 });
      const blob = new Blob([zipped], { type: "application/zip" });
      const storageId = await ctx.storage.store(blob);

      const kind = mode === "single" ? "Single page" : "Full site";
      const summary = `${kind} · ${pageList.length} ${pageList.length === 1 ? "page" : "pages"} · ${writtenAssets.length} ${writtenAssets.length === 1 ? "asset" : "assets"} · ${formatBytes(totalBytes)}`;

      await ctx.runMutation(internal.exports.finalizeExport, {
        exportId,
        storageId,
        pages: pageList,
        assets: writtenAssets,
        totalBytes,
        fileCount: pageList.length + writtenAssets.length,
        referenceCount,
        unresolvedCount,
        summary,
      });

      // One hour after the build (runAfter takes milliseconds) the timer
      // re-reads the account's plan and decides the archive's fate: deleted
      // outright on Free and Lifetime, kept on Pro up to the account's cap
      // (the oldest evicted past it). Deciding at timer time rather than
      // build time means an upgrade or a downgrade in that hour still lands
      // on the right side.
      await ctx.scheduler.runAfter(
        3600 * 1000,
        internal.exports.reclaimAfterWindow,
        { exportId },
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "The export could not be completed.";
      await ctx.runMutation(internal.exports.failExport, {
        exportId,
        error: message,
      });
    }
  },
});
