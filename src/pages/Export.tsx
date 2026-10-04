import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { LogoDropdown } from "@/components/LogoDropdown";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { formatDistanceToNow } from "date-fns";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, Globe, Loader2, Plus } from "lucide-react";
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
  if (status === "ready" || status === "downloaded") {
    return <Badge className="font-normal">{STATUS_LABELS[status] ?? status}</Badge>;
  }
  if (status === "failed") {
    return (
      <Badge variant="destructive" className="font-normal">
        Failed
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1 font-normal">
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
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/70">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <LogoDropdown />
            <div className="flex flex-col">
              <span className="text-sm font-semibold tracking-tight">
                Framer Export
              </span>
              <span className="text-xs text-muted-foreground">
                {user?.email ?? "Your workspace"}
              </span>
            </div>
          </div>
          <Link
            to="/"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Back to site
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <h1 className="text-3xl font-bold tracking-tight">Your exports</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            Paste the address of a published Framer site. We will collect its pages
            and assets and prepare a single archive you can download.
          </p>
        </motion.div>

        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          onSubmit={handleSubmit}
          className="mt-8 flex flex-col gap-3 rounded-xl border border-border/70 p-5 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Globe className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={siteUrl}
              onChange={(event) => setSiteUrl(event.target.value)}
              placeholder="my-studio.framer.website"
              className="pl-9"
              disabled={submitting}
              aria-label="Published Framer site address"
            />
          </div>
          <Button type="submit" disabled={submitting} className="cursor-pointer gap-2">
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
            <h2 className="text-sm font-semibold tracking-tight">History</h2>
            <span className="text-xs text-muted-foreground">
              {exports ? `${exports.length} total` : ""}
            </span>
          </div>
          <Separator className="mt-4" />

          {exports === undefined ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : exports.length === 0 ? (
            <div className="mt-10 rounded-xl border border-dashed border-border/70 p-12 text-center">
              <p className="text-sm font-medium">No exports yet</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Your first export will appear here with its page and asset summary.
              </p>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-border/70">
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
                        <span className="truncate text-sm font-medium tracking-tight">
                          {item.siteName}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="mt-1.5 truncate text-xs text-muted-foreground">
                        {item.status === "failed" && item.error
                          ? item.error
                          : item.summary}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(item.createdAt, { addSuffix: true })}
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </div>
                  </Link>
                </motion.li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
