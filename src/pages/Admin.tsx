import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import {
  AlertTriangle,
  Crown,
  FileArchive,
  Files,
  HardDrive,
  ShieldCheck,
  Users,
} from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { SquareLoader } from "@/components/ui/square-loader";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const compact = (value: number) =>
  value >= 1_000_000
    ? `${(value / 1_000_000).toFixed(1)}M`
    : value >= 1_000
      ? `${(value / 1_000).toFixed(1)}k`
      : String(value);

const bytes = (value: number) =>
  value >= 1_073_741_824
    ? `${(value / 1_073_741_824).toFixed(2)} GB`
    : value >= 1_048_576
      ? `${(value / 1_048_576).toFixed(1)} MB`
      : `${Math.max(Math.round(value / 1024), 0)} KB`;

/** One big number with its label — the whole visual language of the top row. */
function Stat({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: typeof Users;
}) {
  return (
    <div className="rounded-[20px] border border-panel-border bg-panel p-5 shadow-panel">
      <div className="flex items-center gap-2 text-[13px] text-canvas-muted">
        <Icon className="size-4 text-measure-soft" />
        {label}
      </div>
      <p className="mt-3 font-display text-[34px] font-bold leading-none tracking-[-0.03em]">
        {value}
      </p>
      <p className="mt-2 text-[13px] leading-[1.45] text-canvas-faint">{sub}</p>
    </div>
  );
}

export default function Admin() {
  const stats = useQuery(api.admin.adminStats, {});
  const users = useQuery(api.admin.adminUsers, {});
  // One-click owner bootstrap: the signed-in owner's browser grants itself the
  // admin role (the backend only allows it when the session's email is the
  // owner email, so this button is inert for everyone else).
  const claimAdmin = useMutation(api.adminSetup.claimOwnerAdmin);
  const [claimState, setClaimState] = useState<"idle" | "claiming" | "failed">(
    "idle",
  );

  const handleClaim = async () => {
    if (claimState === "claiming") return;
    setClaimState("claiming");
    try {
      const result = await claimAdmin({});
      if (result.applied) {
        // The subscriptions re-run on their own once the row changes; the
        // denial branch below will fall away without a manual reload.
        toast.success("You are an admin now.");
        setClaimState("idle");
      } else {
        toast.error(result.reason);
        setClaimState("failed");
      }
    } catch {
      toast.error("Could not claim admin. Please try again.");
      setClaimState("failed");
    }
  };

  // A non-admin gets null for both queries (the backend refuses silently, as
  // designed), so the notice below explains why instead of throwing a failed
  // subscription into the render path.
  const denied = stats === null && users === null;

  if (denied) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-6 pt-28 pb-20">
          <PageHeader
            centered
            eyebrow="Admin"
            title="Operations panel"
            description="Who is using Framer Copy, and how much they have exported."
          />
          <div className="mt-10 flex items-start justify-center gap-3 rounded-[16px] border border-destructive/30 bg-destructive/5 p-5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p className="text-[14px] leading-[1.5] text-destructive">
              This view is for operators only. If you are the owner, claim access
              below; otherwise ask an existing admin to set your account's{" "}
              <code>role</code> to <code>admin</code> on the Convex dashboard.
            </p>
          </div>
          <div className="mt-6 flex justify-center">
            <Button
              type="button"
              disabled={claimState === "claiming"}
              onClick={() => void handleClaim()}
              className="h-11 cursor-pointer rounded-full bg-canvas-foreground px-6 text-[14px] font-medium text-canvas hover:bg-canvas-foreground/90"
            >
              {claimState === "claiming" ? "Claiming…" : "Claim admin access"}
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-6 pt-28 pb-20">
        <PageHeader
          centered
          eyebrow="Admin"
          title="Operations panel"
          description="Who is using Framer Copy, and how much they have exported."
        />

        {stats === undefined || stats === null || users === undefined || users === null ? (
          <div className="mt-16 flex items-center justify-center gap-3 text-[14px] text-canvas-muted">
            <SquareLoader className="h-[16px] w-[16px]" />
            Loading the numbers…
          </div>        ) : (
          <>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Stat
                label="Users"
                value={compact(stats.users.total)}
                sub={`${stats.users.paid} paid · ${stats.users.total - stats.users.paid} free`}
                icon={Users}
              />
              <Stat
                label="Exports all time"
                value={compact(stats.exports.total)}
                sub={`${stats.exports.finished} finished · ${stats.exports.failed} failed`}
                icon={FileArchive}
              />
              <Stat
                label="Files downloaded"
                value={compact(stats.files.downloadedAllTime)}
                sub="pages + assets across finished exports"
                icon={Files}
              />
              <Stat
                label="Bytes downloaded"
                value={bytes(stats.bytes.downloadedAllTime)}
                sub="archive bytes served, all time"
                icon={HardDrive}
              />
              <Stat
                label="Stored now"
                value={bytes(stats.bytes.storedNow)}
                sub={`${stats.files.storedNow} ZIPs held on the servers`}
                icon={ShieldCheck}
              />
              <Stat
                label="This month"
                value={compact(stats.exports.thisMonth)}
                sub={`${stats.exports.fullSiteThisMonth} full-site runs · ${stats.exports.building} building now`}
                icon={Crown}
              />
            </div>

            <h2 className="mt-14 font-display text-[20px] font-medium">Users</h2>
            <div className="mt-5 overflow-hidden rounded-[14px] border border-panel-border">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[14px]">
                  <thead>
                    <tr className="border-b border-panel-border bg-panel text-[13px] text-canvas-faint">
                      <th className="px-4 py-3 font-medium">Email</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Exports</th>
                      <th className="px-4 py-3 font-medium">Failed</th>
                      <th className="px-4 py-3 font-medium">ZIPs stored</th>
                      <th className="px-4 py-3 font-medium">Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(users ?? []).map((user) => (
                      <tr
                        key={user.id}
                        className="border-b border-panel-border last:border-0"
                      >
                        <td className="max-w-0 truncate px-4 py-3 font-medium">
                          {user.email ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-canvas-muted capitalize">
                          {user.plan}
                        </td>
                        <td className="px-4 py-3 text-canvas-muted">
                          {user.exports}
                        </td>
                        <td className="px-4 py-3 text-canvas-muted">
                          {user.failedExports}
                        </td>
                        <td className="px-4 py-3 text-canvas-muted">
                          {user.storedCount}
                        </td>
                        <td className="px-4 py-3 text-canvas-faint">
                          {user.role ?? "—"}
                        </td>
                      </tr>
                    ))}
                    {users !== undefined && users.length === 0 && (
                      <tr>
                        <td
                          className="px-4 py-8 text-center text-canvas-faint"
                          colSpan={6}
                        >
                          No users yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="mt-14 text-center text-[13px] leading-[1.6] text-canvas-faint">
              Counts are live from the database. Only accounts with the{" "}
              <code className="font-mono">admin</code> role can load this page.
            </p>
          </>
        )}
      </div>
    </AppShell>
  );
}
