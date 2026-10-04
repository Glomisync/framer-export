import { Button } from "@/components/ui/button";
import { Clock, Mail, ShieldCheck } from "lucide-react";
import { Link } from "react-router";

const CHANNELS = [
  {
    icon: Mail,
    title: "General support",
    body: "Questions about exporting a site, or anything else about the service.",
    value: "hello@example.com",
    href: "mailto:hello@example.com",
  },
  {
    icon: ShieldCheck,
    title: "Legal and privacy",
    body: "Terms of Service, privacy requests, and rights exercises.",
    value: "legal@example.com",
    href: "mailto:legal@example.com",
  },
  {
    icon: Clock,
    title: "Response time",
    body: "We aim to reply within two business days. Reports about a broken export are prioritised.",
    value: "Monday to Friday",
    href: null,
  },
];

export default function Contact() {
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
            <Link to="/">Back to site</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-20">
        <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
          Contact
        </p>
        <h1 className="mt-3 max-w-2xl font-display text-[34px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">
          Talk to a person.
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink/70">
          There is no ticket robot and no chat widget. Write to us and you will
          get a real answer.
        </p>

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {CHANNELS.map(({ icon: Icon, title, body, value, href }) => (
            <div
              key={title}
              className="flex flex-col rounded-xl border border-ink/12 bg-paper p-7"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-ink text-cream">
                <Icon className="size-4" />
              </span>
              <h2 className="mt-5 font-display text-lg font-semibold tracking-tight">
                {title}
              </h2>
              <p className="mt-2 flex-1 text-[15px] leading-[1.55] text-ink/65">
                {body}
              </p>
              {href ? (
                <a
                  href={href}
                  className="mt-5 text-sm font-medium underline underline-offset-4"
                >
                  {value}
                </a>
              ) : (
                <p className="mt-5 text-sm font-medium">{value}</p>
              )}
            </div>
          ))}
        </div>

        <div className="mt-14 rounded-xl border border-ink/12 bg-paper p-8">
          <h2 className="font-display text-xl font-semibold tracking-tight">
            Before you write
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-[1.65] text-ink/70">
            Most reports are answered by a quick look at the export itself. The
            detail page for each export lists every file that was captured and
            how many references resolved locally. If a file looks missing,
            telling us the site address and which file saves a round trip.
          </p>
          <Button
            asChild
            className="mt-6 cursor-pointer rounded-full bg-ink! px-6 text-cream! hover:bg-ink-soft!"
          >
            <Link to="/export">Open your exports</Link>
          </Button>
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