import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router";

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
};

/** A shipped entry in the changelog, newest first. */
type Entry = {
  date: string;
  /** Small pill rendered at the top right of the entry. */
  tag: string;
  /** Gold highlight pill — reserved for full launches. */
  gold?: boolean;
  title: string;
  body: string;
};

/**
 * The changelog itself. Landing page "New launches" links here for the full
 * history; keep this list newest-first and give every entry a date.
 */
const ENTRIES: Entry[] = [
  {
    date: "October 2026",
    tag: "Launch",
    gold: true,
    title: "Ready-to-deploy ZIPs",
    body: "Every archive now opens straight into a deployable folder — index.html at the root, assets beside it. Unzip, point any static host at the folder, and you are live. No reshuffling, no broken paths.",
  },
  {
    date: "September 2026",
    tag: "Improvement",
    title: "Saved archives on Pro",
    body: "Pro accounts keep their last 20 ZIPs on our servers, so a deleted folder on your laptop is no longer a lost export. Re-download any saved archive from the dashboard, any time.",
  },
  {
    date: "August 2026",
    tag: "Improvement",
    title: "25-page full-site runs",
    body: "One run now crawls up to 25 pages — mega-menus, footers, and depth-three routes included — and rewrites every link to resolve inside the archive, not back at the Framer CDN.",
  },
  {
    date: "July 2026",
    tag: "Fix",
    title: "Web fonts declared inside inline styles",
    body: "Some Framer sites declare their typefaces inside inline style attributes rather than stylesheets, which left those pages falling back to system fonts after export. Those declarations are now parsed too, so the whole font family ships in the archive.",
  },
  {
    date: "June 2026",
    tag: "Launch",
    gold: true,
    title: "Framer Copy 1.0",
    body: "Paste a published Framer address, and Framer Copy walks the pages, follows every same-origin link, localises the Framer CDN assets, rewrites the references, and hands you one archive to keep. Free accounts get five exports a month, one of them a full site.",
  },
];

/**
 * The public changelog: what shipped, when, and what changed. Shares the
 * black-canvas shell of the marketing and policy pages so it never reads as
 * a different product.
 */
export default function Updates() {
  return (
    <div className="min-h-screen bg-canvas font-sans text-canvas-foreground antialiased">
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="absolute inset-0 bg-canvas/80 backdrop-blur-md" />
        <div className="relative mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-6 px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-[15px] font-bold"
          >
            <Logo className="size-6 rounded-[7px]" />
            Framer Copy
          </Link>
          <Button
            asChild
            variant="ghost"
            className="h-8 cursor-pointer rounded-full px-3 text-sm font-normal text-canvas-muted! hover:bg-pill hover:text-canvas-foreground!"
          >
            <Link to="/">
              <ArrowLeft className="mr-2 size-4" />
              Back to site
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-6 pt-32 pb-24 md:pt-40 md:pb-30">
        <div className="grid gap-16 lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
          {/* Intro column */}
          <aside className="lg:sticky lg:top-32 lg:self-start">
            <p className="text-[13px] font-medium text-measure-soft">
              Updates
            </p>
            <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
              What we shipped.
            </h1>
            <p className="mt-5 max-w-75 text-[17px] leading-[1.6] text-canvas-muted">
              Everything that changed in Framer Copy, newest first. Watch this
              page for exporter coverage, hosting guides, and the occasional
              full launch.
            </p>
          </aside>

          {/* Changelog entries */}
          <div className="space-y-10">
            {ENTRIES.map((entry) => (
              <motion.article
                key={entry.title}
                {...fadeUp}
                className="border-t border-panel-border pt-8"
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="font-mono text-[13px] text-canvas-faint">
                    {entry.date}
                  </p>
                  <span
                    className={
                      entry.gold
                        ? "rounded-full bg-measure-soft px-2 py-0.5 text-[11px] font-medium text-canvas"
                        : "rounded-full bg-pill px-2 py-0.5 text-[11px] font-medium text-canvas-muted"
                    }
                  >
                    {entry.tag}
                  </span>
                </div>
                <h2 className="mt-4 font-display text-[26px] font-medium tracking-[-0.01em]">
                  {entry.title}
                </h2>
                <p className="mt-2.5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
                  {entry.body}
                </p>
              </motion.article>
            ))}

            <motion.div
              {...fadeUp}
              className="rounded-[10px] border border-panel-border bg-panel/40 p-6"
            >
              <p className="text-[14px] font-medium">
                Older entries? There are none — this is the whole history.
              </p>
              <p className="mt-1.5 text-[13px] leading-[1.5] text-canvas-muted">
                The service launched in June 2026, and every change since has
                landed on this page.
              </p>
            </motion.div>
          </div>
        </div>
      </main>

      <footer className="border-t border-panel-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10 text-[13px] text-canvas-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 font-display font-bold text-canvas-foreground">
            <Logo className="size-5 rounded-[6px]" />
            Framer Copy
          </span>
          <nav className="flex flex-wrap gap-5">
            <Link to="/" className="transition-colors hover:text-canvas-foreground">
              Back to site
            </Link>
            <Link
              to="/terms"
              className="transition-colors hover:text-canvas-foreground"
            >
              Terms
            </Link>
            <Link
              to="/privacy"
              className="transition-colors hover:text-canvas-foreground"
            >
              Privacy
            </Link>
            <Link
              to="/contact"
              className="transition-colors hover:text-canvas-foreground"
            >
              Contact
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
