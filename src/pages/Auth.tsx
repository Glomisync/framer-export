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
import { Input } from "@/components/ui/input";
import { SquareLoader } from "@/components/ui/square-loader";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight, Lock, Mail } from "lucide-react";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

interface AuthProps {
  redirectAfterAuth?: string;
}

/** Signing up and signing in are the same form; only the `flow` differs. */
type Mode = "signUp" | "signIn";

/** Matches the default requirement enforced by the Password provider. */
const MIN_PASSWORD_LENGTH = 8;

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
 * The provider reports failures with terse messages. Translate the two we can
 * explain, and otherwise show what the provider actually said so a real failure
 * is never hidden behind a friendlier-sounding one.
 */
function describeSignInError(error: unknown, mode: Mode): string {
  const message =
    error instanceof Error && error.message
      ? error.message
      : String(error ?? "");

  if (/invalid credentials/i.test(message)) {
    return mode === "signIn"
      ? "That email and password don't match an account. Check them, or create an account instead."
      : "That email already has an account, and the password didn't match it. Sign in instead, or use a different email.";
  }
  if (/already exists|unique/i.test(message)) {
    return "An account already exists for that email. Sign in instead.";
  }
  if (/invalid password/i.test(message)) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`;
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

  const [mode, setMode] = useState<Mode>("signUp");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate(redirect);
    }
  }, [authLoading, isAuthenticated, navigate, redirect]);

  const normalizedEmail = email.trim().toLowerCase();
  const isSignUp = mode === "signUp";

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await signIn("password", {
        email: normalizedEmail,
        password,
        flow: mode,
      });
      navigate(redirect);
    } catch (err) {
      setError(describeSignInError(err, mode));
    } finally {
      setIsSubmitting(false);
    }
  };

  const switchMode = () => {
    setMode(isSignUp ? "signIn" : "signUp");
    setError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas font-sans text-canvas-foreground antialiased">
      <div className="flex flex-1 items-center justify-center px-6 py-16">
        <Card className="w-full max-w-[380px] rounded-[20px] border-panel-border bg-panel pb-0 shadow-none">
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
              {isSignUp ? "Create your account" : "Sign in"}
            </CardTitle>
            <CardDescription className="text-canvas-muted">
              {isSignUp
                ? "You must be at least 13 to use Framer Copy. By continuing, you agree to our Terms and Privacy Policy."
                : "Welcome back. Pick up where your last export left off."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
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

              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-canvas-faint" />
                <Input
                  type="password"
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  placeholder={
                    isSignUp
                      ? `Password — at least ${MIN_PASSWORD_LENGTH} characters`
                      : "Password"
                  }
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting}
                  className="h-12 rounded-full border-panel-border bg-canvas! pl-10 text-[15px] text-canvas-foreground! placeholder:text-canvas-faint!"
                />
              </div>

              <Button
                type="submit"
                variant="secondary"
                className="h-12 w-full cursor-pointer rounded-full bg-pill! text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                ) : (
                  <ArrowRight className="mr-2 size-4" />
                )}
                {isSignUp ? "Create account" : "Sign in"}
              </Button>
            </form>

            {error && <p className="text-[13px] text-destructive">{error}</p>}

            <button
              type="button"
              className="w-full cursor-pointer text-center text-[13px] text-canvas-muted transition-colors hover:text-canvas-foreground"
              onClick={switchMode}
              disabled={isSubmitting}
            >
              {isSignUp
                ? "Already have an account? Sign in"
                : "New to Framer Copy? Create an account"}
            </button>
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
