import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import logo from "@/assets/logo.svg";
import {
  ArrowRight,
  Check,
  Code2,
  FileArchive,
  Image as ImageIcon,
  Layers,
  MousePointerClick,
  Type,
} from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router";

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
};

const INCLUDED = [
  {
    icon: Layers,
    title: "Every page",
    body: "Your home page and each linked page are captured and laid out so the archive works offline.",
  },
  {
    icon: Code2,
    title: "Styles and scripts",
    body: "The stylesheets and JavaScript the live site loads, saved alongside the markup that needs them.",
  },
  {
    icon: ImageIcon,
    title: "Images and media",
    body: "Photography, illustrations, icons, and video posters referenced anywhere on the site.",
  },
  {
    icon: Type,
    title: "Fonts",
    body: "Web fonts are included, so typography renders exactly as it does on the published site.",
  },
];

const STEPS = [
  {
    number: "01",
    title: "Paste your site address",
    body: "Point Framer Export at the published URL of your Framer site. Publish first if you have not already.",
  },
  {
    number: "02",
    title: "We gather the files",
    body: "The exporter walks your pages and collects every asset they reference, without altering a single byte.",
  },
  {
    number: "03",
    title: "Download the archive",
    body: "When the build finishes, download a single ZIP with the whole site ready to host anywhere.",
  },
];

const TREE = [
  { depth: 0, name: "my-studio.framer.website/" },
  { depth: 1, name: "index.html" },
  { depth: 1, name: "work/index.html" },
  { depth: 1, name: "about/index.html" },
  { depth: 1, name: "assets/" },
  { depth: 2, name: "styles/main.css" },
  { depth: 2, name: "images/hero.jpg" },
  { depth: 2, name: "fonts/inter.woff2" },
];

export default function Landing() {
  const { isAuthenticated } = useAuth();
  const primaryHref = isAuthenticated ? "/export" : "/auth?returnTo=%2Fexport";

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src={logo} alt="Framer Export" className="size-7 rounded-md" />
            <span className="text-sm font-semibold tracking-tight">Framer Export</span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            <a href="#included" className="transition-colors hover:text-foreground">
              What you get
            </a>
            <a href="#how" className="transition-colors hover:text-foreground">
              How it works
            </a>
            <a href="#pricing" className="transition-colors hover:text-foreground">
              Pricing
            </a>
          </nav>
          <div className="flex items-center gap-2">
            {!isAuthenticated && (
              <Button asChild variant="ghost" size="sm" className="cursor-pointer">
                <Link to="/auth?returnTo=%2Fexport">Sign in</Link>
              </Button>
            )}
            <Button asChild size="sm" className="cursor-pointer gap-1.5">
              <Link to={primaryHref}>
                {isAuthenticated ? "Open dashboard" : "Start an export"}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-border/70">
        <div className="mx-auto w-full max-w-6xl px-6 py-24 md:py-32">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="max-w-2xl"
          >
            <Badge variant="outline" className="mb-6 font-normal text-muted-foreground">
              For Framer users
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
              Take your Framer site
              <br />
              with you.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground md:text-lg">
              Framer Export copies a published Framer site — every page, style,
              script, image, and font — into one clean archive you can host
              anywhere. No rebuild, no re-linking, no missing assets.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="cursor-pointer gap-2">
                <Link to={primaryHref}>
                  Export my site
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="cursor-pointer">
                <a href="#how">See how it works</a>
              </Button>
            </div>
          </motion.div>

          {/* Archive preview */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="mt-16 grid gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 sm:grid-cols-[1.1fr_1fr]"
          >
            <div className="bg-background p-6">
              <div className="mb-4 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <FileArchive className="size-3.5" />
                my-studio.framer.website.zip
              </div>
              <ul className="space-y-2 font-mono text-xs leading-6 text-muted-foreground">
                {TREE.map((node) => (
                  <li key={node.name} style={{ paddingLeft: node.depth * 16 }}>
                    {node.name}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col justify-between gap-6 bg-background p-6">
              <div className="space-y-4">
                <div className="flex items-baseline justify-between border-b border-border/70 pb-3">
                  <span className="text-sm text-muted-foreground">Pages</span>
                  <span className="text-sm font-semibold">3</span>
                </div>
                <div className="flex items-baseline justify-between border-b border-border/70 pb-3">
                  <span className="text-sm text-muted-foreground">Assets</span>
                  <span className="text-sm font-semibold">24</span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-muted-foreground">Archive size</span>
                  <span className="text-sm font-semibold">6.2 MB</span>
                </div>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                A summary like this is saved with every export, so you always know
                what went into the download.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Included */}
      <section id="included" className="border-b border-border/70">
        <div className="mx-auto w-full max-w-6xl px-6 py-24">
          <motion.div {...fadeUp} transition={{ duration: 0.5 }}>
            <h2 className="max-w-lg text-3xl font-bold tracking-tight md:text-4xl">
              A complete copy, not a screenshot
            </h2>
            <p className="mt-4 max-w-xl text-muted-foreground">
              The export preserves the structure of your site so the result renders
              the way it did when you published it.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 sm:grid-cols-2">
            {INCLUDED.map((item, index) => (
              <motion.div
                key={item.title}
                {...fadeUp}
                transition={{ duration: 0.4, delay: index * 0.05 }}
                className="bg-background p-7"
              >
                <item.icon className="size-4 text-muted-foreground" strokeWidth={1.5} />
                <h3 className="mt-4 text-sm font-semibold tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {item.body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-b border-border/70">
        <div className="mx-auto w-full max-w-6xl px-6 py-24">
          <motion.h2
            {...fadeUp}
            transition={{ duration: 0.5 }}
            className="text-3xl font-bold tracking-tight md:text-4xl"
          >
            Three steps, one archive
          </motion.h2>
          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <motion.div
                key={step.number}
                {...fadeUp}
                transition={{ duration: 0.4, delay: index * 0.08 }}
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">
                    {step.number}
                  </span>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <h3 className="mt-5 text-base font-semibold tracking-tight">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {step.body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="border-b border-border/70">
        <div className="mx-auto w-full max-w-6xl px-6 py-24">
          <motion.div {...fadeUp} transition={{ duration: 0.5 }}>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Simple pricing
            </h2>
            <p className="mt-4 max-w-xl text-muted-foreground">
              Start free while you evaluate your export. Upgrade when you are ready
              to ship.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 md:grid-cols-2">
            <motion.div
              {...fadeUp}
              transition={{ duration: 0.4 }}
              className="bg-background p-8"
            >
              <h3 className="text-sm font-semibold tracking-tight">Starter</h3>
              <p className="mt-4 text-3xl font-bold tracking-tight">Free</p>
              <p className="mt-2 text-sm text-muted-foreground">
                For a first look at what your site contains.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
                {["Unlimited export previews", "Page and asset summary", "ZIP download"].map(
                  (line) => (
                    <li key={line} className="flex items-center gap-2">
                      <Check className="size-3.5 text-foreground" strokeWidth={2} />
                      {line}
                    </li>
                  ),
                )}
              </ul>
              <Button asChild className="mt-8 w-full cursor-pointer">
                <Link to={primaryHref}>Start exporting</Link>
              </Button>
            </motion.div>

            <motion.div
              {...fadeUp}
              transition={{ duration: 0.4, delay: 0.06 }}
              className="bg-background p-8"
            >
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold tracking-tight">Studio</h3>
                <Badge variant="secondary" className="font-normal">
                  Coming soon
                </Badge>
              </div>
              <p className="mt-4 text-3xl font-bold tracking-tight">$12</p>
              <p className="mt-2 text-sm text-muted-foreground">
                For teams exporting client sites regularly.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
                {[
                  "Larger site and asset limits",
                  "Export history across projects",
                  "Priority builds",
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2">
                    <Check className="size-3.5 text-foreground" strokeWidth={2} />
                    {line}
                  </li>
                ))}
              </ul>
              <Button variant="outline" disabled className="mt-8 w-full">
                Notify me
              </Button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section>
        <div className="mx-auto w-full max-w-6xl px-6 py-24">
          <motion.div
            {...fadeUp}
            transition={{ duration: 0.5 }}
            className="rounded-xl border border-border/70 p-10 md:p-14"
          >
            <MousePointerClick
              className="size-5 text-muted-foreground"
              strokeWidth={1.5}
            />
            <h2 className="mt-6 max-w-xl text-3xl font-bold tracking-tight md:text-4xl">
              Your site, in a folder you own
            </h2>
            <p className="mt-4 max-w-lg text-muted-foreground">
              Sign in, paste your address, and download the archive. It takes about
              a minute.
            </p>
            <Button asChild size="lg" className="mt-8 cursor-pointer gap-2">
              <Link to={primaryHref}>
                {isAuthenticated ? "Open dashboard" : "Create your account"}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-6 py-10 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="Framer Export" className="size-6 rounded-md" />
            <span className="text-sm font-medium tracking-tight">Framer Export</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Built for Framer users. Export only sites you have the right to copy.
          </p>
        </div>
      </footer>
    </div>
  );
}
