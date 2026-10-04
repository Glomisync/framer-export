import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatBytes, parseList } from "@/lib/export-format";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileArchive,
  Link2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { motion } from "framer-motion";
import { useMemo } from "react";
import { Link, useParams } from "react-router";

export default function ExportDetail() {
  const { exportId } = useParams<{ exportId: string }>();
  const id = exportId as Id<"exports"> | undefined;

  const record = useQuery(api.exports.getExport, id ? { exportId: id } : "skip");
  const downloadUrl = useQuery(
    api.exports.getDownloadUrl,
    id ? { exportId: id } : "skip",
  );
  const markDownloaded = useMutation(api.exports.markDownloaded);

  const pages = useMemo(() => (record ? parseList(record.pages) : []), [record]);
  const assets = useMemo(
    () => (record ? parseList(record.assets) : []),
    [record],
  );

  const handleDownload = async () => {
    if (!id) return;
    try {
      await markDownloaded({ exportId: id });
    } catch {
      // Recording the download is best-effort; the archive still downloads.
    }
  };

  if (record === undefined) {
    return (
      <AppShell>
        <div className="flex items-center justify-center py-24 text-ink/40">
          <Loader2 className="size-5 animate-spin" />
        </div>
      </AppShell>
    );
  }

  if (record === null) {
    return (
      <AppShell>
        <div className="rounded-xl border border-dashed border-ink/20 p-12 text-center">
          <p className="font-display text-lg font-semibold">Export not found</p>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-ink/60">
            This export does not exist, or it belongs to another account.
          </p>
          <Button
            asChild
            className="mt-6 cursor-pointer rounded-full bg-ink! px-6 text-cream! hover:bg-ink-soft!"
          >
            <Link to="/export">Back to your exports</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  const isReady = record.status === "ready" || record.status === "downloaded";

  return (
    <AppShell>
      <Link
        to="/export"
        className="inline-flex items-center gap-1.5 text-sm text-ink/60 transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3.5" />
        All exports
      </Link>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mt-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
              Export detail
            </p>
            <h1 className="mt-3 truncate font-display text-[34px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">
              {record.siteName}
            </h1>
            <a
              href={record.siteUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-sm text-ink/60 transition-colors hover:text-ink"
            >
              {record.siteUrl}
              <ExternalLink className="size-3.5" />
            </a>
          </div>
          <Badge
            variant="outline"
            className="self-start rounded-full border-ink/20! bg-transparent! font-medium capitalize text-ink!"
          >
            {record.status}
          </Badge>
        </div>

        {/* Status panel */}
        <div className="mt-8 rounded-xl border border-ink/12 bg-paper p-6">
          {record.status === "failed" ? (
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-5" />
              <div>
                <p className="font-medium">This export failed</p>
                <p className="mt-1 text-[15px] leading-[1.55] text-ink/70">
                  {record.error ?? "The site could not be read."}
                </p>
              </div>
            </div>
          ) : isReady ? (
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-5" />
                <div>
                  <p className="font-medium">Your archive is ready</p>
                  <p className="mt-1 text-[15px] leading-[1.55] text-ink/70">
                    {record.summary}
                  </p>
                </div>
              </div>
              {downloadUrl ? (
                <Button
                  asChild
                  className="h-11 cursor-pointer gap-2 rounded-full bg-ink! px-6 text-cream! hover:bg-ink-soft!"
                >
                  <a
                    href={downloadUrl}
                    download={`${record.siteName}.zip`}
                    onClick={handleDownload}
                  >
                    <Download className="size-4" />
                    Download ZIP
                  </a>
                </Button>
              ) : (
                <span className="text-sm text-ink/60">
                  Preparing download link…
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <Loader2 className="mt-0.5 size-5 animate-spin text-ink/60" />
              <div>
                <p className="font-medium">Building your export</p>
                <p className="mt-1 text-[15px] leading-[1.55] text-ink/70">
                  Gathering pages, styles, scripts, and media. This updates
                  automatically.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Stats */}
        <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
          {[
            { label: "Pages", value: pages.length },
            { label: "Assets", value: assets.length },
            { label: "Total size", value: formatBytes(record.totalBytes) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-ink/12 bg-paper p-6"
            >
              <p className="text-sm text-ink/50">{stat.label}</p>
              <p className="mt-2 font-display text-[28px] font-bold tracking-tight">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Completeness report */}
        {record.referenceCount !== undefined && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="mt-4 rounded-xl border border-ink/12 bg-paper p-6"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 size-5" />
                <div>
                  <p className="font-medium">Verified completeness</p>
                  <p className="mt-1 text-[15px] leading-[1.55] text-ink/70">
                    Every asset reference across your pages was checked against
                    the files stored in this archive.
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className="self-start whitespace-nowrap rounded-full border-ink/20! bg-transparent! font-medium text-ink!"
              >
                {(record.unresolvedCount ?? 0) === 0
                  ? "Fully self-contained"
                  : `${record.unresolvedCount} unresolved`}
              </Badge>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                {
                  label: "Files stored",
                  value: record.fileCount,
                  hint: "pages, scripts, images, fonts",
                },
                {
                  label: "References resolved",
                  value: record.referenceCount,
                  hint: "rewritten to files in this archive",
                },
                {
                  label: "Still pointing live",
                  value: record.unresolvedCount ?? 0,
                  hint: "could not be downloaded",
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-lg border border-ink/12 bg-cream p-4"
                >
                  <div className="flex items-center gap-1.5">
                    <Link2 className="size-3.5 text-ink/50" />
                    <span className="text-xs text-ink/50">{metric.label}</span>
                  </div>
                  <p className="mt-2 font-display text-[28px] font-bold leading-none tracking-tight">
                    {metric.value}
                  </p>
                  <p className="mt-2 text-xs text-ink/50">{metric.hint}</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* File lists */}
        <div className="mt-10 grid gap-10 md:grid-cols-2">
          {[
            { title: "Pages", items: pages, scroll: false },
            { title: "Assets", items: assets, scroll: true },
          ].map((list) => (
            <div key={list.title}>
              <div className="flex items-center gap-2">
                <FileArchive className="size-4 text-ink/50" strokeWidth={1.5} />
                <h2 className="font-display text-lg font-semibold tracking-tight">
                  {list.title}
                </h2>
                <span className="text-sm text-ink/50">{list.items.length}</span>
              </div>
              <div className="mt-4 h-px bg-ink/12" />
              {list.items.length === 0 ? (
                <p className="py-6 text-sm text-ink/55">
                  No {list.title.toLowerCase()} recorded yet.
                </p>
              ) : (
                <ul
                  className={`mt-2 font-mono text-xs leading-7 text-ink/60 ${
                    list.scroll ? "max-h-96 overflow-auto" : ""
                  }`}
                >
                  {list.items.map((item) => (
                    <li key={item} className="truncate">
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </motion.div>
    </AppShell>
  );
}