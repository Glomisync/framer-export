import '@vly-ai/integrations';
import { Toaster } from "@/components/ui/sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { VlyToolbar } from "../vly-toolbar-readonly.tsx";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { AlertTriangle } from "lucide-react";
import { ConvexReactClient } from "convex/react";
import React, { StrictMode, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router";
import "./index.css";

// Lazy load route components for better code splitting
const Landing = lazy(() => import("./pages/Landing.tsx"));
const AuthPage = lazy(() => import("./pages/Auth.tsx"));
const Export = lazy(() => import("./pages/Export.tsx"));
const ExportDetail = lazy(() => import("./pages/ExportDetail.tsx"));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));
const Contact = lazy(() => import("./pages/Contact.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

// Simple loading fallback for route transitions
function RouteLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-pulse text-muted-foreground">Loading...</div>
    </div>
  );
}

/** Silent error boundary — if VlyToolbar crashes it renders nothing instead of
 *  crashing the whole app (e.g. hook errors in the browser runtime). */
class ToolbarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn("[VlyToolbar] Caught error, toolbar disabled:", err.message);
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Hard guard so runtime errors never leave the preview as a blank page. */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string; stack: string }
> {
  state = { hasError: false, message: "", stack: "" };
  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error.message || "Unknown runtime error",
      stack: error.stack || "",
    };
  }
  componentDidCatch(err: Error) {
    console.error("[Preview] Root crash:", err);
  }
  render() {if (this.state.hasError) {
        return (
          <div className="flex min-h-screen items-center justify-center bg-cream p-6 font-sans text-ink antialiased">
            <div className="w-full max-w-md rounded-xl border border-ink/12 bg-paper p-8 text-center">
              <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-ink text-cream">
                <AlertTriangle className="size-5" />
              </span>
              <h1 className="mt-6 font-display text-xl font-semibold tracking-tight">
                Something went wrong
              </h1>
              <p className="mt-2 text-[15px] leading-[1.55] text-ink/70">
                The app hit an unexpected error. Reloading usually clears it.
              </p>
              <p className="mt-3 break-words text-xs text-ink/50">
                {this.state.message}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-7 h-11 w-full cursor-pointer rounded-full bg-ink px-6 text-cream transition-colors hover:bg-ink-soft"
              >
                Reload the page
              </button>
              {this.state.stack && (
                <details className="mt-5 text-left">
                  <summary className="cursor-pointer text-xs text-ink/50">
                    Technical details
                  </summary>
                  <pre className="mt-2 max-h-40 overflow-auto rounded border border-ink/12 bg-cream p-2 text-[10px] leading-4 text-ink/60">
                    {this.state.stack}
                  </pre>
                </details>
              )}
            </div>
          </div>
        );
      }
    return this.props.children;
  }
}

const deploymentUrl = import.meta.env.VITE_CONVEX_URL as string;
const convex = new ConvexReactClient(deploymentUrl);

/**
 * A hibernated Convex deployment drops the first connection while it wakes,
 * which the auth provider surfaces as "TypeError: Failed to fetch" and which
 * takes the whole app down. Pinging the deployment before we render absorbs
 * that cold start; a reachable deployment answers on the first try.
 */
async function warmUpDeployment(): Promise<void> {
  if (!deploymentUrl) return;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const response = await fetch(`${deploymentUrl}/version`);
      if (response.ok) return;
    } catch {
      // Still waking up, or briefly offline. Keep trying within our budget.
    }
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
}



function RouteSyncer() {
  const location = useLocation();
  useEffect(() => {
    window.parent.postMessage(
      { type: "iframe-route-change", path: location.pathname },
      "*",
    );
  }, [location.pathname]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "navigate") {
        if (event.data.direction === "back") window.history.back();
        if (event.data.direction === "forward") window.history.forward();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return null;
}


async function bootstrap() {
  await warmUpDeployment();
  createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootErrorBoundary>
      <ToolbarErrorBoundary>
        <VlyToolbar />
      </ToolbarErrorBoundary>
      <ConvexAuthProvider client={convex}>
        <BrowserRouter>
          <RouteSyncer />
          <Suspense fallback={<RouteLoading />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route
                path="/auth"
                element={<AuthPage redirectAfterAuth="/export" />}
              />
              <Route
                path="/export"
                element={
                  <RequireAuth
                    title="Sign in to export a Framer site"
                    description="Your exports and their downloads live here."
                  >
                    <Export />
                  </RequireAuth>
                }
              />
              <Route
                path="/export/:exportId"
                element={
                  <RequireAuth
                    title="Sign in to view this export"
                    description="Export details and downloads are private to your account."
                  >
                    <ExportDetail />
                  </RequireAuth>
                }
              />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/dashboard" element={<Navigate to="/export" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster />
      </ConvexAuthProvider>
    </RootErrorBoundary>
  </StrictMode>,
  );
}

void bootstrap();
