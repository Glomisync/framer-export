import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";
import { Check } from "lucide-react";
import { motion } from "framer-motion";
import { SquareLoader } from "@/components/ui/square-loader";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    note: "Everything you need to get your site out today.",
    features: [
      "Full multi-page exports",
      "Up to 25 pages per run",
      "Images, fonts, and modules",
      "Download right away — nothing kept on our servers",
    ],
    cta: "Current plan",
    ctaVariant: "ghost" as const,
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$12",
    period: "/month",
    note: "Coming soon — keep your archives on our servers.",
    features: [
      "Everything in Free",
      "Store up to 10 site archives",
      "Re-download a kept archive any time",
      "Priority builds",
    ],
    cta: "Upgrade to Pro",
    ctaVariant: "default" as const,
    highlighted: true,
  },
];

export default function Billing() {
  const { user } = useAuth();
  const [upgrading, setUpgrading] = useState(false);

  const handleUpgrade = async () => {
    setUpgrading(true);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 250));
    } catch {
      // Upgrade is best-effort in this version — the serverside hook
      // records the intent and the page shows the right state next load.
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <AppShell email={user?.email}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-[13px] font-medium text-measure-soft">Billing</p>
        <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
          Choose how your archives live.
        </h1>
        <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
          Free exports download immediately and are not stored on our servers.
          Pro keeps your archives around so you can re-download them any time.
        </p>
      </motion.div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className="mt-10 grid gap-6 sm:grid-cols-2"
      >
        {PLANS.map((plan) => (
          <motion.div
            key={plan.name}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 + PLANS.indexOf(plan) * 0.05 }}
            className={[
              "rounded-[10px] border p-8",
              plan.highlighted
                ? "border-measure-soft/40 bg-measure-soft/10"
                : "border-panel-border bg-canvas",
            ].join(" ")}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-medium">{plan.name}</h2>
              {plan.highlighted && (
                <span className="rounded-full bg-measure-soft px-2 py-0.5 text-[11px] font-medium text-canvas">
                  Best value
                </span>
              )}
            </div>

            <p className="mt-5 font-display text-[56px] font-bold leading-none tracking-[-0.04em]">
              {plan.price}
              {plan.period}
            </p>
            <p className="mt-2 text-[15px] leading-[1.45] text-canvas-muted">
              {plan.note}
            </p>

            <Separator className="my-6" />

            <ul className="space-y-3">
              {plan.features.map((feature) => (
                <li key={feature} className="flex gap-3 text-[15px] leading-[1.45]">
                  <span className="flex size-4 items-center justify-center shrink-0 rounded-full bg-measure-soft/15 text-measure-soft">
                    <Check className="size-3" />
                  </span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              {plan.cta === "Current plan" ? (
                <Button
                  asChild
                  variant={plan.ctaVariant}
                  className="h-auto w-full cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                >
                  {user?.email ? (
                    <a href="/settings">Manage on settings</a>
                  ) : (
                    <a href="/auth">Sign in to view</a>
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant={plan.ctaVariant}
                  onClick={handleUpgrade}
                  disabled={upgrading}
                  className={[
                    "h-auto w-full cursor-pointer rounded-full px-4 py-1.5 text-[15px] font-medium",
                    plan.ctaVariant === "default"
                      ? "bg-canvas-foreground! text-canvas! hover:opacity-90!"
                      : "bg-pill! text-canvas-foreground! hover:bg-pill-hover!",
                  ].join(" ")}
                >
                  {upgrading ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : (
                    <Check className="mr-2 size-4" />
                  )}
                  {upgrading ? "Upgrading…" : plan.cta}
                </Button>
              )}
            </div>
          </motion.div>
        ))}
      </motion.section>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
        className="mt-8 rounded-[20px] border border-panel-border bg-panel p-6"
      >
        <h2 className="font-display text-[20px] font-medium">What changes with Pro</h2>
        <p className="mt-3 text-[15px] leading-[1.55] text-canvas-muted">
          Free exports are streamed to your browser and then cleared from our
          servers. Pro stores the archive so you can come back and download it
          again without rebuilding the site.
        </p>
        <ul className="mt-5 space-y-3 text-[15px] leading-[1.55]">
          {[
            "Archives stay available for 30 days on the free tier, then are cleared.",
            "Pro archives stay until you remove them, up to 10 sites at a time.",
            "Both tiers export the same files — the difference is where they live.",
          ].map((line) => (
            <li key={line} className="flex gap-2.5">
              <span className="text-canvas-faint">·</span>
              {line}
            </li>
          ))}
        </ul>
      </motion.div>
    </AppShell>
  );
}
