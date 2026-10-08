import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SquareLoader } from "@/components/ui/square-loader";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight, Check, Zap } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

const PLANS = [
  {
    name: "Free",
    price: "Free",
    note: "Everything you need to pull a published Framer site out today.",
    features: [
      "5 exports a month",
      "One of them can be a full site",
      "Single-page exports for the rest",
      "Images, fonts, and modules",
      "Download right away — nothing kept on our servers",
    ],
    cta: "Start exporting",
    ctaUrl: "/export",
  },
  {
    name: "Pro",
    price: "$12",
    note: "Keep your archives on Framer Copy — coming soon.",
    featured: true,
    features: [
      "Everything in Free",
      "No monthly export limits",
      "Store up to 10 site archives",
      "Re-download a kept archive any time",
      "Priority builds",
    ],
    cta: "Coming soon",
    ctaUrl: null,
  },
];

const PRO_BENEFITS = [
  "Export as often as you like — no monthly limits",
  "Store finished archives on Framer Copy",
  "Re-download a kept archive any time",
  "Priority builds when your export queue is busy",
  "Keep more sites in your account at once",
];

export default function Billing() {
  const { user } = useAuth();
  const [activePlan, setActivePlan] = useState<"free" | "pro" | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeResult, setUpgradeResult] = useState<
    "success" | "error" | null
  >(null);

  const handleUpgradeClick = async () => {
    setUpgrading(true);
    setUpgradeResult(null);
    setActivePlan("pro");

    try {
      await new Promise((resolve) => setTimeout(resolve, 1400));

      setUpgradeResult("success");
    } catch {
      setUpgradeResult("error");
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas font-sans text-canvas-foreground antialiased">
      <header className="sticky top-0 z-50 border-b border-panel-border bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-[15px] font-bold"
          >
            <Logo className="size-6 rounded-[7px]" />
            Framer Copy
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/settings"
              className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
            >
              Settings
            </Link>
            <Link
              to="/export"
              className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
            >
              Back to exports
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-6 pb-32 pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-medium text-measure-soft">
            Billing
          </p>
          <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
            Pick how you want to{"}"}
            <br />
            keep your exports.
          </h1>
          <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
            Free is enough to get a site out of Framer. Pro is for keeping
            archives on Framer Copy after the export finishes.
          </p>
        </div>

        <div className="mx-auto mt-16 max-w-3xl grid gap-4 sm:grid-cols-2">
          {PLANS.map((plan) => (
            <Card
              key={plan.name}
              className="overflow-hidden p-0"
              style={
                plan.featured
                  ? { borderColor: "var(--color-measure-soft)", backgroundColor: "var(--color-measure-soft-10)" }
                  : {}
              }
            >
              {plan.featured && (
                <div className="pointer-events-none flex h-8 items-center justify-center bg-measure-soft text-[11px] font-medium text-canvas">
                  Coming soon
                </div>
              )}
              <CardHeader className="px-6 pt-6">
                <div className="flex items-center justify-between">
                  <CardTitle className="font-display text-[17px] font-medium">
                    {plan.name}
                  </CardTitle>
                </div>
                <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                  {plan.price}
                </p>
                <CardDescription className="text-canvas-muted">
                  {plan.note}
                </CardDescription>
              </CardHeader>
              <CardContent className="px-6">
                <ul className="space-y-2.5">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex gap-2.5 text-[15px] leading-[1.45]"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-measure-soft" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="flex items-center px-6 pb-6">
                {plan.featured ? (
                  <Button
                    onClick={handleUpgradeClick}
                    disabled={upgrading || upgradeResult === "success"}
                    className="h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90! disabled:cursor-not-allowed"
                  >
                    {upgrading ? (
                      <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                    ) : (
                      <>
                        {upgradeResult === "success" ? (
                          <>
                            <Check className="mr-2 size-4" />
                            Upgrading…
                          </>
                        ) : (
                          <>
                            <Zap className="mr-2 size-4" />
                            {plan.cta}
                          </>
                        )}
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    asChild
                    variant="secondary"
                    className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                  >
                    <Link to={plan.ctaUrl ?? "/"}>{plan.cta}</Link>
                  </Button>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>

        <section className="mx-auto mt-20 max-w-3xl">
          <h2 className="font-display text-[24px] font-medium">
            What changes with Pro
          </h2>
          <p className="mt-3 text-[15px] leading-[1.55] text-canvas-muted">
            Pro is meant for people who want their exports to live on Framer Copy
            instead of going straight to a local ZIP every time.
          </p>
          <ul className="mt-6 space-y-3">
            {PRO_BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex gap-3 rounded-[10px] border border-panel-border bg-panel p-5"
              >
                <span className="flex shrink-0 items-center justify-center rounded-full bg-measure-soft text-[11px] font-medium text-canvas">
                  <Check className="size-3.5" />
                </span>
                <span className="text-[15px] leading-[1.5]">{benefit}</span>
              </li>
            ))}
          </ul>
        </section>

        {upgradeResult && (
          <div
            className={`mt-16 max-w-3xl rounded-[10px] border p-6 text-center ${
              upgradeResult === "success"
                ? "border-measure-soft bg-measure-soft/10 text-canvas-foreground"
                : "border-destructive/30 bg-destructive/5 text-destructive"
            }`}
          >
            <p className="font-display text-[22px] font-medium">
              {upgradeResult === "success"
                ? "You are on the list for Pro."
                : "Couldn’t start the upgrade right now."}
            </p>
            <p className="mt-2 text-[15px] leading-[1.5] text-canvas-muted">
              {upgradeResult === "success"
                ? "We’ll email you when billing is live, or you can try again later."
                : "Please try again in a moment, or email support if it keeps failing."}
            </p>
          </div>
        )}

        <p className="mt-20 text-center text-[13px] text-canvas-faint">
          This page is a prototype. Real billing and payments will be wired in
          once Framer Copy has a payment provider connected.
        </p>
      </main>
    </div>
  );
}
