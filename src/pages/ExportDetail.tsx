import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { LogoDropdown } from "@/components/LogoDropdown";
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
import { toast } from "sonner";

export default function ExportDetail() {
  const { exportId } = useParams<{ exportId: string }>();
  const id = exportId as Id<"exports"> | undefined;

  const record = useQuery(api.exports.getExport, id ? { exportId: id } : "skip");
  const downloadUrl = useQuery(
    api.exports.getDownloadUrl,
    id ? { exportId: id } : "skip",
  );
  const markDownloaded = useMutation(api.exports.markDownloaded);

  const pages = useMemo(
    () => (record ? parseList(record.pages) : []),
    [record],
  );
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/70">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <LogoDropdown />
            <span className="text-sm font-semibold tracking-tight">
              Framer Export
            </span>
          </div>
          <Link
            to="/export"
            className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            All exports
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-12">
        {record === undefined ? (
          <div className="flex items-center justify-center py-24 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : record === null ? (
          <div className="rounded-xl border border-dashed border-border/70 p-12 text-center">
            <p className="text-sm font-medium">Export not found</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
              This export does not exist, or it belongs to another account.
            </p>
            <Button asChild variant="outline" className="mt-6 cursor-pointer">
              <Link to="/export">Back to your exports</Link>
            </Button>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">
                  Export detail
                </p>
                <h1 className="mt-2 truncate text-3xl font-bold tracking-tight">
                  {record.siteName}
                </h1>
                <a
                  href={record.siteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {record.siteUrl}
                  <ExternalLink className="size-3.5" />
                </a>
              </div>
              <Badge variant="outline" className="self-start font-normal">
                {record.status}
              </Badge>
            </div>

            {/* Status panel */}
            <div className="mt-8 rounded-xl border border-border/70 p-6">
              {record.status === "failed" ? (
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 size-5 text-destructive" />
                  <div>
                    <p className="text-sm font-medium">This export failed</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {record.error ?? "The site could not be read."}
                    </p>
                  </div>
                </div>
              ) : record.status === "ready" || record.status === "downloaded" ? (
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 size-5 text-foreground" />
                    <div>
                      <p className="text-sm font-medium">Your archive is ready</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {record.summary}
                      </p>
                    </div>
                  </div>
                  {downloadUrl ? (
                    <Button asChild className="cursor-pointer gap-2">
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
                    <span className="text-sm text-muted-foreground">
                      Preparing download link…
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <Loader2 className="mt-0.5 size-5 animate-spin text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">Building your export</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Gathering pages, styles, scripts, and media. This updates
                      automatically.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Stats */}
            <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 sm:grid-cols-3">
              {[
                { label: "Pages", value: pages.length },
                { label: "Assets", value: assets.length },
                { label: "Total size", value: formatBytes(record.totalBytes) },
              ].map((stat) => (
                <div key={stat.label} className="bg-background p-6">
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className="mt-2 text-2xl font-bold tracking-tight">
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
                className="mt-4 rounded-xl border border-border/70 p-6"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <ShieldCheck
                      className={`mt-0.5 size-5 ${
                        (record.unresolvedCount ?? 0) === 0
                          ? "text-foreground"
                          : "text-muted-foreground"
                      }`}
                    />
                    <div>
                      <p className="text-sm font-medium">
                        Verified completeness
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Every asset reference across your pages was checked
                        against the files stored in this archive.
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className="self-start whitespace-nowrap font-normal"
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
                      className="rounded-lg border border-border/70 p-4"
                    >
                      <div className="flex items-center gap-1.5">
                        <Link2 className="size-3.5 text-muted-foreground" />
                        <span className="text-xs text-muted-foreground">
                          {metric.label}
                        </span>
                      </div>
                      <p className="mt-2 text-2xl font-bold tracking-tight">
                        {metric.value}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {metric.hint}
                      </p>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* File lists */}
            <div className="mt-10 grid gap-10 md:grid-cols-2">
              <div>
                <div className="flex items-center gap-2">
                  <FileArchive className="size-4 text-muted-foreground" strokeWidth={1.5} />
                  <h2 className="text-sm font-semibold tracking-tight">Pages</h2>
                  <span className="text-xs text-muted-foreground">
                    {pages.length}
                  </span>
                </div>
                <Separator className="mt-4" />
                {pages.length === 0 ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    No pages recorded yet.
                  </p>
                ) : (
                  <ul className="mt-2 font-mono text-xs leading-7 text-muted-foreground">
                    {pages.map((page) => (
                      <li key={page} className="truncate">
                        {page}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <FileArchive className="size-4 text-muted-foreground" strokeWidth={1.5} />
                  <h2 className="text-sm font-semibold tracking-tight">Assets</h2>
                  <span className="text-xs text-muted-foreground">
                    {assets.length}
                  </span>
                </div>
                <Separator className="mt-4" />
                {assets.length === 0 ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    No assets recorded yet.
                  </p>
                ) : (
                  <ul className="mt-2 max-h-96 overflow-auto font-mono text-xs leading-7 text-muted-foreground">
                    {assets.map((asset) => (
                      <li key={asset} className="truncate">
                        {asset}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
}
