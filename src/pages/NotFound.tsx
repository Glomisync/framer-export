import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { ArrowLeft, FileArchive, Globe, Home } from "lucide-react";
import { Link } from "react-router";

const SUGGESTIONS = [
  {
    icon: Globe,
    label: "Your exports",
    body: "Every archive you have created.",
    to: "/export",
  },
  {
    icon: Home,
    label: "Home",
    body: "What Framer Export does and what it captures.",
    to: "/",
  },
];

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-cream font-sans text-ink antialiased">
      <header className="border-b border-ink/10">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-ink text-xs font-bold text-cream">
              F
            </span>
            <span className="font-display text-[15px] font-semibold tracking-tight">
              Framer Export
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-paper px-3 py-1 text-xs font-medium text-ink/70">
            <FileArchive className="size-3.5" />
            404
          </span>

          <h1 className="mt-6 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[42px]">
            This page isn&rsquo;t in the archive
          </h1>
          <p className="mx-auto mt-4 max-w-md text-lg leading-relaxed text-ink/70">
            The address you followed doesn&rsquo;t exist. It may have moved, or
            the export it pointed to was removed.
          </p>

          <Button
            asChild
            className="mt-9 h-11 cursor-pointer gap-2 rounded-full bg-ink! px-6 text-cream! hover:bg-ink-soft!"
          >
            <Link to="/">
              <ArrowLeft className="size-4" />
              Back to home
            </Link>
          </Button>

          <div className="mx-auto mt-14 grid max-w-2xl gap-4 text-left sm:grid-cols-2">
            {SUGGESTIONS.map(({ icon: Icon, label, body, to }) => (
              <Link
                key={to}
                to={to}
                className="group rounded-xl border border-ink/12 bg-paper p-6 transition-colors hover:border-ink/25"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-ink text-cream">
                  <Icon className="size-4" />
                </span>
                <p className="mt-4 font-display text-lg font-semibold tracking-tight">
                  {label}
                </p>
                <p className="mt-1.5 text-[15px] leading-[1.55] text-ink/65">
                  {body}
                </p>
              </Link>
            ))}
          </div>
        </motion.div>
      </main>

      <footer className="border-t border-ink/10">
        <div className="mx-auto flex w-full max-w-5xl items-center px-6 py-8 text-sm text-ink/50">
          © {new Date().getFullYear()} Framer Export
        </div>
      </footer>
    </div>
  );
}