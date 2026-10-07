import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { useAuth } from "@/hooks/use-auth";
import { UserX } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

interface AuthProps {
  redirectAfterAuth?: string;
}

function resolveRedirectAfterAuth(
  returnTo: string | null,
  fallback = "/export",
) {
  if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
    return returnTo;
  }
  return fallback;
}

function Auth({ redirectAfterAuth }: AuthProps = {}) {
  const { isLoading: authLoading, isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = resolveRedirectAfterAuth(
    searchParams.get("returnTo"),
    redirectAfterAuth,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate(redirect);
    }
  }, [authLoading, isAuthenticated, navigate, redirect]);

  const handleGuestLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await signIn("anonymous");
      navigate(redirect);
    } catch (error) {
      console.error("Guest login error:", error);
      setError(`Failed to sign in as guest: ${error instanceof Error ? error.message : "Unknown error"}`);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas font-sans text-canvas-foreground antialiased">

      {/* Auth Content */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="flex h-full w-full flex-col items-center justify-center">
        <Card className="w-full max-w-[350px] rounded-[20px] border-panel-border bg-panel pb-0 shadow-none">
          <CardHeader className="text-center">
            <div className="flex justify-center">
              <button
                type="button"
                aria-label="Back to Framer Export home"
                className="mx-auto mb-4 mt-4 flex size-11 cursor-pointer items-center justify-center rounded-full bg-pill font-display text-[15px] font-bold text-canvas-foreground transition-colors hover:bg-pill-hover"
                onClick={() => navigate("/")}
              >
                F
              </button>
            </div>
            <CardTitle className="font-display text-[24px] font-medium tracking-[-0.02em]">
              Get Started
            </CardTitle>
            <CardDescription className="text-canvas-muted">
              Sign in as a guest to export a site. No email, no password.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-measure-soft">
                Framer Export is free to use.
              </p>
              <p className="text-[13px] text-canvas-muted">
                Sign in as a guest and export any published Framer site. Your
                archives are not stored on our servers.
              </p>
            </div>

            <Button
              type="button"
              variant="secondary"
              className="h-12 w-full cursor-pointer rounded-full bg-pill! text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
              onClick={handleGuestLogin}
              disabled={isLoading}
            >
              <UserX className="mr-2 size-4" />
              Continue as guest
            </Button>

            {error && (
              <p className="text-[13px] text-destructive">{error}</p>
            )}
          </CardContent>

          <CardFooter className="border-t border-panel-border bg-canvas/40 px-6 py-4 text-center text-[13px] text-canvas-faint">
            <a
              href="https://freebuff.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-canvas-foreground underline-offset-4 transition-colors hover:underline"
            >
              freebuff.com
            </a>
          </CardFooter>
        </Card>
        </div>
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
