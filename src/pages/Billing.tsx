import { api } from "@/convex/_generated/api";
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
import { useAction, useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  RefreshCw,
  Sparkles,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

/** What the deployment reports about its Polar configuration. */
interface PolarSetup {
  checkoutReady: boolean;
  /** The access token is set, so the plan can be read straight from Polar. */
  syncReady: boolean;
  webhookReady: boolean;
  server: string;
  webhookUrl: string;
}

const FREE_FEATURES = [
  "5 exports a month",
  "One of them can be a full site",
  "Single-page exports for the rest",
  "Images, fonts, and modules",
  "Download right away — nothing kept on our servers",
];

const PRO_FEATURES = [
  "Everything in Free",
  "No monthly export limits",
  "Store up to 10 site archives",
  "Re-download a kept archive any time",
  "Change or cancel from Polar's portal",
];

const PRO_BENEFITS = [
  "Export as often as you like — no monthly limits",
  "Keep up to ten finished archives on Framer Copy",
  "Re-download a kept archive any time",
  "Change your card, download invoices, or cancel yourself",
  "Keep more sites in your account at once",
];

/** Polar sends the buyer back here with one of these. */
type CheckoutReturn = "success" | "cancelled";

export default function Billing() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const plan = useQuery(api.exports.myPlan);
  const createCheckout = useAction(api.polar.createProCheckout);
  const openPortal = useAction(api.polar.createBillingPortal);
  const syncPlan = useAction(api.polar.reconcileProPlan);
  const readSetup = useAction(api.polar.polarStatus);

  const [setup, setSetup] = useState<PolarSetup | null>(null);
  const [busy, setBusy] = useState<"checkout" | "portal" | "sync" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // What Polar said the last time it was asked directly.
  const [notice, setNotice] = useState<string | null>(null);

  const returned = searchParams.get("checkout") as CheckoutReturn | null;

  // Configuration never changes while the page is open, so read it once.
  useEffect(() => {
    let cancelled = false;
    readSetup()
      .then((result) => {
        if (!cancelled) setSetup(result as PolarSetup);
      })
      .catch(() => {
        if (!cancelled) setSetup(null);
      });
    return () => {
      cancelled = true;
    };
  }, [readSetup]);

  const isPro = plan?.plan === "pro";
  const checkoutReady = setup?.checkoutReady === true;
  const syncReady = setup?.syncReady === true;
  const webhookReady = setup?.webhookReady === true;

  /** Somewhere to come back to once Polar is done with the buyer. */
  const sendToPolar = async (kind: "checkout" | "portal") => {
    setBusy(kind);
    setError(null);
    try {
      const result =
        kind === "checkout"
          ? await createCheckout({ origin: window.location.origin })
          : await openPortal();
      window.location.href = result.url;
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Could not reach Polar just now. Please try again.",
      );
      setBusy(null);
    }
  };

  /**
   * Ask Polar what it holds for this account, rather than waiting for a webhook
   * that may never arrive. A missed delivery is how a paid account is left
   * looking like a free one, and this is the only way back without an operator.
   */
  const checkFromPolar = async () => {
    setBusy("sync");
    setError(null);
    setNotice(null);
    try {
      const result = await syncPlan();
      setNotice(result.summary);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Could not reach Polar just now. Please try again.",
      );
    } finally {
      setBusy(null);
    }
  };

  const monthly = plan?.monthly;
  const freeLeft = monthly ? Math.max(0, monthly.limit - monthly.used) : null;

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
          <p className="text-[13px] font-medium text-measure-soft">Billing</p>
          <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
            Pick how you want to{" "}
            <br />
            keep your exports.
          </h1>
          <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
            Free is enough to get a site out of Framer. Pro is for keeping
            archives on Framer Copy after the export finishes.
          </p>
        </div>

        {/* Returning from Polar. The plan itself arrives by webhook, so this
            says what happens next rather than claiming the upgrade is done. */}
        {returned === "success" && (
          <div className="mx-auto mt-12 max-w-3xl rounded-[10px] border border-measure-soft bg-measure-soft/10 p-6 text-center">
            <p className="font-display text-[20px] font-medium">
              {isPro ? "You're on Pro." : "Thanks — we're confirming your payment."}
            </p>
            <p className="mt-2 text-[15px] leading-[1.5] text-canvas-muted">
              {isPro
                ? "Your archives are now kept on Framer Copy, and the monthly export limit is gone."
                : "This page updates on its own the moment the payment is confirmed. If it sits here for more than a minute, ask Polar directly."}
            </p>
            {!isPro && syncReady && (
              <Button
                onClick={checkFromPolar}
                disabled={busy !== null}
                variant="secondary"
                className="mt-5 h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
              >
                {busy === "sync" ? (
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                ) : (
                  <RefreshCw className="mr-2 size-4" />
                )}
                Check payment status
              </Button>
            )}
          </div>
        )}
        {returned === "cancelled" && (
          <div className="mx-auto mt-12 max-w-3xl rounded-[10px] border border-panel-border bg-panel p-6 text-center">
            <p className="font-display text-[20px] font-medium">
              Checkout closed.
            </p>
            <p className="mt-2 text-[15px] leading-[1.5] text-canvas-muted">
              Nothing was charged. You're still on Free, and this month's exports
              are untouched.
            </p>
          </div>
        )}

        {error && (
          <div className="mx-auto mt-12 flex max-w-3xl items-start gap-3 rounded-[10px] border border-destructive/30 bg-destructive/5 p-5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p className="text-[14px] leading-[1.5] text-destructive">{error}</p>
          </div>
        )}

        {/* What Polar answered the last time it was asked. */}
        {notice && (
          <div className="mx-auto mt-6 flex max-w-3xl items-start gap-3 rounded-[10px] border border-panel-border bg-panel p-5">
            <RefreshCw className="mt-0.5 size-4 shrink-0 text-measure-soft" />
            <p className="text-[14px] leading-[1.5]">{notice}</p>
          </div>
        )}

        <div className="mx-auto mt-16 grid max-w-3xl gap-4 sm:grid-cols-2">
          <Card
            className="overflow-hidden p-0"
            style={
              isPro
                ? {}
                : {
                    borderColor: "var(--color-measure-soft)",
                    backgroundColor: "var(--color-measure-soft-10)",
                  }
            }
          >
            {!isPro && (
              <div className="pointer-events-none flex h-8 items-center justify-center bg-measure-soft text-[11px] font-medium text-canvas">
                Your current plan
              </div>
            )}
            <CardHeader className="px-6 pt-6">
              <CardTitle className="font-display text-[17px] font-medium">
                Free
              </CardTitle>
              <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                Free
              </p>
              <CardDescription className="text-canvas-muted">
                Everything you need to pull a published Framer site out today.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6">
              <ul className="space-y-2.5">
                {FREE_FEATURES.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-2.5 text-[15px] leading-[1.45]"
                  >
                    <Check className="mt-0.5 size-4 shrink-0 text-measure-soft" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {!isPro && monthly && (
                <p className="mt-5 text-[13px] leading-[1.5] text-canvas-muted">
                  {freeLeft === 0
                    ? "You've used every export this month. The allowance resets on the 1st."
                    : `${monthly.used} of ${monthly.limit} exports used this month${
                        monthly.fullSiteUsed >= monthly.fullSiteLimit
                          ? ", including your full-site run"
                          : ""
                      }.`}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex items-center px-6 pb-6">
              <Button
                asChild
                variant="secondary"
                className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
              >
                <Link to="/export">
                  Start exporting
                  <ArrowRight className="ml-2 size-4" />
                </Link>
              </Button>
            </CardFooter>
          </Card>

          <Card
            className="overflow-hidden p-0"
            style={
              isPro
                ? {
                    borderColor: "var(--color-measure-soft)",
                    backgroundColor: "var(--color-measure-soft-10)",
                  }
                : {}
            }
          >
            {isPro && (
              <div className="pointer-events-none flex h-8 items-center justify-center bg-measure-soft text-[11px] font-medium text-canvas">
                Your current plan
              </div>
            )}
            <CardHeader className="px-6 pt-6">
              <CardTitle className="flex items-center gap-2 font-display text-[17px] font-medium">
                Pro
                <Sparkles className="size-3.5 text-measure-soft" />
              </CardTitle>
              <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                $12
                <span className="ml-1 text-[15px] font-medium tracking-normal text-canvas-muted">
                  /month
                </span>
              </p>
              <CardDescription className="text-canvas-muted">
                For keeping finished archives on Framer Copy instead of only
                downloading a ZIP.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6">
              <ul className="space-y-2.5">
                {PRO_FEATURES.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-2.5 text-[15px] leading-[1.45]"
                  >
                    <Check className="mt-0.5 size-4 shrink-0 text-measure-soft" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {isPro && plan?.subscription.currentPeriodEnd && (
                <p className="mt-5 text-[13px] leading-[1.5] text-canvas-muted">
                  {plan.subscription.status === "canceled"
                    ? `Cancelled — Pro ends ${new Date(
                        plan.subscription.currentPeriodEnd,
                      ).toLocaleDateString()}.`
                    : `Renews ${new Date(
                        plan.subscription.currentPeriodEnd,
                      ).toLocaleDateString()}.`}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex items-center px-6 pb-6">
              {setup === null ? (
                // Still asking the deployment whether Polar is configured.
                <Button
                  disabled
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-faint"
                >
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  Checking…
                </Button>
              ) : !checkoutReady ? (
                <Button
                  disabled
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-faint"
                >
                  Billing not connected
                </Button>
              ) : isPro ? (
                <Button
                  onClick={() => sendToPolar("portal")}
                  disabled={busy !== null}
                  variant="secondary"
                  className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                >
                  {busy === "portal" ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : null}
                  Manage subscription
                </Button>
              ) : (
                <Button
                  onClick={() => sendToPolar("checkout")}
                  disabled={busy !== null}
                  className="h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90! disabled:cursor-not-allowed"
                >
                  {busy === "checkout" ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : (
                    <Zap className="mr-2 size-4" />
                  )}
                  Upgrade to Pro
                </Button>
              )}
            </CardFooter>
          </Card>
        </div>

        {/* An operator note: visible exactly when billing cannot work, which is
            the only time it is useful. */}
        {setup && (!checkoutReady || !webhookReady) && (
          <section className="mx-auto mt-10 max-w-3xl rounded-[10px] border border-amber-500/30 bg-amber-500/5 p-6">
            <p className="flex items-center gap-2 font-display text-[16px] font-medium">
              <AlertTriangle className="size-4 text-amber-500" />
              Polar isn't fully connected yet
            </p>
            <p className="mt-2 text-[14px] leading-[1.55] text-canvas-muted">
              Set these on the Convex deployment, then reload this page.{" "}
              {setup.server === "sandbox"
                ? "Requests are going to Polar's sandbox."
                : "Requests are going to Polar production."}
            </p>
            <ul className="mt-4 space-y-1.5 text-[13px] leading-[1.5]">
              <li
                className={checkoutReady ? "text-canvas-muted" : "text-canvas-foreground"}
              >
                <code className="font-mono">POLAR_ACCESS_TOKEN</code> and{" "}
                <code className="font-mono">POLAR_PRO_PRODUCT_ID</code> —{" "}
                {checkoutReady ? "set" : "missing, so checkout can't start"}
              </li>
              <li
                className={webhookReady ? "text-canvas-muted" : "text-canvas-foreground"}
              >
                <code className="font-mono">POLAR_WEBHOOK_SECRET</code> —{" "}
                {webhookReady
                  ? "set"
                  : "missing, so a completed payment could not be confirmed"}
              </li>
            </ul>
            <p className="mt-4 text-[13px] leading-[1.5] text-canvas-muted">
              Point a Polar webhook at{" "}
              <code className="break-all font-mono text-canvas-foreground">
                {setup.webhookUrl || "<deployment>.convex.site/polar/webhook"}
              </code>{" "}
              and subscribe it to the <code className="font-mono">subscription.*</code>{" "}
              events.
            </p>
          </section>
        )}

        {plan && (
          <section className="mx-auto mt-10 max-w-3xl rounded-[10px] border border-panel-border bg-panel p-6">
            <h2 className="font-display text-[20px] font-medium">
              Your account
            </h2>
            <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <div>
                <dt className="text-[13px] text-canvas-faint">Email</dt>
                <dd className="mt-1 truncate text-[15px]">
                  {user?.email ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-canvas-faint">Plan</dt>
                <dd className="mt-1 text-[15px]">
                  {isPro ? "Pro" : "Free"}
                  {isPro && plan.subscription.status
                    ? ` · ${plan.subscription.status}`
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-canvas-faint">
                  This month's exports
                </dt>
                <dd className="mt-1 text-[15px]">
                  {isPro
                    ? "Unlimited"
                    : `${plan.monthly.used} of ${plan.monthly.limit}`}
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-canvas-faint">
                  Stored archives
                </dt>
                <dd className="mt-1 text-[15px]">
                  {isPro ? `${plan.stored} of ${plan.limit}` : "Not kept on Free"}
                </dd>
              </div>
            </dl>

            {/* A payment that never showed up is usually a webhook that never
                arrived, so offer the direct read without hiding it in support. */}
            {syncReady && (
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-panel-border pt-5">
                <Button
                  onClick={checkFromPolar}
                  disabled={busy !== null}
                  variant="secondary"
                  className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                >
                  {busy === "sync" ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : (
                    <RefreshCw className="mr-2 size-4" />
                  )}
                  Re-check with Polar
                </Button>
                <p className="text-[13px] leading-[1.5] text-canvas-muted">
                  Reads your subscription straight from Polar. Use it if a
                  payment hasn't appeared here.
                </p>
              </div>
            )}
          </section>
        )}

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

        <p className="mx-auto mt-16 max-w-3xl text-center text-[13px] leading-[1.6] text-canvas-faint">
          Payments are handled by Polar. Cancel any time from the portal — you
          keep Pro until the end of the period you've paid for.
        </p>
      </main>
    </div>
  );
}
