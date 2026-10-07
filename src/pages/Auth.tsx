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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight, Loader2, Mail } from "lucide-react";
import { type FormEvent, Suspense, useEffect, useState } from "react";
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

  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate(redirect);
    }
  }, [authLoading, isAuthenticated, navigate, redirect]);

  const normalizedEmail = email.trim().toLowerCase();

  const handleSendCode = async (event: FormEvent) => {
    event.preventDefault();
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await signIn("email-otp", { email: normalizedEmail });
      setStep("code");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send the sign-in code.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify = async (event: FormEvent) => {
    event.preventDefault();
    if (code.trim().length < 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await signIn("email-otp", { email: normalizedEmail, code: code.trim() });
      navigate(redirect);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "That code is not valid.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas font-sans text-canvas-foreground antialiased">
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
                {step === "email" ? "Sign in" : "Check your email"}
              </CardTitle>
              <CardDescription className="text-canvas-muted">
                {step === "email"
                  ? "Enter your email and we'll send you a 6-digit code."
                  : `We sent a code to ${normalizedEmail}.`}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {step === "email" ? (
                <form className="space-y-3" onSubmit={handleSendCode}>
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

                  <Button
                    type="submit"
                    variant="secondary"
                    className="h-12 w-full cursor-pointer rounded-full bg-pill! text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : (
                      <ArrowRight className="mr-2 size-4" />
                    )}
                    Send code
                  </Button>
                </form>
              ) : (
                <form className="space-y-3" onSubmit={handleVerify}>
                  <div className="flex justify-center">
                    <InputOTP
                      maxLength={6}
                      value={code}
                      onChange={setCode}
                      disabled={isSubmitting}
                    >
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                        <InputOTPSlot index={3} />
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>

                  <Button
                    type="submit"
                    variant="secondary"
                    className="h-12 w-full cursor-pointer rounded-full bg-pill! text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <Loader2 className="mr-2 size-4 animate-spin" />
                    ) : (
                      <ArrowRight className="mr-2 size-4" />
                    )}
                    Verify and continue
                  </Button>

                  <button
                    type="button"
                    className="w-full cursor-pointer text-center text-[13px] text-canvas-muted transition-colors hover:text-canvas-foreground"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError(null);
                    }}
                    disabled={isSubmitting}
                  >
                    Use a different email
                  </button>
                </form>
              )}

              {error && <p className="text-[13px] text-destructive">{error}</p>}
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
