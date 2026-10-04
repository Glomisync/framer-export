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
 * The shared frame for signed-in and system pages. Keeps the cream/ink brand
 * used by the marketing site so nothing looks like it belongs to another app.
 */
export function AppShell({ children, email, actions }: AppShellProps) {
  return (
    <div className="min-h-screen bg-cream font-sans text-ink antialiased">
      <header className="sticky top-0 z-50 border-b border-ink/10 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-6 px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-ink text-xs font-bold text-cream">
              F
            </span>
            <span className="font-display text-[15px] font-semibold tracking-tight">
              Framer Export
            </span>
            {email && (
              <span className="hidden truncate text-sm text-ink/50 sm:inline">
                {email}
              </span>
            )}
          </Link>

          <nav className="flex items-center gap-5 text-sm text-ink/60">
            {actions}
            <Link to="/" className="transition-colors hover:text-ink">
              Back to site
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-12">{children}</main>

      <footer className="border-t border-ink/10">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-10 text-sm text-ink/60 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-display font-semibold text-ink">
            Framer Export
          </span>
          <nav className="flex flex-wrap gap-5">
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/contact" className="hover:text-ink">
              Contact
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}