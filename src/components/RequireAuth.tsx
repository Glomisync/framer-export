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
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas font-sans text-canvas-foreground">
        <Loader2 className="size-6 animate-spin text-canvas-faint" />
        <p className="text-sm text-canvas-faint">Checking your session…</p>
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
      <main className="flex min-h-screen items-center justify-center bg-canvas px-6 py-16 font-sans text-canvas-foreground antialiased">
        <div className="w-full max-w-md rounded-[20px] border border-panel-border bg-panel p-8 text-center">
          <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-pill text-canvas-foreground">
            <Lock className="size-5" />
          </span>
          <h1 className="mt-6 font-display text-[24px] font-medium tracking-[-0.02em]">
            {title}
          </h1>
          <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
            {description}
          </p>
          <p className="mt-4 text-[13px] text-canvas-faint">
            You&rsquo;ll come straight back to this page once you&rsquo;re
            signed in.
          </p>

          <Button
            onClick={() => navigate(signInHref)}
            className="mt-7 h-auto w-full cursor-pointer rounded-full bg-canvas-foreground! px-4 py-2 text-[15px] font-medium text-canvas! hover:opacity-90!"
          >
            Sign in
            <ArrowRight className="ml-2 size-4" />
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigate("/")}
            className="mt-2 w-full cursor-pointer rounded-full text-canvas-muted! hover:bg-pill hover:text-canvas-foreground!"
          >
            Back to home
          </Button>
        </div>
      </main>
    );
  }

  return children;
}