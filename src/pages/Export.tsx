import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@/hooks/use-auth";
import { formatBytes, parseList } from "@/lib/export-format";
import {
  EXPORT_STARTS_FREE,
  EXPORT_STARTS_PER_SITE,
  EXPORT_STARTS_PRO,
  MAX_CONCURRENT_BUILDS_FREE,
  MAX_CONCURRENT_BUILDS_PRO,
  SITE_CHECKS,
  describeWindow,
  summarizeWindow,
} from "@/convex/rateRules";
import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { format, formatDistanceToNow } from "date-fns";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileText,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SquareLoader } from "@/components/ui/square-loader";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

const STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  building: "Building",
  ready: "Ready",
  failed: "Failed",
  downloaded: "Downloaded",
};

/** What the last site check found, straight from the Convex action. */
type Inspection = FunctionReturnType<typeof api.verifySite.inspectSite>;

/**
 * What an export pulls down.
 *
 * "full" walks every page linked from the submitted address. "single" captures
 * that address — and only that address — as one page.
 */
type ExportMode = "full" | "single";

/** A destructive action waiting on the user's confirmation. */
type Confirmation =
  | { kind: "export"; id: Id<"exports">; siteName: string }
  | { kind: "unverify"; origin: string; siteName: string };

function StatusBadge({ status }: { status: string }) {
  if (status === "downloaded") {
    return (
      <Badge className="rounded-full bg-frame/15 font-medium text-frame">
        {STATUS_LABELS[status]}
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge className="rounded-full bg-info-red/15 font-medium text-info-red">
        Failed
      </Badge>
    );
  }
  if (status === "ready") {
    return (
      <Badge
        variant="outline"
        className="rounded-full border-canvas-foreground/20! bg-transparent! font-medium text-canvas-foreground!"
      >
        Ready
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="gap-1 rounded-full border-canvas-foreground/20! bg-transparent! font-medium text-canvas-muted!"
    >
      <Loader2 className="size-3 animate-spin" />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

/** One labelled figure in the overview strip. */
function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
}) {
  return (
    <div className="rounded-[16px] border border-panel-border bg-panel p-4 shadow-panel transition-colors duration-200 hover:border-canvas-foreground/15">
      <div className="flex items-center gap-2 text-canvas-faint">
        <Icon className="size-3.5" />
        <p className="text-[13px]">{label}</p>
      </div>
      <p className="mt-3 font-display text-[28px] font-medium leading-none tracking-[-0.02em] tabular-nums">
        {value}
      </p>
    </div>
  );
}

/** One "label — value" line in a site-detection report. */
function Detected({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-32 shrink-0 text-canvas-faint">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-canvas-muted">{value}</dd>
    </div>
  );
}

/** The publishing code, with a copy button. */
function VerificationCode({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy failed — select the code and copy it manually.");
    }
  };

  return (
    <div className="mt-4 flex items-center gap-2 rounded-[12px] border border-panel-border bg-canvas p-2 pl-4">
      <code className="min-w-0 flex-1 truncate font-mono text-[15px] tracking-[0.06em] text-canvas-foreground">
        {token}
      </code>
      <Button
        type="button"
        variant="ghost"
        onClick={handleCopy}
        className="h-9 shrink-0 cursor-pointer rounded-full px-3 text-[13px] text-canvas-muted! hover:bg-pill hover:text-canvas-foreground!"
      >
        {copied ? (
          <CheckCircle2 className="mr-1.5 size-4 text-frame" />
        ) : (
          <Copy className="mr-1.5 size-4" />
        )}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

/** A rate window, in words: "today", "this hour", "in the last 10 minutes". */
function windowPhrase(windowMs: number): string {
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  if (windowMs >= DAY && windowMs < 2 * DAY) return "today";
  if (windowMs >= HOUR && windowMs < HOUR * 1.5) return "this hour";
  return `in the last ${describeWindow(windowMs)}`;
}

/** "Resets in 42 minutes" for a moment still inside the current window. */
function resetLabel(at: number): string {
  return `Resets in ${formatDistanceToNow(at, { addSuffix: false })}`;
}

/** "my-studio.framer.website", so a site row is named the way it was pasted. */
function hostLabel(origin: string): string {
  try {
    return new URL(origin).hostname.replace(/^www\./, "");
  } catch {
    return origin;
  }
}

/** One allowance line: what is left, and when the number next moves. */
interface AllowanceRow {
  key: string;
  label: string;
  value: string;
  /** When the count next changes ("Resets March 1", "Resets in 42 minutes"). */
  reset?: string;
  /** Nothing is left of this allowance. */
  empty?: boolean;
  /** The value is not a count, because the plan is not capped here. */
  unlimited?: boolean;
}

/**
 * Every limit the server enforces, shown before it is enforced.
 *
 * The events come from Convex, but the arithmetic runs here against a clock
 * that ticks once a minute: time passing changes no rows, so a summary
 * computed on the server would sit frozen and keep saying "resets in 42
 * minutes" all afternoon. Nothing here decides anything — the server still
 * refuses at the moment of the request; this only says it is coming.
 */
export function AllowancePanel({
  plan,
  limits,
  building,
}: {
  plan: FunctionReturnType<typeof api.exports.myPlan>;
  limits: NonNullable<FunctionReturnType<typeof api.rateLimits.myLimits>>;
  building: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // "pro" covers both paid tiers — the subscription and the one-time
  // Lifetime purchase — since they carry the same export allowances.
  const pro = plan.plan === "pro" || plan.plan === "lifetime";
  const monthly = plan.monthly;
  const resetsOn = format(new Date(monthly.resetsAt), "MMMM d");

  const rows: AllowanceRow[] = [];

  if (pro) {
    rows.push({
      key: "month",
      label: "Monthly exports",
      value: "Unlimited",
      unlimited: true,
    });
  } else {
    const left = Math.max(monthly.limit - monthly.used, 0);
    const fullLeft = Math.max(monthly.fullSiteLimit - monthly.fullSiteUsed, 0);
    rows.push({
      key: "month",
      label: "Exports this month",
      value: `${left} of ${monthly.limit} left`,
      reset: `Resets ${resetsOn}`,
      empty: left === 0,
    });
    rows.push({
      key: "full-site",
      label: "Full-site runs",
      value: `${fullLeft} of ${monthly.fullSiteLimit} left`,
      reset: `Resets ${resetsOn}`,
      empty: fullLeft === 0,
    });
  }

  for (const rule of SITE_CHECKS) {
    const usage = summarizeWindow(limits.siteChecks, rule, now);
    rows.push({
      key: `site-checks:${rule.windowMs}`,
      label: "Site checks",
      value: `${usage.remaining} of ${usage.limit} left ${windowPhrase(rule.windowMs)}`,
      reset: usage.resetsAt === null ? undefined : resetLabel(usage.resetsAt),
      empty: usage.remaining === 0,
    });
  }

  const startRules = pro ? EXPORT_STARTS_PRO : EXPORT_STARTS_FREE;
  for (const rule of startRules) {
    const usage = summarizeWindow(limits.exportStarts, rule, now);
    rows.push({
      key: `export-starts:${rule.windowMs}`,
      label: "Export starts",
      value: `${usage.remaining} of ${usage.limit} left ${windowPhrase(rule.windowMs)}`,
      reset: usage.resetsAt === null ? undefined : resetLabel(usage.resetsAt),
      empty: usage.remaining === 0,
    });
  }

  // A site's own counter only gets a row once something has been spent on it,
  // so a fresh account is not buried under one row per verified site saying
  // that nothing has happened.
  if (!pro) {
    for (const site of limits.sites) {
      for (const rule of EXPORT_STARTS_PER_SITE) {
        const usage = summarizeWindow(site.events, rule, now);
        if (usage.used === 0) continue;
        rows.push({
          key: `site:${site.origin}`,
          label: `Exports of ${hostLabel(site.origin)}`,
          value: `${usage.remaining} of ${usage.limit} left ${windowPhrase(rule.windowMs)}`,
          reset: usage.resetsAt === null ? undefined : resetLabel(usage.resetsAt),
          empty: usage.remaining === 0,
        });
      }
    }
  }

  if (building > 0) {
    rows.push({
      key: "builds",
      label: "Build slots",
      value: `${building} of ${
        pro ? MAX_CONCURRENT_BUILDS_PRO : MAX_CONCURRENT_BUILDS_FREE
      } in use`,
    });
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.06 }}
      aria-label="Your allowance"
      className="mt-6 rounded-[20px] border border-panel-border bg-panel p-4 shadow-panel sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-[17px] font-medium">
          Your allowance
        </h2>
        <p className="text-[13px] text-canvas-faint">
          {pro
            ? "Pro \u00b7 no monthly limits"
            : `Monthly allowances reset ${resetsOn}`}
        </p>
      </div>
      <div className="mt-1 divide-y divide-panel-border">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
          >
            <p className="min-w-0 text-[14px] text-canvas-muted">{row.label}</p>
            <div className="flex items-baseline gap-3 tabular-nums">
              <p
                className={`text-[14px] font-medium ${
                  row.empty
                    ? "text-info-red"
                    : row.unlimited
                      ? "text-frame"
                      : "text-canvas-foreground"
                }`}
              >
                {row.value}
              </p>
              {row.reset && (
                <p className="text-[13px] text-canvas-faint">{row.reset}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </motion.section>
  );
}

export default function Export() {
  const { user } = useAuth();
  const exports = useQuery(api.exports.listExports, {});
  const plan = useQuery(api.exports.myPlan, {});
  const verified = useQuery(api.siteVerifications.myVerifiedSites, {});
  const inspectSite = useAction(api.verifySite.inspectSite);
  const verifySiteOwnership = useAction(api.verifySite.verifySiteOwnership);
  const createExport = useMutation(api.exports.createExport);
  const deleteExport = useMutation(api.exports.deleteExport);
  const removeVerification = useMutation(
    api.siteVerifications.removeVerification,
  );
  const [siteUrl, setSiteUrl] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [result, setResult] = useState<Inspection | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [working, setWorking] = useState(false);
  const [mode, setMode] = useState<ExportMode>("full");

  /**
   * Which per-site counters to include: every verified site plus whatever was
   * just checked, so the row that is about to matter is already on screen.
   */
  const origins = useMemo(() => {
    const set = new Set<string>();
    for (const site of verified ?? []) set.add(site.origin);
    if (result && "origin" in result) set.add(result.origin);
    return [...set];
  }, [verified, result]);
  const limits = useQuery(api.rateLimits.myLimits, { origins });

  const busy = inspecting || verifying || exporting;

  /**
   * Free accounts get a fixed number of exports each calendar month, only one
   * of which may be a full-site walk. Paid accounts (Pro subscription or the
   * one-time Lifetime purchase) are not limited. The server enforces the same
   * rules, so these flags only shape what the form offers.
   */
  const pro = plan?.plan === "pro" || plan?.plan === "lifetime";
  const monthly = plan?.monthly;
  const usedThisMonth = monthly?.used ?? 0;
  const monthlyLimit = monthly?.limit ?? 5;
  const remainingExports = Math.max(monthlyLimit - usedThisMonth, 0);
  const fullSiteLeft = Math.max(
    (monthly?.fullSiteLimit ?? 1) - (monthly?.fullSiteUsed ?? 0),
    0,
  );
  // While the plan query is still loading we let the form through; the mutation
  // is the real gate.
  const canExport = plan === undefined || pro || remainingExports > 0;
  const canFullSite = plan === undefined || pro || fullSiteLeft > 0;
  // A free account that has spent its one full-site run only gets single pages
  // for the rest of the month.
  const activeMode: ExportMode = canFullSite ? mode : "single";

  const resetsOn = monthly ? format(new Date(monthly.resetsAt), "MMMM d") : "";
  // Stay quiet until the real numbers arrive rather than showing placeholders.
  const modeHint =
    plan === undefined
      ? ""
      : pro
        ? "Pro \u00b7 no monthly limits."
        : !canExport
          ? `You have used all ${monthlyLimit} free exports for this month. Resets ${resetsOn}.`
          : canFullSite
            ? `Free \u00b7 ${remainingExports} of ${monthlyLimit} exports left this month \u00b7 1 full-site run available.`
            : `Free \u00b7 ${remainingExports} of ${monthlyLimit} exports left this month \u00b7 full-site already used, single pages only.`;

  /** Totals across everything in the account, derived from the history list. */
  const stats = useMemo(() => {
    const rows = exports ?? [];
    let pages = 0;
    let assets = 0;
    let bytes = 0;
    let building = 0;
    for (const row of rows) {
      pages += parseList(row.pages).length;
      assets += parseList(row.assets).length;
      bytes += row.totalBytes;
      if (row.status === "queued" || row.status === "building") building += 1;
    }
    return { exports: rows.length, pages, assets, bytes, building };
  }, [exports]);

  const statValue = (value: string) => (exports === undefined ? "—" : value);

  /** Step 1 — load the address and decide whether it is a Framer site. */
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = siteUrl.trim();
    if (!value || busy) return;

    setInspecting(true);
    setResult(null);
    setVerifyError(null);

    try {
      setResult(await inspectSite({ siteUrl: value }));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "We could not check that site.",
      );
    } finally {
      setInspecting(false);
    }
  };

  /** Start the build for a site we know this account owns. */
  const startExport = async (origin: string, siteName: string) => {
    setExporting(true);
    try {
      await createExport({ siteUrl: origin, mode: activeMode });
      setSiteUrl("");
      setResult(null);
      toast(
        activeMode === "single" ? "Single-page export started" : "Full-site export started",
        {
          description: `${siteName} is being gathered now.`,
        },
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The export could not be started.",
      );
    } finally {
      setExporting(false);
    }
  };

  /** Step 2 — crawl the live site for the published code. */
  const handleVerify = async () => {
    if (!result || result.kind !== "needs-verification" || busy) return;

    const { origin, siteName } = result;
    setVerifying(true);
    setVerifyError(null);

    try {
      const outcome = await verifySiteOwnership({ origin });

      if (outcome.verified) {
        toast("Site verified", {
          description: `${siteName} is yours — starting the export.`,
        });
        setResult(null);
        await startExport(origin, siteName);
      } else {
        setVerifyError(
          "We could not find your code on the site yet. Publish the page, then try again.",
        );
      }
    } catch (error) {
      setVerifyError(
        error instanceof Error ? error.message : "We could not verify that site.",
      );
    } finally {
      setVerifying(false);
    }
  };

  /** Run whichever destructive action is currently confirmed. */
  const handleConfirm = async () => {
    if (!confirm || working) return;
    setWorking(true);
    try {
      if (confirm.kind === "export") {
        await deleteExport({ exportId: confirm.id });
        toast("Export deleted", {
          description: `${confirm.siteName} and its stored archive were removed.`,
        });
      } else {
        await removeVerification({ origin: confirm.origin });
        toast("Verification removed", {
          description: `${confirm.siteName} will need verifying again before it can be exported.`,
        });
      }
      setConfirm(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "That change could not be saved.",
      );
    } finally {
      setWorking(false);
    }
  };

  return (
    <AppShell email={user?.email}>
      <PageHeader
        eyebrow="Dashboard"
        title="Your exports"
        description="Paste the address of a published Framer site. We collect its pages and assets and prepare a single archive you can download."
        meta={
          plan
            ? plan.plan === "pro"
              ? `Paid \u00b7 unlimited exports — ${plan.stored} of ${plan.storedLimit} ZIPs saved here`
              : plan.plan === "lifetime"
                ? "Lifetime \u00b7 unlimited exports — nothing kept on our servers"
                : `Free \u00b7 ${remainingExports} of ${monthlyLimit} exports left this month`
            : undefined
        }
      />

      {/* Overview */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.03 }}
        aria-label="Overview"
        className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <Stat label="Exports" value={statValue(String(stats.exports))} icon={Layers} />
        <Stat
          label="Pages captured"
          value={statValue(String(stats.pages))}
          icon={FileText}
        />
        <Stat
          label="Assets gathered"
          value={statValue(String(stats.assets))}
          icon={ImageIcon}
        />
        <Stat
          label="Data gathered"
          value={statValue(formatBytes(stats.bytes))}
          icon={HardDrive}
        />
      </motion.section>

      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={handleSubmit}
        className="mt-6 flex flex-col gap-3 rounded-[20px] border border-panel-border bg-panel p-4 shadow-panel sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex rounded-full border border-panel-border bg-canvas p-1">
            <button
              type="button"
              onClick={() => setMode("full")}
              disabled={busy || !canFullSite}
              aria-pressed={activeMode === "full"}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                activeMode === "full"
                  ? "bg-canvas-foreground text-canvas"
                  : "text-canvas-muted hover:text-canvas-foreground"
              }`}
            >
              <Layers className="size-3.5" />
              Full site
            </button>
            <button
              type="button"
              onClick={() => setMode("single")}
              disabled={busy}
              aria-pressed={activeMode === "single"}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                activeMode === "single"
                  ? "bg-canvas-foreground text-canvas"
                  : "text-canvas-muted hover:text-canvas-foreground"
              }`}
            >
              <FileText className="size-3.5" />
              Single page
            </button>
          </div>
          <p className="text-[13px] text-canvas-faint">{modeHint}</p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex flex-1 items-center gap-3 rounded-[12px] border border-panel-border bg-canvas p-1.5 transition-colors focus-within:border-canvas-foreground/25">
            <Globe className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-canvas-faint" />
            <Input
              value={siteUrl}
              onChange={(event) => setSiteUrl(event.target.value)}
              placeholder="my-studio.framer.website"
              className="h-11 rounded-[10px] border-panel-border! bg-canvas! pl-10 text-canvas-foreground! placeholder:text-canvas-faint! border-0!"
              disabled={busy}
              aria-label="Published Framer site address"
            />
            {inspecting && (
              <SquareLoader className="ml-auto shrink-0" />
            )}
          </div>
          <Button
            type="submit"
            disabled={busy}
            className="h-11 cursor-pointer rounded-full bg-canvas-foreground! px-4 text-[15px] font-medium text-canvas! hover:opacity-90!"
          >
            {inspecting ? (
              <SquareLoader className="h-[14px] w-[14px] shrink-0" />
            ) : (
              <Search className="size-4" />
            )}
            Check site
          </Button>
        </div>
      </motion.form>

      {plan && limits && (
        <AllowancePanel
          plan={plan}
          limits={limits}
          building={stats.building}
        />
      )}

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mt-3 rounded-[20px] border border-panel-border bg-panel p-5 sm:p-6"
        >
          {result.kind === "invalid" && (
            <div className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info-red/15 text-info-red">
                <AlertTriangle className="size-5" />
              </span>
              <div>
                <h2 className="font-display text-[20px] font-medium">
                  That address could not be read
                </h2>
                <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                  {result.message}{" "}
                  <span className="text-canvas-foreground">
                    A published Framer site looks like
                    https://your-site.framer.website
                  </span>{" "}
                  or your own domain.
                </p>
              </div>
            </div>
          )}

          {result.kind === "not-framer" && (
            <div className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info-red/15 text-info-red">
                <AlertTriangle className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[20px] font-medium">
                  That is not a Framer site
                </h2>
                <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                  <span className="text-canvas-foreground">
                    {result.siteName}
                  </span>{" "}
                  loaded, but nothing on the page was published by Framer. We
                  only export sites built with Framer, so this address cannot be
                  exported.
                </p>
                <dl className="mt-4 space-y-1.5 rounded-[12px] border border-panel-border bg-canvas p-4 text-[13px]">
                  <Detected label="Checked" value={`${result.origin}/`} />
                  {result.title && (
                    <Detected
                      label="Page title"
                      value={`\u201c${result.title}\u201d`}
                    />
                  )}
                  {result.generator && (
                    <Detected
                      label="Reports itself as"
                      value={result.generator}
                    />
                  )}
                  <Detected
                    label="Framer markers"
                    value="none found — no framerusercontent.com assets, no data-framer attributes, no Framer generator tag"
                  />
                </dl>
              </div>
            </div>
          )}

          {result.kind === "unreachable" && (
            <div className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-info-red/15 text-info-red">
                <AlertTriangle className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[20px] font-medium">
                  We could not reach that site
                </h2>
                <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                  <span className="text-canvas-foreground">
                    {result.siteName}
                  </span>{" "}
                  did not load. {result.reason} Check that the address is spelled
                  right and that the site is published, then try again.
                </p>
                <dl className="mt-4 space-y-1.5 rounded-[12px] border border-panel-border bg-canvas p-4 text-[13px]">
                  <Detected label="Checked" value={`${result.origin}/`} />
                  <Detected label="What happened" value={result.reason} />
                </dl>
              </div>
            </div>
          )}

          {result.kind === "needs-verification" && (
            <div className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-measure-soft/15 text-measure-soft">
                <ShieldCheck className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[20px] font-medium">
                  Confirm {result.siteName} is yours
                </h2>
                <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                  This is a Framer site. Before exporting it, prove you own it by
                  publishing the code below on one of its pages.
                </p>

                <ol className="mt-4 space-y-2 text-[15px] leading-[1.55] text-canvas-muted">
                  <li className="flex gap-2.5">
                    <span className="text-canvas-faint">1.</span>
                    Open your Framer project and add a new page.
                  </li>
                  <li className="flex gap-2.5">
                    <span className="text-canvas-faint">2.</span>
                    Paste this code into a text element on that page.
                  </li>
                  <li className="flex gap-2.5">
                    <span className="text-canvas-faint">3.</span>
                    Publish the page — it can stay hidden from your menu — then
                    verify below.
                  </li>
                </ol>

                <VerificationCode token={result.token} />

                {verifyError && (
                  <p className="mt-3 flex items-start gap-2 text-[13px] text-info-red">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    {verifyError}
                  </p>
                )}

                <Button
                  type="button"
                  onClick={() => void handleVerify()}
                  disabled={busy}
                  className="mt-4 h-11 w-full cursor-pointer rounded-full bg-canvas-foreground! px-4 text-[15px] font-medium text-canvas! hover:opacity-90! sm:w-auto"
                >
                  {verifying ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="mr-2 size-4" />
                  )}
                  {verifying ? "Checking your site…" : "Verify ownership"}
                </Button>
              </div>
            </div>
          )}

          {result.kind === "verified" && (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-frame/15 text-frame">
                  <CheckCircle2 className="size-5" />
                </span>
                <div>
                  <h2 className="font-display text-[20px] font-medium">
                    {result.siteName} is verified
                  </h2>
                  <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                    This site is yours — no further checks are needed for it.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => void startExport(result.origin, result.siteName)}
                disabled={busy || !canExport}
                className="h-11 shrink-0 cursor-pointer rounded-full bg-canvas-foreground! px-4 text-[15px] font-medium text-canvas! hover:opacity-90!"
              >
                {exporting ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 size-4" />
                )}
                Export site
              </Button>
            </div>
          )}
        </motion.div>
      )}

      {/* Verified sites */}
      <div className="mt-16">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[24px] font-medium">
            Verified sites
          </h2>
          <span className="text-[13px] tabular-nums text-canvas-faint">
            {verified ? `${verified.length} total` : ""}
          </span>
        </div>
        <div className="mt-4 h-px bg-panel-border" />

        {verified === undefined ? (
          <div className="flex items-center justify-center py-20 text-canvas-faint">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : verified.length === 0 ? (
          <div className="mt-10 rounded-[20px] border border-panel-border bg-panel p-12 text-center shadow-panel">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-pill text-canvas-foreground">
              <ShieldCheck className="size-5" />
            </span>
            <p className="mt-5 font-display text-[24px] font-medium">
              No verified sites yet
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[15px] leading-[1.55] text-canvas-muted">
              Check an address above, then publish the code we give you. Once
              verified, a site can be exported again without repeating the check.
            </p>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-panel-border">
            {verified.map((site) => (
              <li
                key={site._id}
                className="flex items-center gap-3 -mx-3 rounded-[14px] px-3 transition-colors hover:bg-panel"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3 py-5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-frame/15 text-frame">
                    <CheckCircle2 className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{site.siteName}</p>
                    <p className="mt-0.5 truncate text-[13px] text-canvas-faint">
                      {site.origin}
                      {" \u00b7 verified "}
                      {formatDistanceToNow(site.verifiedAt ?? site.createdAt, {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy || !canExport}
                  onClick={() => void startExport(site.origin, site.siteName)}
                  className="h-9 shrink-0 cursor-pointer rounded-full px-3 text-[13px] text-canvas-foreground! hover:bg-pill!"
                >
                  Export
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Remove verification for ${site.siteName}`}
                  title="Remove verification"
                  onClick={() =>
                    setConfirm({
                      kind: "unverify",
                      origin: site.origin,
                      siteName: site.siteName,
                    })
                  }
                  className="size-9 shrink-0 cursor-pointer rounded-full p-0 text-canvas-faint transition-colors hover:bg-pill hover:text-info-red!"
                >
                  <ShieldOff className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* History */}
      <div className="mt-16">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[24px] font-medium">History</h2>
          <span className="text-[13px] tabular-nums text-canvas-faint">
            {exports ? `${exports.length} total` : ""}
          </span>
        </div>
        <div className="mt-4 h-px bg-panel-border" />

        {exports === undefined ? (
          <div className="flex items-center justify-center py-20 text-canvas-faint">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : exports.length === 0 ? (
          <div className="mt-10 rounded-[20px] border border-panel-border bg-panel p-12 text-center shadow-panel">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-pill text-canvas-foreground">
              <Plus className="size-5" />
            </span>
            <p className="mt-5 font-display text-[24px] font-medium">
              No exports yet
            </p>
            <p className="mx-auto mt-2 max-w-sm text-[15px] leading-[1.55] text-canvas-muted">
              Your first export will appear here with its page and asset summary.
            </p>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-panel-border">
            {exports.map((item, index) => (
              <motion.li
                key={item._id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.2) }}
                className="-mx-3 flex items-center gap-3 rounded-[14px] px-3 transition-colors hover:bg-panel"
              >
                <Link
                  to={`/export/${item._id}`}
                  className="group flex min-w-0 flex-1 flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="truncate font-medium">
                        {item.siteName}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                    <p
                      className={`mt-1.5 flex items-start gap-1.5 truncate text-[15px] leading-[1.45] ${
                        item.status === "failed"
                          ? "text-info-red"
                          : "text-canvas-muted"
                      }`}
                    >
                      {item.status === "failed" && item.error && (
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      )}
                      {item.status === "failed" && item.error
                        ? item.error
                        : item.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-[13px] text-canvas-faint">
                      {formatDistanceToNow(item.createdAt, { addSuffix: true })}
                    </span>
                    <ArrowRight className="size-4 text-canvas-faint transition-transform group-hover:translate-x-0.5 group-hover:text-canvas-foreground" />
                  </div>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Delete export of ${item.siteName}`}
                  title="Delete export"
                  onClick={() =>
                    setConfirm({
                      kind: "export",
                      id: item._id,
                      siteName: item.siteName,
                    })
                  }
                  className="size-9 shrink-0 cursor-pointer rounded-full p-0 text-canvas-faint transition-colors hover:bg-pill hover:text-info-red!"
                >
                  <Trash2 className="size-4" />
                </Button>
              </motion.li>
            ))}
          </ul>
        )}
      </div>

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <AlertDialogContent className="rounded-[20px] border-panel-border bg-panel text-canvas-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[20px] font-medium tracking-[-0.02em]">
              {confirm?.kind === "unverify"
                ? "Remove this verification?"
                : "Delete this export?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] leading-[1.55] text-canvas-muted">
              {!confirm
                ? ""
                : confirm.kind === "unverify"
                  ? `"${confirm.siteName}" will no longer count as yours. You will need to publish a new code before exporting it again.`
                  : `"${confirm.siteName}" will be removed from your history and its saved ZIP is deleted from our servers. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={working}
              className="cursor-pointer rounded-full border-panel-border bg-transparent text-canvas-foreground! hover:bg-pill!"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={working}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirm();
              }}
              className="cursor-pointer rounded-full bg-info-red text-white hover:bg-info-red/90!"
            >
              {working
                ? "Working…"
                : confirm?.kind === "unverify"
                  ? "Remove"
                  : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
