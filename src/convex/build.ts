\"use node\";

import { zipSync } from \"fflate\";
import { v } from \"convex/values\";
import { internal } from \"./_generated/api\";
import { internalAction } from \"./_generated/server\";

/**
 * VERSION 1: export a whole multi-page Framer site as a direct download.
 *
 * The action fetches the published site, walks its same-origin pages, gathers
 * the assets those pages reference (CSS, JS, images, fonts, media), and packs
 * everything into a ZIP.
 *
 * For free (anonymous/guest) users the archive is stored only long enough to
 * serve the download, then deleted on a short timer so nothing persists for
 * the account. Paid users keep the archive stored against their account.
 */

// ---- Limits --------------------------------------------------------------

const MAX_PAGES = 25;
const MAX_ASSETS = 250;
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 45 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;

// Asset extensions worth pulling alongside the pages.
const ASSET_EXTENSIONS = new Set([
  \"css\", \"js\", \"mjs\", \"cjs\", \"json\", \"txt\", \"xml\", \"svg\",
  \"png\", \"jpg\", \"jpeg\", \"gif\", \"webp\", \"avif\", \"ico\", \"bmp\",
  \"woff\", \"woff2\", \"ttf\", \"otf\", \"eot\",
  \"mp4\", \"webm\", \"mp3\", \"wav\", \"ogg\",
  \"pdf\",
]);

// Published Framer sites keep their markup on the site origin but serve every
// stylesheet, script, image, and font from Framer's own CDNs. Cross-origin
// assets are only pulled from these hosts, never from arbitrary links.
const ASSET_HOST_SUFFIXES = [
  \"framerusercontent.com\",
  // Module chunks and the editor bundle are served from here.
  \"framerstatic.com\",
  \"framer.com\",
  \"fonts.gstatic.com\",
  \"fonts.googleapis.com\",
];

// ---- Helpers -------------------------------------------------------------

/** Decode the handful of HTML entities that appear inside attribute values. */
function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, \"&\")
    .replace(/&#0?38;/g, \"&\")
    .replace(/&quot;/g, '\"')
    .replace(/&#0?39;/g, \"'\")
    .replace(/&lt;/g, \"<\")
    .replace(/&gt;/g, \">\");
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

/** Fetch with a timeout so a slow host cannot stall the whole export. */
async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      redirect: \"follow\",
      signal: controller.signal,
      headers: { \"user-agent\": \"FramerExportBot/1.0 (+site-exporter)\" },
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Every asset-bearing reference found in an HTML document. */
function collectReferences(html: string, base: URL): URL[] {
  const found: URL[] = [];

  const push = (raw: string) => {
    const value = decodeEntities(raw.trim());
    if (
      !value ||
      value.startsWith(\"data:\") ||
      value.startsWith(\"blob:\") ||
      value.startsWith(\"#\") ||
      value.startsWith(\"mailto:\") ||
      value.startsWith(\"tel:\") ||
      value.startsWith(\"javascript:\")
    ) {
      return;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === \"http:\" || resolved.protocol === \"https:\") {
        found.push(resolved);
      }
    } catch {
      // Ignore values that are not valid URLs.
    }
  };

  // Ordinary `href` / `src` attributes.
  const attrPattern = /(?:href|src)\\s*=\\s*[\\\"']([^\\\"']+)[\\\"']/gi;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(html)) !== null) {
    push(match[1]);
  }

  // Responsive images: `srcset` holds one candidate per comma, each followed
  // by an optional descriptor such as `960w` or `2x`.
  const srcsetPattern = /(?:srcset|imagesrcset)\\s*=\\s*[\\\"']([^\\\"']+)[\\\"']/gi;
  while ((match = srcsetPattern.exec(html)) !== null) {
    for (const candidate of decodeEntities(match[1]).split(\",\")) {
      const url = candidate.trim().split(/\\s+/)[0];
      if (url) push(url);
    }
  }

  // Video posters are single URLs that the attribute scan above would miss.
  const posterPattern = /poster\\s*=\\s*[\\\"']([^\\\"']+)[\\\"']/gi;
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
      value.startsWith(\"data:\") ||
      value.startsWith(\"blob:\") ||
      value.startsWith(\"#\")\n    ) {
      return;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === \"http:\" || resolved.protocol === \"https:\") {
        found.push(resolved);
      }
    } catch {
      // Ignore values that are not valid URLs.
    }
  };

  const pattern = /url\\(\\s*(['\\\"]?)([^'\\\")]+)\\1\\s*\\)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(css)) !== null) {
    push(match[2]);
  }

  // `@import \"other.css\";` carries a bare string, not a `url()` wrapper.
  const importPattern = /@import\\s+(?:url\\(\\s*)?[\\\"']([^\\\"']+)[\\\"']/gi;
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
  const pattern = /(?:from|import)\\s*\\(?\\s*[\\\"']([^\\\"']+)[\\\"']\\s*\\\)?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(js)) !== null) {
    const value = match[1].trim();
    if (!value || value.startsWith(\"data:\") || value.startsWith(\"node:\")) {
      continue;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === \"http:\" || resolved.protocol === \"https:\") {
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
  const segment = url.pathname.split(\"/\").pop() ?? \"\";
  const dot = segment.lastIndexOf(\".\");
  if (dot === -1 || dot === segment.length - 1) return \"\";
  return segment.slice(dot + 1).toLowerCase();
}

/** Turn a page URL into a stable, browsable path inside the archive. */
function archivePathForPage(url: URL): string {
  const path = url.pathname.replace(/^\\/+/, \"\").replace(/\\/+$/, \"\");
  if (!path) return \"index.html\";
  const last = path.split(\"/\").pop() ?? \"\";
  if (last.includes(\".\")) return path;
  return `${path}/index.html`;
}

/** Turn an asset URL into a stable path inside the archive, grouped by host. */
function archivePathForAsset(url: URL): string {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.replace(/^\\/+/, \"\");
  if (!path) return `assets/${host}/asset`;
  return `assets/${host}/${path}`;
}

/** A path from one archive file to another, e.g. `work/index.html` → `assets/x.png`. */
function relativeArchivePath(fromFile: string, toFile: string): string {
  const fromParts = fromFile.split(\"/\");
  fromParts.pop();
  const toParts = toFile.split(\"/\");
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
    ...Array.from({ length: ups }, () => \"..\"),
    ...toParts.slice(shared),
  ].join(\"/\");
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
      value.startsWith(\"data:\") ||
      value.startsWith(\"blob:\") ||
      value.startsWith(\"#\")\n    ) {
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
    /((?:href|src)\\s*=\\s*[\\\"'])([^\\\"']+)([\\\"'])/gi,
    (match, pre: string, value: string, post: string) => {
      const local = localFor(value);
      return local === null ? match : `${pre}${local}${post}`;
    },
  );
  out = out.replace(
    /url\\(\\s*(['\\\"]?)([^'\\\")]+)\\1\\s*\\)/gi,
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
      value.startsWith(\"data:\") ||
      value.startsWith(\"blob:\") ||
      value.startsWith(\"#\")\n    ) {
      return;
    }
    if (value.includes(\"assets/\")) {
      local += 1;
      return;
    }
    if (!/^https?:\\/\\//i.test(value)) return;
    let resolved: URL;
    try {
      resolved = new URL(value);
    } catch {
      return;
    }
    // Only count references that are genuinely downloadable assets. Analytics
    // endpoints and \"Made in Framer\" badge links also live on these hosts but
    // are not files the archive is missing.
    if (!isFramerAssetHost(resolved)) return;
    if (!ASSET_EXTENSIONS.has(extensionOf(resolved))) return;
    remote += 1;
  };

  let match: RegExpExecArray | null;
  const attrPattern = /(?:href|src|poster)\\s*=\\s*[\\\"']([^\\\"']+)[\\\"']/gi;
  while ((match = attrPattern.exec(html)) !== null) {
    consider(match[1]);
  }
  const urlPattern = /url\\(\\s*(['\\\"]?)([^'\\\")]+)\\1\\s*\\)/gi;
  while ((match = urlPattern.exec(html)) !== null) {
    consider(match[2]);
  }
  return { local, remote };
}

/** Human-readable byte size, e.g. \"2.4 MB\". */
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = [\"KB\", \"MB\", \"GB\"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {\n    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

// ---- Action --------------------------------------------------------------

export const buildExport = internalAction({
  args: {
    exportId: v.id(\"exports\"),
    siteUrl: v.string(),
    siteName: v.string(),
  },
  handler: async (ctx, args) => {
    const { exportId, siteUrl } = args;
    try {\n      const origin = new URL(siteUrl).origin;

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
        pageList.length < MAX_PAGES &&
        totalBytes < MAX_TOTAL_BYTES
      ) {\n        const pageUrl = queue.shift()!;
        const key = pageUrl.origin + pageUrl.pathname;
        if (visited.has(key)) continue;
        visited.add(key);

        let pageResponse: Response;
        try {\n          pageResponse = await fetchWithTimeout(pageUrl.toString());\n        } catch {\n          continue;\n        }\n        if (!pageResponse.ok) continue;

        const contentType = pageResponse.headers.get(\"content-type\") ?? \"\";
        if (!contentType.includes(\"text/html\")) continue;

        const html = await pageResponse.text();
        const bytes = encoder.encode(html);
        const archivePath = archivePathForPage(pageUrl);
        if (!files[archivePath]) {\n          files[archivePath] = bytes;
          pageList.push(archivePath);
          pageUrls.set(archivePath, pageUrl);
          totalBytes += bytes.byteLength;\n        }

        const assetRefs = [\n          ...collectReferences(html, pageUrl),
          // Framer declares fonts and background images inside inline styles.\n          ...collectCssUrls(html, pageUrl),\n        ];

        for (const ref of assetRefs) {\n          const ext = extensionOf(ref);\n          if (ext === \"\" || ext === \"html\" || ext === \"htm\") {\n            // Only walk pages that live on the same site.\n            if (ref.origin !== origin) continue;\n            if (queue.length + pageList.length < MAX_PAGES * 3) {\n              queue.push(ref);\n            }\n          } else if (ASSET_EXTENSIONS.has(ext)) {\n            // Assets may live on Framer's CDNs, so an origin check is not enough.\n            if (!isAllowedAssetHost(ref, origin)) continue;\n            if (pendingAssets.size < MAX_ASSETS) {\n              const assetPath = archivePathForAsset(ref);\n              if (!pendingAssets.has(assetPath) && !files[assetPath]) {\n                pendingAssets.set(assetPath, ref.toString());\n              }\n            }\n          }\n        }\n      }

      // 2. Fetch every discovered asset. Stylesheets are scanned for the fonts\n      //    and images they reference, which are added to the queue as we go.\n      const assetQueue = [...pendingAssets.entries()].map(\n        ([archivePath, sourceUrl]) => ({ archivePath, sourceUrl }),\n      );\n      const seenAssetPaths = new Set(assetQueue.map((a) => a.archivePath));

      for (let i = 0; i < assetQueue.length; i++) {\n        if (totalBytes >= MAX_TOTAL_BYTES) break;\n        if (i >= MAX_ASSETS) break;\n        const { archivePath, sourceUrl } = assetQueue[i];\n        if (files[archivePath]) continue;\n        try {\n          const response = await fetchWithTimeout(sourceUrl);\n          if (!response.ok) continue;\n          const buffer = await response.arrayBuffer();\n          if (buffer.byteLength > MAX_FILE_BYTES) continue;\n          const bytes = new Uint8Array(buffer);\n          files[archivePath] = bytes;\n          totalBytes += bytes.byteLength;

          // Follow references inside fetched code: stylesheets point at fonts\n          // and images, and modules import the siblings they need.\n          const cleanUrl = sourceUrl.split(\"?\")[0];\n          const isScript = /\\.(?:mjs|cjs|js)$/.test(cleanUrl);\n          if (cleanUrl.endsWith(\".css\") || isScript) {\n            const text = new TextDecoder().decode(bytes);\n            const nested = isScript\n              ? collectModuleUrls(text, new URL(sourceUrl))\n              : collectCssUrls(text, new URL(sourceUrl));\n            for (const ref of nested) {\n              const ext = extensionOf(ref);\n              if (!ASSET_EXTENSIONS.has(ext)) continue;\n              if (!isAllowedAssetHost(ref, origin)) continue;\n              const nextPath = archivePathForAsset(ref);\n              if (seenAssetPaths.has(nextPath) || files[nextPath]) continue;\n              seenAssetPaths.add(nextPath);\n              assetQueue.push({ archivePath: nextPath, sourceUrl: ref.toString() });\n            }\n          }\n        } catch {\n          // A single unavailable asset should not fail the whole export.\n        }\n      }

      const writtenAssets = assetQueue\n        .map((a) => a.archivePath)\n        .filter((path) => files[path] !== undefined);

      // 3. Point each page at the files we captured so the archive is portable.\n      const capturedByUrl = new Map<string, string>();\n      for (const asset of assetQueue) {\n        if (files[asset.archivePath]) {\n          capturedByUrl.set(asset.sourceUrl, asset.archivePath);\n        }\n      }\n      const decoder = new TextDecoder();\n      let referenceCount = 0;\n      let unresolvedCount = 0;\n      for (const pagePath of pageList) {\n        const pageUrl = pageUrls.get(pagePath);\n        if (!pageUrl) continue;\n        const original = decoder.decode(files[pagePath]);\n        const rewritten = rewriteAssetUrls(\n          original,\n          pageUrl,\n          pagePath,\n          capturedByUrl,\n        );\n        const completeness = measureCompleteness(rewritten);\n        referenceCount += completeness.local;\n        unresolvedCount += completeness.remote;\n        files[pagePath] = encoder.encode(rewritten);\n      }

      // Rewriting can shave a few bytes off the pages; recount for an exact size.\n      totalBytes = Object.values(files).reduce(\n        (sum, bytes) => sum + bytes.byteLength,\n        0,\n      );

      if (pageList.length === 0) {\n        throw new Error(\n          \"No pages could be read from that address. Check that the site is published and publicly reachable.\",\n        );\n      }

      // 4. Pack everything into a ZIP.\n      const zipped = zipSync(files, { level: 6 });\n      const blob = new Blob([zipped], { type: \"application/zip\" });\n      const storageId = await ctx.storage.store(blob);

      const summary = `${pageList.length} ${pageList.length === 1 ? \"page\" : \"pages\"} · ${writtenAssets.length} ${writtenAssets.length === 1 ? \"asset\" : \"assets\"} · ${formatBytes(totalBytes)}`;

      // Determine whether this account is a free (anonymous/guest) user. In\n      // this app every authenticated user is a guest, so the archive is stored\n      // only briefly for everyone and cleared on a short timer.\n      const authId = await getAuthUserId(ctx);\n      const isFreeUser = authId === null;\n\n      await ctx.runMutation(internal.exports.finalizeExport, {\n        exportId,\n        storageId,\n        pages: pageList,\n        assets: writtenAssets,\n        totalBytes,\n        fileCount: pageList.length + writtenAssets.length,\n        referenceCount,\n        unresolvedCount,\n        summary,\n      });

      // For free users, delete the stored archive after a short download window\n      // so nothing persists on the account long-term. Paid users keep it stored.\n      if (isFreeUser) {\n        await ctx.scheduler.runAfter(\n          3600,\n          internal.exports.reclaimFreeStorage,\n          { exportId, userId: String(authId) },\n        );\n      }\n    } catch (error) {\n      const message =\n        error instanceof Error\n          ? error.message\n          : \"The export could not be completed.\";\n      await ctx.runMutation(internal.exports.failExport, {\n        exportId,\n        error: message,\n      });\n    }\n  },\n});
