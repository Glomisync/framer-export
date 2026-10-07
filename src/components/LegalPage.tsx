import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

export interface LegalSection {
  id: string;
  heading: string;
  body: ReactNode;
}

interface LegalPageProps {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}

/**
 * Shared shell for the policy documents. Keeps the black-canvas design, adds a
 * sticky contents list so long documents stay navigable, and returns the reader
 * to the marketing site.
 */
export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: LegalPageProps) {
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
            Framer Export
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

      <main className="mx-auto w-full max-w-7xl px-6 pb-32 pt-32 md:pb-44 md:pt-40">
        <div className="grid gap-12 lg:grid-cols-[220px_1fr]">
          {/* Contents */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-[13px] font-medium text-canvas-faint">
              On this page
            </p>
            <nav className="mt-4 space-y-2 border-l border-panel-border pl-4">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block text-sm leading-snug text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  {section.heading}
                </a>
              ))}
            </nav>
          </aside>

          {/* Document */}
          <article className="min-w-0">
            <p className="text-[13px] font-medium text-measure-soft">Legal</p>
            <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
              {title}
            </h1>
            <p className="mt-3 text-[13px] text-canvas-faint">
              Last updated: {updated}
            </p>
            <p className="mt-7 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
              {intro}
            </p>

            <div className="mt-16 space-y-12">
              {sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-24 border-t border-panel-border pt-8"
                >
                  <h2 className="font-display text-[24px] font-medium">
                    {section.heading}
                  </h2>
                  <div className="mt-3 max-w-130 space-y-4 text-[17px] leading-[1.6] text-canvas-muted">
                    {section.body}
                  </div>
                </section>
              ))}
            </div>
          </article>
        </div>
      </main>

      <footer className="border-t border-panel-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10 text-[13px] text-canvas-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 font-display font-bold text-canvas-foreground">
            <Logo className="size-5 rounded-[6px]" />
            Framer Export
          </span>
          <nav className="flex flex-wrap gap-5">
            <Link to="/terms" className="hover:text-canvas-foreground">
              Terms of Service
            </Link>
            <Link to="/privacy" className="hover:text-canvas-foreground">
              Privacy Policy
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