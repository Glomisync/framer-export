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
 * Shared shell for the policy documents. Keeps the cream/ink brand, adds a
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
          </Link>
          <Button
            asChild
            variant="ghost"
            className="cursor-pointer text-ink! hover:bg-ink/5!"
          >
            <Link to="/">
              <ArrowLeft className="size-4" />
              Back to site
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-16">
        <div className="grid gap-12 lg:grid-cols-[220px_1fr]">
          {/* Contents */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">
              On this page
            </p>
            <nav className="mt-4 space-y-2 border-l border-ink/12 pl-4">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block text-sm leading-snug text-ink/60 transition-colors hover:text-ink"
                >
                  {section.heading}
                </a>
              ))}
            </nav>
          </aside>

          {/* Document */}
          <article className="min-w-0">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
              Legal
            </p>
            <h1 className="mt-3 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">
              {title}
            </h1>
            <p className="mt-3 text-sm text-ink/60">Last updated: {updated}</p>
            <p className="mt-7 text-lg leading-relaxed text-ink/75">{intro}</p>

            <div className="mt-12 space-y-12">
              {sections.map((section) => (
                <section key={section.id} id={section.id}>
                  <h2 className="font-display text-[22px] font-semibold tracking-tight">
                    {section.heading}
                  </h2>
                  <div className="mt-3 space-y-4 text-[15px] leading-[1.65] text-ink/75">
                    {section.body}
                  </div>
                </section>
              ))}
            </div>
          </article>
        </div>
      </main>

      <footer className="border-t border-ink/10">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-6 py-10 text-sm text-ink/60 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-display font-semibold text-ink">
            Framer Export
          </span>
          <nav className="flex flex-wrap gap-5">
            <Link to="/terms" className="hover:text-ink">
              Terms of Service
            </Link>
            <Link to="/privacy" className="hover:text-ink">
              Privacy Policy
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