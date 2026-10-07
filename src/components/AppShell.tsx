import { Logo } from "@/components/Logo";
import type { ReactNode } from "react";
import { Link } from "react-router";

interface AppShellProps {
  children: ReactNode;
  /** Optional account label shown on the right of the header. */
  email?: string;
  /** Optional right-hand slot for extra header actions. */
  actions?: ReactNode;
}

/**
 * The shared frame for signed-in and system pages. Keeps the black-canvas
 * design language used by the marketing site so nothing looks like it belongs
 * to another app.
 */
export function AppShell({ children, email, actions }: AppShellProps) {
  return (
    <div className="min-h-screen bg-canvas font-sans text-canvas-foreground antialiased">
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="absolute inset-0 bg-canvas/80 backdrop-blur-md" />
        <div className="relative mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-6 px-6">
          <Link to="/" className="flex items-center gap-3">
            <Logo className="size-6 rounded-[7px]" />
            <span className="font-display text-[15px] font-bold">
              Framer Export
            </span>
            {email && (
              <span className="hidden truncate text-[13px] text-canvas-faint sm:inline">
                {email}
              </span>
            )}
          </Link>

          <nav className="flex items-center gap-2 text-sm text-canvas-muted">
            {actions}
            <Link
              to="/export"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:bg-pill hover:text-canvas-foreground"
            >
              Exports
            </Link>
            <Link
              to="/settings"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:bg-pill hover:text-canvas-foreground"
            >
              Settings
            </Link>
            <Link
              to="/billing"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:bg-pill hover:text-canvas-foreground"
            >
              Billing
            </Link>
            <Link
              to="/"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:bg-pill hover:text-canvas-foreground"
            >
              Back to site
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-6 pb-32 pt-32 md:pb-44 md:pt-40">{children}</main>

      <footer className="border-t border-panel-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10 text-[13px] text-canvas-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 font-display font-bold text-canvas-foreground">
            <Logo className="size-5 rounded-[6px]" />
            Framer Export
          </span>
          <nav className="flex flex-wrap gap-5">
            <Link to="/terms" className="hover:text-canvas-foreground">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-canvas-foreground">
              Privacy
            </Link>
            <Link to="/contact" className="hover:text-canvas-foreground">
              Contact
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}