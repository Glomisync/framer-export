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
import { api } from "@/convex/_generated/api";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { SquareLoader } from "@/components/ui/square-loader";
import { useAuth } from "@/hooks/use-auth";
import { getDeviceIdentity } from "@/lib/deviceFingerprint";
import { useMutation } from "convex/react";
import { AlertTriangle, ArrowRight, Laptop, Lock, Mail, RefreshCw, ShieldAlert } from "lucide-react";
import { motion } from "framer-motion";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

interface AuthProps {
  redirectAfterAuth?: string;
}

/**
 * Signing up and signing in share a form; the reset flows are their own two
 * steps, because a reset is: ask for a code, then hand back the code and the new
 * password.
 */
type Mode = "signUp" | "signIn" | "resetRequest" | "resetVerify";

/** Matches the default requirement enforced by the Password provider. */
const MIN_PASSWORD_LENGTH = 8;

/** How many digits the reset code has, matching the provider that sends it. */
const RESET_CODE_LENGTH = 6;

function resolveRedirectAfterAuth(
  returnTo: string | null,
  fallback = "/export",
) {
  if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
    return returnTo;
  }
  return fallback;
}

/**
 * The provider reports failures with terse messages. Translate the ones we can
 * explain, and otherwise show what the provider actually said so a real failure
 * is never hidden behind a friendlier-sounding one.
 */
function describeSignInError(error: unknown, mode: Mode): string {
  const raw =
    error instanceof Error && error.message
      ? error.message
      : String(error ?? "");

  // A thrown Convex error arrives wrapped in a request id and "Uncaught
  // Error:". The sentence after that is the part worth showing someone.
  const message = raw.includes("Uncaught Error: ")
    ? raw.split("Uncaught Error: ").pop()!.trim()
    : raw;

  if (/invalid credentials/i.test(message)) {
    return mode === "resetVerify"
      ? "That code has expired. Ask for a new one and try again."
      : mode === "signIn"
        ? "That email and password don't match an account. Check them, or create an account instead."
        : "That email already has an account, and the password didn't match it. Sign in instead, or use a different email.";
  }
  if (/already exists|unique/i.test(message)) {
    return "An account already exists for that email. Sign in instead.";
  }
  if (/invalid password/i.test(message)) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
  }
  if (/invalid ?account ?id/i.test(message)) {
    // A reset code can only be sent for an email that already has an account.
    //
    // This does tell a visitor whether an address is registered, which the
    // sign-up form already does when it says an account exists. Saying it
    // plainly is the kinder trade: the alternative leaves someone with a
    // forgotten password waiting for a code that was never sent. The line below
    // is the one to change if that trade should go the other way.
    return "No Framer Copy account uses that email. Create one instead — it takes a moment.";
  }
  if (/could not verify code/i.test(message)) {
    return "That code isn't right, or it has expired. Ask for a new one.";
  }
  if (/different email address/i.test(message)) {
    return "That code belongs to a different email address. Ask for a new code for this one.";
  }

  return message || "Something went wrong. Please try again.";
}

function Auth({ redirectAfterAuth }: AuthProps = {}) {
  const { isLoading: authLoading, isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = resolveRedirectAfterAuth(
    searchParams.get("returnTo"),
    redirectAfterAuth,
  );

  const checkDevice = useMutation(api.deviceGuard.checkDevice);
  const bindDevice = useMutation(api.deviceGuard.bindDevice);

  const [mode, setMode] = useState<Mode>("signUp");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * The device guard's verdict, set when a form's first submit is refused.
   * Null means "no refusal seen yet", and the notice replaces the submit area
   * until a different mode is picked so the refusal cannot be retried blindly.
   */
  const [deviceBlocked, setDeviceBlocked] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate(redirect);
    }
  }, [authLoading, isAuthenticated, navigate, redirect]);

  const normalizedEmail = email.trim().toLowerCase();
  const isSignUp = mode === "signUp";
  const isResetRequest = mode === "resetRequest";
  const isResetVerify = mode === "resetVerify";
  const isReset = isResetRequest || isResetVerify;

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setCode("");
    setPassword("");
    setDeviceBlocked(null);
  };

  const emailLooksValid = () =>
    normalizedEmail.length > 0 && normalizedEmail.includes("@");

  /** Sign in, sign up, or hand back a reset code — all through the provider. */
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!emailLooksValid()) {
      setError("Enter a valid email address.");
      return;
    }

    if (isSubmitting) return;

    setIsSubmitting(true);
    setError(null);

    // ---- Device guard: one account per device --------------------
    //
    // Before anything touches the auth provider the device identity goes to
    // the server, which answers from stored bindings whether this browser is
    // already holding its one account under a different email. A refusal
    // stops the request here, so no shared/password code ever leaks whether
    // an address exists — the refusal is about the device, not the account.
    if (!isResetVerify) {
      try {
        const identity = await getDeviceIdentity();
        if (identity) {
          const verdict = await checkDevice({
            fingerprintHash: identity.fingerprintHash,
            deviceSecret: identity.secret,
            email: normalizedEmail,
          });
          if (verdict.status === "device_taken") {
            setDeviceBlocked(
              verdict.boundEmail
                ? "This device is already linked to another Framer Copy account. Sign in with that account, or email support to move the link."
                : "This device is already linked to another Framer Copy account.",
            );
            setIsSubmitting(false);
            return;
          }
        }
        // No identity at all (fingerprinting blocked): the guard cannot see
        // anything, and the auth flow proceeds as it did before this rule.
      } catch {
        // A guard failure is never a reason to lock someone out of auth.
      }
    }
    setIsSubmitting(false);

    if (isResetRequest) {
      setIsSubmitting(true);
      setError(null);
      try {
        // This emails a code. The account is left untouched until the code
        // comes back verified, so nothing changes if this email was wrong.
        await signIn("password", {
          email: normalizedEmail,
          flow: "reset",
        });
        setPassword("");
        setCode("");
        setMode("resetVerify");
      } catch (err) {
        setError(describeSignInError(err, mode));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (code.length !== RESET_CODE_LENGTH && isResetVerify) {
      setError(`Enter the ${RESET_CODE_LENGTH}-digit code from the email.`);
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      if (isResetVerify) {
        // Verifying the code is also the sign-in: the provider sets the new
        // password, signs this session in, and ends the others.
        await signIn("password", {
          email: normalizedEmail,
          code,
          newPassword: password,
          flow: "reset-verification",
        });
      } else {
        await signIn("password", {
          email: normalizedEmail,
          password,
          flow: mode,
        });
      }

      // Auth succeeded: record (or refresh) this device's binding to the
      // account. Best-effort — a failure here must not undo the sign-in the
      // user just completed.
      const identity = await getDeviceIdentity().catch(() => null);
      if (identity) {
        await bindDevice({
          fingerprintHash: identity.fingerprintHash,
          deviceSecret: identity.secret,
        }).catch(() => undefined);
      }

      navigate(redirect);
    } catch (err) {
      setError(describeSignInError(err, mode));
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = isSignUp
    ? "Create your account"
    : isResetRequest
      ? "Reset your password"
      : isResetVerify
        ? "Check your email"
        : "Sign in";

  const description = isSignUp
    ? "You must be at least 13 to use Framer Copy. By continuing, you agree to our Terms and Privacy Policy."
    : isResetRequest
      ? "Enter the email you signed up with and we'll send a six-digit code."
      : isResetVerify
        ? `We sent a code to ${normalizedEmail || "your email"}. It works for 15 minutes and only for that address.`
        : "Welcome back. Pick up where your last export left off.";

  const submitLabel = isSignUp
    ? "Create account"
    : isResetRequest
      ? "Send reset code"
      : isResetVerify
        ? "Set new password"
        : "Sign in";

  return (
    <div className="min-h-screen flex flex-col bg-canvas font-sans text-canvas-foreground antialiased">
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-6 py-16">
        {/* The same warm halo the marketing site closes on, so signing in feels
            like walking into the same room the landing page built. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-150 max-h-[80vh] w-150 max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,214,10,0.13),transparent_72%)]"
        />
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[380px]"
        >
        <Card className="w-full rounded-[20px] border-panel-border bg-panel pb-0 shadow-none">
          <CardHeader className="text-center">
            <div className="flex justify-center">
              <button
                type="button"
                aria-label="Back to Framer Copy home"
                className="mx-auto mb-4 mt-4 flex cursor-pointer items-center justify-center rounded-[14px] transition-opacity hover:opacity-80"
                onClick={() => navigate("/")}
              >
                <Logo className="size-11" />
              </button>
            </div>
            <CardTitle className="font-display text-[24px] font-medium tracking-[-0.02em]">
              {title}
            </CardTitle>
            <CardDescription className="text-canvas-muted">
              {description}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {deviceBlocked ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3 rounded-[14px] border border-info-red/30 bg-info-red/10 p-4">
                  <ShieldAlert className="mt-0.5 size-5 shrink-0 text-info-red" />
                  <div className="space-y-1">
                    <p className="text-[14px] font-medium text-canvas-foreground">
                      This device is already in use
                    </p>
                    <p className="text-[13px] leading-[1.55] text-canvas-muted">
                      {deviceBlocked}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-11 w-full cursor-pointer rounded-full bg-pill! text-[14px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                    onClick={() => navigate("/")}
                  >
                    <Laptop className="mr-2 size-4" />
                    Back to home
                  </Button>
                  <p className="text-center text-[12px] text-canvas-faint">
                    One account per device keeps free exports fair. If this is
                    your computer and someone else used it, contact us on the
                    Contact page and we can move the link.
                  </p>
                </div>
              </div>
            ) : (
              <>
            <form className="space-y-3" onSubmit={handleSubmit}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-canvas-faint" />
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isSubmitting}
                  className="h-12 rounded-full border-panel-border bg-canvas! pl-10 text-[15px] text-canvas-foreground! placeholder:text-canvas-faint!"
                />
              </div>

              {isResetVerify && (
                <div className="flex justify-center py-1">
                  <InputOTP
                    maxLength={RESET_CODE_LENGTH}
                    value={code}
                    onChange={(value) => setCode(value.replace(/\D/g, ""))}
                    disabled={isSubmitting}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    containerClassName="gap-1.5"
                  >
                    <InputOTPGroup className="gap-1.5">
                      {Array.from({ length: RESET_CODE_LENGTH }, (_, index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="size-11 rounded-[10px] border border-panel-border bg-canvas! font-display text-[19px] data-[active=true]:border-measure-soft data-[active=true]:ring-measure-soft/40"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              )}

              {!isResetRequest && (
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-canvas-faint" />
                  <Input
                    type="password"
                    autoComplete={
                      isSignUp || isResetVerify ? "new-password" : "current-password"
                    }
                    placeholder={
                      isResetVerify
                        ? `New password — at least ${MIN_PASSWORD_LENGTH} characters`
                        : isSignUp
                          ? `Password — at least ${MIN_PASSWORD_LENGTH} characters`
                          : "Password"
                    }
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={isSubmitting}
                    className="h-12 rounded-full border-panel-border bg-canvas! pl-10 text-[15px] text-canvas-foreground! placeholder:text-canvas-faint!"
                  />
                </div>
              )}

              {mode === "signIn" && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="cursor-pointer text-[13px] text-canvas-muted underline-offset-4 transition-colors hover:text-canvas-foreground hover:underline"
                    onClick={() => switchMode("resetRequest")}
                    disabled={isSubmitting}
                  >
                    Forgot your password?
                  </button>
                </div>
              )}

              <Button
                type="submit"
                variant="secondary"
                className="h-12 w-full cursor-pointer rounded-full bg-pill! text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                ) : isResetVerify ? (
                  <RefreshCw className="mr-2 size-4" />
                ) : (
                  <ArrowRight className="mr-2 size-4" />
                )}
                {submitLabel}
              </Button>
            </form>

            {error && (
              <div className="flex items-start gap-2.5 rounded-[12px] border border-info-red/30 bg-info-red/10 p-3">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-info-red" />
                <p className="text-[13px] leading-[1.5] text-canvas-foreground">
                  {error}
                </p>
              </div>
            )}

            {isReset && (
              <div className="space-y-2 text-center">
                {isResetVerify && (
                  <button
                    type="button"
                    className="w-full cursor-pointer text-[13px] text-canvas-muted transition-colors hover:text-canvas-foreground"
                    onClick={() => switchMode("resetRequest")}
                    disabled={isSubmitting}
                  >
                    Didn't get it? Send a new code
                  </button>
                )}
                <button
                  type="button"
                  className="w-full cursor-pointer text-center text-[13px] text-canvas-muted transition-colors hover:text-canvas-foreground"
                  onClick={() => switchMode("signIn")}
                  disabled={isSubmitting}
                >
                  Back to sign in
                </button>
              </div>
            )}

            {!isReset && (
              <button
                type="button"
                className="w-full cursor-pointer text-center text-[13px] text-canvas-muted transition-colors hover:text-canvas-foreground"
                onClick={() => switchMode(isSignUp ? "signIn" : "signUp")}
                disabled={isSubmitting}
              >
                {isSignUp
                  ? "Already have an account? Sign in"
                  : "New to Framer Copy? Create an account"}
              </button>
            )}
              </>
            )}
          </CardContent>

          <CardFooter className="border-t border-panel-border bg-canvas/40 px-6 py-4 text-center text-[13px] text-canvas-faint">
            <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <a
                href="/terms"
                className="text-canvas-muted underline-offset-4 transition-colors hover:text-canvas-foreground"
              >
                Terms
              </a>
              <span className="text-canvas-faint">·</span>
              <a
                href="/privacy"
                className="text-canvas-muted underline-offset-4 transition-colors hover:text-canvas-foreground"
              >
                Privacy
              </a>
            </p>
          </CardFooter>
        </Card>
        </motion.div>
      </div>
    </div>
  );
}

export default function AuthPage(props: AuthProps) {
  return (
    <Suspense>
      <Auth {...props} />
    </Suspense>
  );
}
