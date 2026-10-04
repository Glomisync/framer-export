"use node";

import { zipSync } from "fflate";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";

/**
 * VERSION 1: export a whole multi-page Framer site as a direct download.
 *
 * The action fetches the published site, walks its same-origin pages, gathers
 * the assets those pages reference (CSS, JS, images, fonts, media), and packs
 * everything into a ZIP. The archive is stored in Convex file storage and the
 * export row is pointed at it, so the user downloads the exact files the live
 * site serves.
 */

// ---- Limits --------------------------------------------------------------

const MAX_PAGES = 25;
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

// ---- Helpers -------------------------------------------------------------

/** Fetch with a timeout so a slow host cannot stall the whole export. */
async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "FramerExportBot/1.0 (+site-exporter)" },
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Every `href` or `src` value found in an HTML document. */
function collectReferences(html: string, base: URL): URL[] {
  const found: URL[] = [];
  const attrPattern = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(html)) !== null) {
    const value = match[1].trim();
    if (
      !value ||
      value.startsWith("data:") ||
      value.startsWith("blob:") ||
      value.startsWith("#") ||
      value.startsWith("mailto:") ||
      value.startsWith("tel:") ||
      value.startsWith("javascript:")
    ) {
      continue;
    }
    try {
      const resolved = new URL(value, base);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        found.push(resolved);
      }
    } catch {
      // Ignore values that are not valid URLs.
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

/** Turn an asset URL into a stable path inside the archive. */
function archivePathForAsset(url: URL): string {
  const path = url.pathname.replace(/^\/+/, "");
  if (!path) return "assets/asset";
  return `assets/${path}`;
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
  },
  handler: async (ctx, args) => {
    const { exportId, siteUrl } = args;
    try {
      const origin = new URL(siteUrl).origin;

      const files: Record<string, Uint8Array> = {};
      const pageList: string[] = [];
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
          totalBytes += bytes.byteLength;
        }

        for (const ref of collectReferences(html, pageUrl)) {
          if (ref.origin !== origin) continue;
          const ext = extensionOf(ref);
          if (ext === "" || ext === "html" || ext === "htm") {
            if (queue.length + pageList.length < MAX_PAGES * 3) {
              queue.push(ref);
            }
          } else if (ASSET_EXTENSIONS.has(ext)) {
            if (pendingAssets.size < MAX_ASSETS) {
              const assetPath = archivePathForAsset(ref);
              if (!pendingAssets.has(assetPath) && !files[assetPath]) {
                pendingAssets.set(assetPath, ref.toString());
              }
            }
          }
        }
      }

      // 2. Fetch every discovered asset.
      for (const [assetPath, sourceUrl] of pendingAssets.entries()) {
        if (files[assetPath]) continue;
        if (totalBytes >= MAX_TOTAL_BYTES) break;
        try {
          const response = await fetchWithTimeout(sourceUrl);
          if (!response.ok) continue;
          const buffer = await response.arrayBuffer();
          if (buffer.byteLength > MAX_FILE_BYTES) continue;
          const bytes = new Uint8Array(buffer);
          files[assetPath] = bytes;
          totalBytes += bytes.byteLength;
        } catch {
          // A single unavailable asset should not fail the whole export.
        }
      }

      const writtenAssets = [...pendingAssets.keys()].filter(
        (path) => files[path] !== undefined,
      );

      if (pageList.length === 0) {
        throw new Error(
          "No pages could be read from that address. Check that the site is published and publicly reachable.",
        );
      }

      // 3. Pack everything into a ZIP.
      const zipped = zipSync(files, { level: 6 });
      const blob = new Blob([zipped], { type: "application/zip" });
      const storageId = await ctx.storage.store(blob);

      const summary = `${pageList.length} ${pageList.length === 1 ? "page" : "pages"} · ${writtenAssets.length} ${writtenAssets.length === 1 ? "asset" : "assets"} · ${formatBytes(totalBytes)}`;

      await ctx.runMutation(internal.exports.finalizeExport, {
        exportId,
        storageId,
        pages: pageList,
        assets: writtenAssets,
        totalBytes,
        fileCount: pageList.length + writtenAssets.length,
        summary,
      });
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
