import { Logo } from "@/components/Logo";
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
    <div className="flex min-h-screen flex-col bg-canvas font-sans text-canvas-foreground antialiased">
      <header className="fixed inset-x-0 top-0 z-50">
        <div className="absolute inset-0 bg-canvas/80 backdrop-blur-md" />
        <div className="relative mx-auto flex h-16 w-full max-w-7xl items-center px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-[15px] font-bold"
          >
            <Logo className="size-6 rounded-[7px]" />
            Framer Export
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center px-6 pt-32 pb-32 md:pt-40 md:pb-44 text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-pill px-3 py-1 text-[11px] font-medium text-canvas-muted">
            <FileArchive className="size-3.5" />
            404
          </span>

          <h1 className="mt-6 font-display text-[clamp(40px,5.6vw,82px)] font-bold leading-[0.97] tracking-[-0.04em]">
            This page isn&rsquo;t
            <br />
            in the archive.
          </h1>
          <p className="mx-auto mt-6 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
            The address you followed doesn&rsquo;t exist. It may have moved, or
            the export it pointed to was removed.
          </p>

          <Button
            asChild
            className="mt-9 h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90!"
          >
            <Link to="/">
              <ArrowLeft className="mr-2 size-4" />
              Back to home
            </Link>
          </Button>

          <div className="mx-auto mt-16 grid max-w-3xl gap-10 text-left sm:grid-cols-2">
            {SUGGESTIONS.map(({ icon: Icon, label, body, to }) => (
              <Link
                key={to}
                to={to}
                className="group border-t border-panel-border pt-5 transition-colors hover:border-canvas-foreground/30"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-pill text-canvas-foreground">
                  <Icon className="size-4" />
                </span>
                <p className="mt-4 font-display text-[24px] font-medium">
                  {label}
                </p>
                <p className="mt-2 text-[15px] leading-[1.55] text-canvas-muted">
                  {body}
                </p>
              </Link>
            ))}
          </div>
        </motion.div>
      </main>

      <footer className="border-t border-panel-border">
        <div className="mx-auto flex max-w-7xl items-center px-6 py-8 text-[13px] text-canvas-faint">
          © {new Date().getFullYear()} Framer Export
        </div>
      </footer>
    </div>
  );
}