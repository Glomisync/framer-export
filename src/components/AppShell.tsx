import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";
import { useQuery } from "convex/react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router";
import { CreditCard, FileArchive, Settings2, ShieldCheck } from "lucide-react";
import { api } from "@/convex/_generated/api";

interface AppShellProps {
  children: ReactNode;
  /** Optional account label shown in the header, and used for the avatar. */
  email?: string;
  /** Optional right-hand slot for extra header actions. */
  actions?: ReactNode;
}

/** The sections of the signed-in product, in the order they appear. */
const NAV = [
  { to: "/export", label: "Exports", icon: FileArchive },
  { to: "/settings", label: "Settings", icon: Settings2 },
  { to: "/billing", label: "Billing", icon: CreditCard },
] as const;

/**
 * The dashboard's admin section link.
 *
 * Shown only when the signed-in account's own `role` is "admin". The value is
 * read from the account row itself, which nothing a browser can call changes —
 * promotions happen through the owner-gated setup mutation or the Convex
 * dashboard — so a member cannot talk their tab into appearing. The panel at
 * /admin is guarded independently on the server either way.
 */
function AdminNavLink({
  to,
  title,
  icon: Icon,
}: {
  to: string;
  title: string;
  icon: typeof ShieldCheck;
}) {
  // Reactive, so a freshly-promoted admin sees the link without a reload, and
  // a demoted account loses it just as quickly.
  const user = useQuery(api.users.currentUser);

  // Hidden until the account row says "admin" — including while auth and the
  // row resolve, so nobody is ever flashed the link by accident.
  if (user?.role !== "admin") return null;

  return (
    <NavLink
      to={to}
      title={title}
      className={({ isActive }) =>
        cn(
          "flex h-9 shrink-0 items-center gap-2 rounded-full px-3 transition-colors duration-150",
          isActive
            ? "bg-pill text-canvas-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
            : "text-canvas-muted hover:bg-pill/60 hover:text-canvas-foreground",
        )
      }
    >
      <Icon className="size-4" />
      <span className="hidden sm:inline">Admin</span>
    </NavLink>
  );
}

/** The first letter of an address, for the avatar. */
function initialOf(email: string): string {
  return email.trim().charAt(0).toUpperCase() || "•";
}

/**
 * The shared frame for signed-in and system pages. Keeps the black-canvas
 * design language used by the marketing site so nothing looks like it belongs
 * to another app.
 *
 * The header states where you are — the current section is a filled pill — and
 * who you are: the account chip carries the address and links to Settings. A
 * hairline and a deeper blur appear only once the page has scrolled, so at the
 * top of a page the header reads as part of the canvas rather than a bar
 * resting on it.
 */
export function AppShell({ children, email, actions }: AppShellProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-canvas font-sans text-canvas-foreground antialiased">
      <header className="fixed inset-x-0 top-0 z-50">
        <div
          className={cn(
            "absolute inset-0 border-b transition-[background-color,border-color,backdrop-filter] duration-200",
            scrolled
              ? "border-panel-border bg-canvas/85 backdrop-blur-xl"
              : "border-transparent bg-canvas/60 backdrop-blur-md",
          )}
        />
        <div className="relative mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2.5"
              aria-label="Framer Copy home"
            >
              <Logo className="size-6 rounded-[7px]" />
              <span className="hidden font-display text-[15px] font-bold sm:inline">
                Framer Copy
              </span>
            </Link>
          </div>

          <nav
            className="no-scrollbar flex items-center gap-1 overflow-x-auto text-sm"
            aria-label="Account"
          >
            {actions}
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    "flex h-9 shrink-0 items-center gap-2 rounded-full px-3 transition-colors duration-150",
                    isActive
                      ? "bg-pill text-canvas-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]"
                      : "text-canvas-muted hover:bg-pill/60 hover:text-canvas-foreground",
                  )
                }
              >
                <Icon className="size-4" />
                <span className="hidden sm:inline">{label}</span>
              </NavLink>
            ))}
            <AdminNavLink to="/admin" title="Operator panel" icon={ShieldCheck} />
            <Link
              to="/"
              className="hidden h-9 shrink-0 items-center rounded-full px-3 text-canvas-muted transition-colors duration-150 hover:bg-pill/60 hover:text-canvas-foreground lg:flex"
            >
              Back to site
            </Link>

            {email && (
              <Link
                to="/settings"
                title={email}
                className="ml-1 hidden min-w-0 items-center gap-2.5 rounded-full border border-panel-border bg-panel/80 py-1 pl-1 pr-3.5 transition-colors duration-150 hover:border-canvas-foreground/20 hover:bg-pill md:flex"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-measure-soft/15 font-display text-[12px] font-semibold text-measure-soft">
                  {initialOf(email)}
                </span>
                <span className="max-w-44 truncate text-[13px] text-canvas-muted">
                  {email}
                </span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-6 pb-32 pt-32 md:pb-44 md:pt-40">
        {children}
      </main>

      <footer className="border-t border-panel-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10 text-[13px] text-canvas-muted sm:flex-row sm:items-center sm:justify-between">
          <Link
            to="/"
            className="flex items-center gap-2 font-display font-bold text-canvas-foreground"
          >
            <Logo className="size-5 rounded-[6px]" />
            Framer Copy
          </Link>
          <div className="flex flex-wrap items-center gap-5">
            <nav className="flex flex-wrap gap-5" aria-label="Legal">
              <Link to="/terms" className="transition-colors hover:text-canvas-foreground">
                Terms
              </Link>
              <Link to="/privacy" className="transition-colors hover:text-canvas-foreground">
                Privacy
              </Link>
              <Link to="/contact" className="transition-colors hover:text-canvas-foreground">
                Contact
              </Link>
            </nav>
            <span className="text-canvas-faint">
              © {new Date().getFullYear()} Framer Copy
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
