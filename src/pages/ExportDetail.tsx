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
  ShieldCheck,
} from "lucide-react";
import { motion } from "framer-motion";
import { SquareLoader } from "@/components/ui/square-loader";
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
        <div className="flex items-center justify-center py-24 text-canvas-faint">
          <SquareLoader className="h-[24px] w-[24px]" />
        </div>
      </AppShell>
    );
  }

  if (record === null) {
    return (
      <AppShell>
        <div className="rounded-[20px] border border-panel-border bg-panel p-12 text-center">
          <p className="font-display text-[24px] font-medium">
            Export not found
          </p>
          <p className="mx-auto mt-2 max-w-sm text-[15px] text-canvas-muted">
            This export does not exist, or it belongs to another account.
          </p>
          <Button
            asChild
            className="mt-6 h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90!"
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
        className="inline-flex items-center gap-1.5 text-[13px] text-canvas-muted transition-colors hover:text-canvas-foreground"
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
            <p className="text-[13px] font-medium text-measure-soft">
              Export detail
            </p>
            <h1 className="mt-4 truncate font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
              {record.siteName}
            </h1>
            <a
              href={record.siteUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-canvas-faint transition-colors hover:text-canvas-foreground"
            >
              {record.siteUrl}
              <ExternalLink className="size-3.5" />
            </a>
          </div>
          <Badge
            variant="outline"
            className="self-start rounded-full border-canvas-foreground/20! bg-transparent! font-medium capitalize text-canvas-foreground!"
          >
            {record.status}
          </Badge>
        </div>

        {/* Status panel */}
        <div className="mt-9 rounded-[20px] border border-panel-border bg-panel p-6">
          {record.status === "failed" ? (
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-info-red" />
              <div>
                <p className="font-medium">This export failed</p>
                <p className="mt-1 text-[15px] leading-[1.55] text-canvas-muted">
                  {record.error ?? "The site could not be read."}
                </p>
              </div>
            </div>
          ) : isReady ? (
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-frame" />
                <div>
                  <p className="font-medium">Your archive is ready</p>
                  <p className="mt-1 text-[15px] leading-[1.55] text-canvas-muted">
                    {record.summary}
                  </p>
                </div>
              </div>
              {downloadUrl ? (
                <Button
                  asChild
                  className="h-11 shrink-0 cursor-pointer rounded-full bg-canvas-foreground! px-4 text-[15px] font-medium text-canvas! hover:opacity-90!"
                >
                  <a
                    href={downloadUrl}
                    download={`${record.siteName}.zip`}
                    onClick={handleDownload}
                  >
                    <Download className="mr-2 size-4" />
                    Download ZIP
                  </a>
                </Button>
              ) : (
                <span className="text-[13px] text-canvas-faint">
                  Preparing download link…
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3">
              <SquareLoader className="mt-0.5 shrink-0 h-[18px] w-[18px] text-canvas-faint" />
              <div>
                <p className="font-medium">Building your export</p>
                <p className="mt-1 text-[15px] leading-[1.55] text-canvas-muted">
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
              className="rounded-[10px] border border-panel-border bg-panel p-6"
            >
              <p className="text-[13px] text-canvas-faint">{stat.label}</p>
              <p className="mt-2 font-display text-[28px] font-bold tracking-[-0.02em]">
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
            className="mt-4 rounded-[20px] border border-panel-border bg-panel p-6"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-measure-soft" />
                <div>
                  <p className="font-medium">Verified completeness</p>
                  <p className="mt-1 text-[15px] leading-[1.55] text-canvas-muted">
                    Every asset reference across your pages was checked against
                    the files stored in this archive.
                  </p>
                </div>
              </div>
              <Badge
                variant="outline"
                className="self-start whitespace-nowrap rounded-full border-canvas-foreground/20! bg-transparent! font-medium text-canvas-foreground!"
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
                  className="rounded-[10px] border border-panel-border bg-canvas p-4"
                >
                  <div className="flex items-center gap-1.5">
                    <Link2 className="size-3.5 text-canvas-faint" />
                    <span className="text-[13px] text-canvas-faint">
                      {metric.label}
                    </span>
                  </div>
                  <p className="mt-2 font-display text-[28px] font-bold leading-none tracking-[-0.02em]">
                    {metric.value}
                  </p>
                  <p className="mt-2 text-[13px] text-canvas-faint">
                    {metric.hint}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* File lists */}
        <div className="mt-16 grid gap-10 md:grid-cols-2">
          {[
            { title: "Pages", items: pages, scroll: false },
            { title: "Assets", items: assets, scroll: true },
          ].map((list) => (
            <div key={list.title}>
              <div className="flex items-center gap-2">
                <FileArchive
                  className="size-4 text-canvas-faint"
                  strokeWidth={1.5}
                />
                <h2 className="font-display text-[24px] font-medium">
                  {list.title}
                </h2>
                <span className="text-[13px] text-canvas-faint">
                  {list.items.length}
                </span>
              </div>
              <div className="mt-4 h-px bg-panel-border" />
              {list.items.length === 0 ? (
                <p className="py-6 text-[15px] text-canvas-muted">
                  No {list.title.toLowerCase()} recorded yet.
                </p>
              ) : (
                <ul
                  className={`mt-2 font-mono text-[13px] leading-7 text-canvas-muted ${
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