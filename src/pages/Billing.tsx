import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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
  /** The one-time product + token are set, so Lifetime checkout can start. */
  lifetimeCheckoutReady: boolean;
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
  "Everything in Free, forever",
  "No export limits, no monthly caps",
  "Pay once — no subscription, no renewals",
  "Archives are deleted an hour after every export",
  "Nothing you build is ever stored on our servers",
];

const MONTHLY_FEATURES = [
  "Unlimited exports every month",
  "Up to 20 ZIPs kept on our servers",
  "Re-download any saved ZIP any time",
  "Manage or cancel in Polar's portal",
  "Deleting one frees the slot for the next",
];

const PRO_BENEFITS = [
  "Export as often as you like — no monthly limits",
  "One payment of $99 and you're done — no renewals ever",
  "Every archive is deleted within an hour of the export finishing",
  "Receipts and proof of purchase live in your Polar account",
  "Your ZIP is yours: download it, and it never touches our storage again",
];

const MONTHLY_BENEFITS = [
  "Unlimited exports, billed monthly",
  "Up to 20 ZIPs saved on our servers for re-downloading",
  "Cancel in Polar's portal whenever you like",
  "Your saved ZIPs stay private to your account",
];

/** Polar sends the buyer back here with one of these.
 *
 * The Pro checkout returns `?checkout=…` and the Lifetime checkout returns
 * `?lifetime=…` — both are read, so a completed purchase always lands on the
 * explanation of what happens next.
 */
type CheckoutReturn = "success" | "cancelled";

export default function Billing() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const plan = useQuery(api.exports.myPlan);
  const buyLifetime = useAction(api.polar.createLifetimeCheckout);
  const buyPro = useAction(api.polar.createProCheckout);
  const openPortal = useAction(api.polar.createBillingPortal);
  const syncPlan = useAction(api.polar.reconcileProPlan);
  const readSetup = useAction(api.polar.polarStatus);

  const [setup, setSetup] = useState<PolarSetup | null>(null);
  const [busy, setBusy] = useState<"checkout" | "portal" | "sync" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // What Polar said the last time it was asked directly.
  const [notice, setNotice] = useState<string | null>(null);

  const returned = (
    searchParams.get("checkout") ?? searchParams.get("lifetime")
  ) as CheckoutReturn | null;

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

  const isPro = plan?.plan === "pro" || plan?.plan === "lifetime";
  const isLifetime = plan?.plan === "lifetime";
  const isMonthly = plan?.plan === "pro";
  // A fresh Upgrade card needs Polar's subscription product wired, which is
  // distinct from the one-time product behind the Lifetime checkout.
  const proCheckoutReady =
    setup?.checkoutReady === true && setup?.lifetimeCheckoutReady === true;
  const checkoutReady = setup?.checkoutReady === true;
  const lifetimeCheckoutReady = setup?.lifetimeCheckoutReady === true;
  const syncReady = setup?.syncReady === true;
  const webhookReady = setup?.webhookReady === true;

  /** Start the $9/month Pro subscription checkout. */
  const buyProNow = async () => {
    setBusy("checkout");
    setError(null);
    try {
      const result = await buyPro({ origin: window.location.origin });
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

  /** Somewhere to come back to once Polar is done with the buyer. */
  const buyNow = async () => {
    setBusy("checkout");
    setError(null);
    try {
      const result = await buyLifetime({ origin: window.location.origin });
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

  /** The Polar portal, where receipts for the purchase are found. */
  const openCustomerPortal = async () => {
    setBusy("portal");
    setError(null);
    try {
      const result = await openPortal();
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
    <AppShell email={user?.email}>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          centered
          eyebrow="Billing"
        title="Export limits, and where your ZIPs live."
        description="Free gives you five exports a month. Pro is $9/mo for unlimited exports and up to 20 saved ZIPs on our servers. Lifetime is one payment of $99 — unlimited exports, nothing stored."
      />
      </div>

        {/* Returning from Polar. The plan itself arrives by webhook, so this
            says what happens next rather than claiming the upgrade is done. */}
        {returned === "success" && (
          <div className="mx-auto mt-12 max-w-3xl rounded-[16px] border border-measure-soft/50 bg-measure-dim p-6 text-center">
            <p className="font-display text-[20px] font-medium">
              {isPro ? "You're paid up." : "Thanks — we're confirming your payment."}
            </p>
            <p className="mt-2 text-[15px] leading-[1.5] text-canvas-muted">
              {isPro
                ? isLifetime
                  ? "Lifetime is active: unlimited exports, one payment, no renewals — ever."
                  : "You're on Pro: unlimited exports, and up to 20 ZIPs stay saved here."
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
          <div className="mx-auto mt-12 max-w-3xl rounded-[16px] border border-panel-border bg-panel p-6 text-center">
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
          <div className="mx-auto mt-12 flex max-w-3xl items-start gap-3 rounded-[16px] border border-destructive/30 bg-destructive/5 p-5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <p className="text-[14px] leading-[1.5] text-destructive">{error}</p>
          </div>
        )}

        {/* What Polar answered the last time it was asked. */}
        {notice && (
          <div className="mx-auto mt-6 flex max-w-3xl items-start gap-3 rounded-[16px] border border-panel-border bg-panel p-5">
            <RefreshCw className="mt-0.5 size-4 shrink-0 text-measure-soft" />
            <p className="text-[14px] leading-[1.5]">{notice}</p>
          </div>
        )}

        <div className="mx-auto mt-16 grid max-w-3xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card
            className={cn(
              "overflow-hidden rounded-[20px] border-panel-border bg-panel p-0 shadow-panel",
              !isPro && "border-measure-soft/40 bg-measure-dim",
            )}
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
            className={cn(
              "overflow-hidden rounded-[20px] border-panel-border bg-panel p-0 shadow-panel",
              isMonthly && "border-measure-soft/40 bg-measure-dim",
            )}
          >
            {isMonthly && (
              <div className="pointer-events-none flex h-8 items-center justify-center bg-measure-soft text-[11px] font-medium text-canvas">
                Your current plan
              </div>
            )}
            <CardHeader className="px-6 pt-6">
              <CardTitle className="flex items-center gap-2 font-display text-[17px] font-medium">
                Pro
                <Zap className="size-3.5 text-measure-soft" />
              </CardTitle>
              <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                $9
                <span className="ml-1 text-[15px] font-medium tracking-normal text-canvas-muted">
                  /month
                </span>
              </p>
              <CardDescription className="text-canvas-muted">
                Unlimited exports, and your ZIPs stay saved here — re-download
                any of them whenever you like.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6">
              <ul className="space-y-2.5">
                {MONTHLY_FEATURES.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-2.5 text-[15px] leading-[1.45]"
                  >
                    <Check className="mt-0.5 size-4 shrink-0 text-measure-soft" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {isMonthly && plan && (
                <p className="mt-5 text-[13px] leading-[1.5] text-canvas-muted">
                  Keeping {plan.stored} of {plan.storedLimit} ZIPs
                  {plan.stored >= plan.storedLimit
                    ? " — the oldest is dropped when the next one finishes."
                    : "."}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex items-center px-6 pb-6">
              {setup === null ? (
                <Button
                  disabled
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-faint"
                >
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  Checking…
                </Button>
              ) : !proCheckoutReady ? (
                <Button
                  disabled
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-faint"
                >
                  Billing not connected
                </Button>
              ) : isLifetime ? (
                <Button
                  disabled
                  variant="secondary"
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-muted"
                >
                  <Check className="mr-2 size-4" />
                  Lifetime owner
                </Button>
              ) : isMonthly ? (
                <Button
                  onClick={() => openCustomerPortal()}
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
                  onClick={() => buyProNow()}
                  disabled={busy !== null}
                  className="h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90! disabled:cursor-not-allowed"
                >
                  {busy === "checkout" ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : (
                    <Zap className="mr-2 size-4" />
                  )}
                  Upgrade to Pro — $9/mo
                </Button>
              )}
            </CardFooter>
          </Card>

          <Card
            className={cn(
              "overflow-hidden rounded-[20px] border-panel-border bg-panel p-0 shadow-panel",
              isLifetime && "border-measure-soft/40 bg-measure-dim",
            )}
          >
            {isLifetime && (
              <div className="pointer-events-none flex h-8 items-center justify-center bg-measure-soft text-[11px] font-medium text-canvas">
                Your current plan
              </div>
            )}
            <CardHeader className="px-6 pt-6">
              <CardTitle className="flex items-center gap-2 font-display text-[17px] font-medium">
                Lifetime
                <Sparkles className="size-3.5 text-measure-soft" />
              </CardTitle>
              <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                $99
                <span className="ml-1 text-[15px] font-medium tracking-normal text-canvas-muted">
                  once
                </span>
              </p>
              <CardDescription className="text-canvas-muted">
                One payment, unlimited exports, forever. No subscription and no
                renewal — the price never comes up again.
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
              {isLifetime && (
                <p className="mt-5 text-[13px] leading-[1.5] text-canvas-muted">
                  Paid once on{" "}
                  {plan?.lifetimePaidAt
                    ? new Date(plan.lifetimePaidAt).toLocaleDateString()
                    : "your account"}
                  . Nothing renews.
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
              ) : !lifetimeCheckoutReady ? (
                <Button
                  disabled
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-faint"
                >
                  Billing not connected
                </Button>
              ) : isLifetime ? (
                <Button
                  disabled
                  variant="secondary"
                  className="h-auto cursor-not-allowed rounded-full bg-pill px-4 py-1.5 text-[15px] font-medium text-canvas-muted"
                >
                  <Check className="mr-2 size-4" />
                  Owned for life
                </Button>
              ) : isMonthly ? (
                // A subscriber: the portal is where their subscription is
                // managed, and Lifetime stays one click away after cancelling.
                <Button
                  onClick={() => buyNow()}
                  disabled={busy !== null}
                  variant="secondary"
                  className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                >
                  {busy === "checkout" ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : null}
                  Buy Lifetime — $99
                </Button>
              ) : (
                <Button
                  onClick={() => buyNow()}
                  disabled={busy !== null}
                  className="h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90! disabled:cursor-not-allowed"
                >
                  {busy === "checkout" ? (
                    <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                  ) : (
                    <Sparkles className="mr-2 size-4" />
                  )}
                  Buy Lifetime — $99
                </Button>
              )}
            </CardFooter>
          </Card>
        </div>

        {/* An operator note: visible exactly when billing cannot work, which is
            the only time it is useful. */}
        {setup && (!checkoutReady || !webhookReady) && (
          <section className="mx-auto mt-10 max-w-3xl rounded-[16px] border border-measure-soft/40 bg-measure-dim p-6">
            <p className="flex items-center gap-2 font-display text-[16px] font-medium">
              <AlertTriangle className="size-4 text-measure-soft" />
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
                className={lifetimeCheckoutReady ? "text-canvas-muted" : "text-canvas-foreground"}
              >
                <code className="font-mono">POLAR_ACCESS_TOKEN</code> and{" "}
                <code className="font-mono">POLAR_LIFETIME_PRODUCT_ID</code> —{" "}
                {lifetimeCheckoutReady ? "set" : "missing, so checkout can't start"}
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
              and subscribe it to the <code className="font-mono">order.paid</code>,{" "}
              <code className="font-mono">order.refunded</code>, and{" "}
              <code className="font-mono">subscription.*</code> events.
            </p>
          </section>
        )}

        {plan && (
          <section className="mx-auto mt-10 max-w-3xl rounded-[20px] border border-panel-border bg-panel p-6 shadow-panel">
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
                  {isLifetime
                    ? "Lifetime"
                    : isMonthly
                      ? `Pro · ${plan.subscription.status ?? "active"}`
                      : "Free"}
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
                  Saved ZIPs on our servers
                </dt>
                <dd className="mt-1 text-[15px]">
                  {isMonthly
                    ? `${plan.stored} of ${plan.storedLimit} kept`
                    : "Nothing kept — deleted within an hour"}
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
                  Reads your plan straight from Polar. Use it if a payment
                  hasn't appeared here.
                </p>
              </div>
            )}
          </section>
        )}

        <section className="mx-auto mt-20 max-w-3xl">
          <h2 className="font-display text-[24px] font-medium">
            Pro or Lifetime — what each changes
          </h2>
          <p className="mt-3 text-[15px] leading-[1.55] text-canvas-muted">
            Pro ($9/mo) removes the export limits and keeps up to 20 ZIPs saved
            here for re-downloading. Lifetime ($99 once) removes the export
            limits forever, but nothing you export is ever kept on our servers —
            every archive is deleted within an hour.
          </p>
          <ul className="mt-6 space-y-3">
            {PRO_BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex gap-3 rounded-[14px] border border-panel-border bg-panel p-5"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-measure-soft text-canvas">
                  <Check className="size-3.5" />
                </span>
                <span className="text-[15px] leading-[1.5]">{benefit}</span>
              </li>
            ))}
          </ul>

          <h2 className="mt-10 font-display text-[24px] font-medium">
            Pro's storage, in detail
          </h2>
          <ul className="mt-6 space-y-3">
            {MONTHLY_BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex gap-3 rounded-[14px] border border-panel-border bg-panel p-5"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-measure-soft text-canvas">
                  <Check className="size-3.5" />
                </span>
                <span className="text-[15px] leading-[1.5]">{benefit}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="mx-auto mt-16 max-w-3xl text-center text-[13px] leading-[1.6] text-canvas-faint">
          Payments are handled by Polar. Pro is billed monthly and managed in
          Polar's portal; Lifetime is a single payment — there is nothing to
          cancel.
        </p>
    </AppShell>
  );
}
