import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { formatDistanceToNow } from "date-fns";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, ArrowRight, Globe, Loader2, Plus } from "lucide-react";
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
      <Badge className="rounded-full bg-acid! font-medium text-ink!">
        {STATUS_LABELS[status]}
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge className="rounded-full bg-ink! font-medium text-cream!">
        Failed
      </Badge>
    );
  }
  if (status === "ready") {
    return (
      <Badge className="rounded-full border-ink/20! bg-transparent! font-medium text-ink!">
        Ready
      </Badge>
    );
  }
  return (
    <Badge className="gap-1 rounded-full border-ink/20! bg-transparent! font-medium text-ink/70!">
      <Loader2 className="size-3 animate-spin" />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export default function Export() {
  const { user } = useAuth();
  const exports = useQuery(api.exports.listExports, {});
  const createExport = useMutation(api.exports.createExport);
  const [siteUrl, setSiteUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);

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

  return (
    <AppShell email={user?.email}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
          Dashboard
        </p>
        <h1 className="mt-3 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">
          Your exports
        </h1>
        <p className="mt-4 max-w-xl text-[15px] leading-[1.55] text-ink/70">
          Paste the address of a published Framer site. We collect its pages and
          assets and prepare a single archive you can download.
        </p>
      </motion.div>

      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        onSubmit={handleSubmit}
        className="mt-8 flex flex-col gap-3 rounded-xl border border-ink/12 bg-paper p-5 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Globe className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
          <Input
            value={siteUrl}
            onChange={(event) => setSiteUrl(event.target.value)}
            placeholder="my-studio.framer.website"
            className="h-11 rounded-lg border-ink/15! bg-cream! pl-9 text-ink! placeholder:text-ink/35!"
            disabled={submitting}
            aria-label="Published Framer site address"
          />
        </div>
        <Button
          type="submit"
          disabled={submitting}
          className="h-11 cursor-pointer gap-2 rounded-full bg-ink! px-6 text-cream! hover:bg-ink-soft!"
        >
          {submitting ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Plus className="size-4" />
          )}
          Export site
        </Button>
      </motion.form>

      <div className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold tracking-tight">
            History
          </h2>
          <span className="text-sm text-ink/50">
            {exports ? `${exports.length} total` : ""}
          </span>
        </div>
        <div className="mt-4 h-px bg-ink/12" />

        {exports === undefined ? (
          <div className="flex items-center justify-center py-20 text-ink/40">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : exports.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-ink/20 p-12 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-ink text-cream">
              <Plus className="size-5" />
            </span>
            <p className="mt-5 font-display text-lg font-semibold">No exports yet</p>
            <p className="mx-auto mt-2 max-w-sm text-[15px] leading-[1.55] text-ink/60">
              Your first export will appear here with its page and asset summary.
            </p>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-ink/10">
            {exports.map((item, index) => (
              <motion.li
                key={item._id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.2) }}
              >
                <Link
                  to={`/export/${item._id}`}
                  className="group flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="truncate font-medium tracking-tight">
                        {item.siteName}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                    <p
                      className={`mt-1.5 flex items-start gap-1.5 truncate text-sm ${
                        item.status === "failed" ? "text-ink/70" : "text-ink/55"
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
                    <span className="text-sm text-ink/50">
                      {formatDistanceToNow(item.createdAt, { addSuffix: true })}
                    </span>
                    <ArrowRight className="size-4 text-ink/40 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                  </div>
                </Link>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}