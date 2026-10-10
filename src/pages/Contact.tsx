import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Clock, Mail, ShieldCheck } from "lucide-react";
import { Link } from "react-router";

const CHANNELS = [
  {
    icon: Mail,
    title: "General support",
    body: "Questions about exporting a site, or anything else about the service.",
    value: "support@framercopy.com",
    href: "mailto:support@framercopy.com",
  },
  {
    icon: ShieldCheck,
    title: "Legal and privacy",
    body: "Terms of Service, privacy requests, and rights exercises.",
    value: "privacy@framercopy.com",
    href: "mailto:privacy@framercopy.com",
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
            <Link to="/">Back to site</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-6 pb-32 pt-32 md:pb-44 md:pt-40">
        <p className="text-[13px] font-medium text-measure-soft">Contact</p>
        <h1 className="mt-4 max-w-3xl font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
          Talk to a person.
        </h1>
        <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
          There is no ticket robot and no chat widget. Write to us and you will
          get a real answer.
        </p>

        <div className="mt-16 md:mt-24 grid gap-10 md:grid-cols-3">
          {CHANNELS.map(({ icon: Icon, title, body, value, href }) => (
            <div
              key={title}
              className="flex flex-col border-t border-panel-border pt-5"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-pill text-canvas-foreground">
                <Icon className="size-4" />
              </span>
              <h2 className="mt-5 font-display text-[24px] font-medium">
                {title}
              </h2>
              <p className="mt-2 flex-1 text-[17px] leading-[1.6] text-canvas-muted">
                {body}
              </p>
              {href ? (
                <a
                  href={href}
                  className="mt-5 text-[15px] font-medium text-canvas-foreground underline-offset-4 hover:underline"
                >
                  {value}
                </a>
              ) : (
                <p className="mt-5 text-[15px] font-medium text-canvas-foreground">
                  {value}
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="mt-16 rounded-[20px] border border-panel-border bg-panel p-8">
          <h2 className="font-display text-[24px] font-medium">
            Before you write
          </h2>
          <p className="mt-3 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
            Most reports are answered by a quick look at the export itself. The
            detail page for each export lists every file that was captured and
            how many references resolved locally. If a file looks missing,
            telling us the site address and which file saves a round trip.
          </p>
          <Button
            asChild
            className="mt-6 h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90!"
          >
            <Link to="/export">Open your exports</Link>
          </Button>
        </div>
      </main>

      <footer className="border-t border-panel-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10 text-[13px] text-canvas-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 font-display font-bold text-canvas-foreground">
            <Logo className="size-5 rounded-[6px]" />
            Framer Copy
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