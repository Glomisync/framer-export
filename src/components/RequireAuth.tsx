import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight, Loader2, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";

/**
 * Wraps a route that requires a signed-in user.
 *
 * Signed-out visitors used to be bounced straight to `/auth`, which left them
 * on a bare sign-in form with no idea which page they had asked for or why they
 * were moved. The block is now stated on the page they landed on, and sign-in
 * still returns them to it via `returnTo`. Pass `redirectImmediately` for a
 * route where the bounce really is the better experience.
 */
export function RequireAuth({
  children,
  title = "Sign in to continue",
  description = "This page is only available to signed-in users.",
  redirectImmediately = false,
}: {
  children: ReactNode;
  /** Headline on the blocked screen. */
  title?: string;
  /** Says what the visitor gets by signing in. */
  description?: string;
  /** Skip the explanation and go straight to `/auth`. */
  redirectImmediately?: boolean;
}) {
  const { isLoading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream font-sans text-ink">
        <Loader2 className="size-6 animate-spin text-ink/50" />
        <p className="text-sm text-ink/50">Checking your session…</p>
      </main>
    );
  }

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}`;
    const signInHref = `/auth?returnTo=${encodeURIComponent(returnTo)}`;

    if (redirectImmediately) {
      return <Navigate to={signInHref} replace />;
    }

    return (
      <main className="flex min-h-screen items-center justify-center bg-cream px-6 py-16 font-sans text-ink antialiased">
        <div className="w-full max-w-md rounded-xl border border-ink/12 bg-paper p-8 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-ink text-cream">
            <Lock className="size-5" />
          </span>
          <h1 className="mt-6 font-display text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          <p className="mt-2 text-[15px] leading-[1.55] text-ink/70">{description}</p>
          <p className="mt-4 text-sm text-ink/55">
            You&rsquo;ll come straight back to this page once you&rsquo;re
            signed in.
          </p>

          <Button
            onClick={() => navigate(signInHref)}
            className="mt-7 h-11 w-full cursor-pointer gap-2 rounded-full bg-ink! text-cream! hover:bg-ink-soft!"
          >
            Sign in
            <ArrowRight className="size-4" />
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigate("/")}
            className="mt-2 w-full cursor-pointer text-ink! hover:bg-ink/5!"
          >
            Back to home
          </Button>
        </div>
      </main>
    );
  }

  return children;
}