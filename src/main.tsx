import '@vly-ai/integrations';
import { Toaster } from "@/components/ui/sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { SquareLoader } from "@/components/ui/square-loader";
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
const Billing = lazy(() => import("./pages/Billing.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));
const Terms = lazy(() => import("./pages/Terms.tsx"));
const Privacy = lazy(() => import("./pages/Privacy.tsx"));
const Contact = lazy(() => import("./pages/Contact.tsx"));
const Updates = lazy(() => import("./pages/Updates.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

// Loading fallback for route transitions: the same square loader the app uses
// for its own waits, so a route swap never flashes a different-looking screen.
function RouteLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <SquareLoader className="h-[22px] w-[22px] text-canvas-faint" />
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
          <div className="flex min-h-screen items-center justify-center bg-canvas p-6 font-sans text-canvas-foreground antialiased">
            <div className="w-full max-w-md rounded-[20px] border border-panel-border bg-panel p-8 text-center">
              <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-info-red/15 text-info-red">
                <AlertTriangle className="size-5" />
              </span>
              <h1 className="mt-6 font-display text-[24px] font-medium tracking-[-0.02em]">
                Something went wrong
              </h1>
              <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                The app hit an unexpected error. Reloading usually clears it.
              </p>
              <p className="mt-3 break-words text-[13px] text-canvas-faint">
                {this.state.message}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-7 h-auto w-full cursor-pointer rounded-full bg-canvas-foreground px-4 py-2 text-[15px] font-medium text-canvas transition-opacity hover:opacity-90"
              >
                Reload the page
              </button>
              {this.state.stack && (
                <details className="mt-5 text-left">
                  <summary className="cursor-pointer text-[13px] text-canvas-faint">
                    Technical details
                  </summary>
                  <pre className="mt-2 max-h-40 overflow-auto rounded-[10px] border border-panel-border bg-canvas p-3 font-mono text-[11px] leading-4 text-canvas-muted">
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
              <Route
                path="/billing"
                element={
                  <RequireAuth
                    title="Sign in to manage your plan"
                    description="Upgrade, switch plans, or view your billing history on Framer Copy."
                  >
                    <Billing />
                  </RequireAuth>
                }
              />
              <Route
                path="/settings"
                element={
                  <RequireAuth
                    title="Sign in to manage your account"
                    description="Update your profile, plan, or sign out."
                  >
                    <Settings />
                  </RequireAuth>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireAuth
                    title="Sign in to view the admin panel"
                    description="The operations panel is private to Framer Copy operators."
                  >
                    <Admin />
                  </RequireAuth>
                }
              />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/updates" element={<Updates />} />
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

  document.title = "Framer Copy";

void bootstrap();
