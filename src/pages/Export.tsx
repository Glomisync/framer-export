import { AppShell } from "@/components/AppShell";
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
import { formatDistanceToNow } from "date-fns";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowRight,
  Globe,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

const STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  building: "Building",
  ready: "Ready",
  failed: "Failed",
  downloaded: "Downloaded",
};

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

export default function Export() {
  const { user } = useAuth();
  const exports = useQuery(api.exports.listExports, {});
  const plan = useQuery(api.exports.myPlan, {});
  const createExport = useMutation(api.exports.createExport);
  const deleteExport = useMutation(api.exports.deleteExport);
  const [siteUrl, setSiteUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: Id<"exports">;
    siteName: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = siteUrl.trim();
    if (!value || submitting) return;
    setSubmitting(true);
    try {
      await createExport({ siteUrl: value });
      setSiteUrl("");
      toast("Export started", {
        description: "We are gathering your pages and assets now.",
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The export could not be started.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete || deleting) return;
    const target = pendingDelete;
    setDeleting(true);
    try {
      await deleteExport({ exportId: target.id });
      toast("Export deleted", {
        description: `${target.siteName} and its stored archive were removed.`,
      });
      setPendingDelete(null);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The export could not be deleted.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell email={user?.email}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-[13px] font-medium text-measure-soft">Dashboard</p>
        <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
          Your exports
        </h1>
        <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
          Paste the address of a published Framer site. We collect its pages and
          assets and prepare a single archive you can download.
        </p>
        {plan && (
          <p className="mt-4 text-[13px] text-canvas-faint">
            {plan.plan === "pro"
              ? `Pro \u00b7 ${plan.stored} of ${plan.limit} archives stored on our servers`
              : "Free \u00b7 archives are not stored on our servers"}
          </p>
        )}
      </motion.div>

      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={handleSubmit}
        className="mt-9 flex flex-col gap-3 rounded-[20px] border border-panel-border bg-panel p-4 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Globe className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-canvas-faint" />
          <Input
            value={siteUrl}
            onChange={(event) => setSiteUrl(event.target.value)}
            placeholder="my-studio.framer.website"
            className="h-11 rounded-[10px] border-panel-border! bg-canvas! pl-10 text-canvas-foreground! placeholder:text-canvas-faint!"
            disabled={submitting}
            aria-label="Published Framer site address"
          />
        </div>
        <Button
          type="submit"
          disabled={submitting}
          className="h-11 cursor-pointer rounded-full bg-canvas-foreground! px-4 text-[15px] font-medium text-canvas! hover:opacity-90!"
        >
          {submitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Plus className="size-4" />
          )}
          Export site
        </Button>
      </motion.form>

      <div className="mt-16">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[24px] font-medium">History</h2>
          <span className="text-[13px] text-canvas-faint">
            {exports ? `${exports.length} total` : ""}
          </span>
        </div>
        <div className="mt-4 h-px bg-panel-border" />

        {exports === undefined ? (
          <div className="flex items-center justify-center py-20 text-canvas-faint">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : exports.length === 0 ? (
          <div className="mt-10 rounded-[20px] border border-panel-border bg-panel p-12 text-center">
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
                className="flex items-center gap-3"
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
                    setPendingDelete({ id: item._id, siteName: item.siteName })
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
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="rounded-[20px] border-panel-border bg-panel text-canvas-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[20px] font-medium tracking-[-0.02em]">
              Delete this export?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] leading-[1.55] text-canvas-muted">
              {pendingDelete
                ? `"${pendingDelete.siteName}" will be removed from your history and its stored archive is deleted from our servers. This cannot be undone.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleting}
              className="cursor-pointer rounded-full border-panel-border bg-transparent text-canvas-foreground! hover:bg-pill!"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              className="cursor-pointer rounded-full bg-info-red text-white hover:bg-info-red/90!"
            >
              {deleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}