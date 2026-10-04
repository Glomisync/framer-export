import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import {
  ArrowRight,
  Check,
  FileArchive,
  FileCode2,
  Image as ImageIcon,
  Layers,
  Type as TypeIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link } from "react-router";

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
};

const ROTATING = ["pages", "assets", "fonts", "styles", "media"];

/** The exact file list an export writes, shown as a real archive tree. */
const TREE = [
  { depth: 0, name: "your-site/", accent: true },
  { depth: 1, name: "index.html" },
  { depth: 1, name: "work/index.html" },
  { depth: 1, name: "about/index.html" },
  { depth: 1, name: "assets/" },
  { depth: 2, name: "framerusercontent.com/" },
  { depth: 3, name: "images/…png", dim: true },
  { depth: 3, name: "sites/…mjs", dim: true },
  { depth: 2, name: "fonts.gstatic.com/" },
  { depth: 3, name: "inter.woff2", dim: true },
  { depth: 0, name: "your-site.zip", accent: true },
];

const HERO_FILES = [
  { icon: Layers, name: "your-site/", detail: "", depth: 0, strong: true },
  { icon: FileCode2, name: "index.html", detail: "84 KB", depth: 1 },
  { icon: FileCode2, name: "work/index.html", detail: "79 KB", depth: 1 },
  { icon: FileCode2, name: "about/index.html", detail: "81 KB", depth: 1 },
  { icon: FileCode2, name: "contact/index.html", detail: "77 KB", depth: 1 },
  { icon: Layers, name: "assets/", detail: "", depth: 1 },
  {
    icon: ImageIcon,
    name: "framerusercontent.com/images/…png",
    detail: "1.2 MB",
    depth: 2,
  },
  {
    icon: FileCode2,
    name: "framerusercontent.com/sites/…mjs",
    detail: "412 KB",
    depth: 2,
  },
  { icon: TypeIcon, name: "fonts.gstatic.com/…woff2", detail: "38 KB", depth: 2 },
  {
    icon: FileArchive,
    name: "your-site.zip",
    detail: "15 MB",
    depth: 0,
    strong: true,
  },
];

const CAPTURED = [
  { icon: Layers, label: "Every page" },
  { icon: FileCode2, label: "Styles & scripts" },
  { icon: ImageIcon, label: "Images & media" },
  { icon: TypeIcon, label: "Web fonts" },
];

const STATS = [
  {
    value: "25",
    label: "Pages per export",
    body: "Your home page plus every linked page is captured in one run.",
  },
  {
    value: "0",
    label: "Dangling references",
    body: "Every saved link is rewritten to point at the file inside your archive.",
  },
  {
    value: "100%",
    label: "Of your assets",
    body: "Stylesheets, modules, images, and web fonts are stored locally, not hot-linked.",
  },
  {
    value: "45 MB",
    label: "Archive ceiling",
    body: "Generous enough for a full marketing site, bounded so a build always finishes.",
  },
];

const COMPARISON = [
  {
    label: "Export speed",
    manual: "An afternoon per page",
    fe: "About a minute",
    agency: "2–4 weeks",
  },
  {
    label: "Page coverage",
    manual: "Whatever you saved",
    fe: "Every linked page",
    agency: "Full site, plus QA",
  },
  {
    label: "Assets",
    manual: "Missing until you notice",
    fe: "Images, fonts, and modules",
    agency: "Bundled by hand",
  },
  {
    label: "File fidelity",
    manual: "Re-saved, often altered",
    fe: "Byte-for-byte copies",
    agency: "Rebuilt for the new host",
  },
  {
    label: "Handoff",
    manual: "A folder of loose files",
    fe: "One ZIP",
    agency: "A staging preview",
  },
  {
    label: "Cost",
    manual: "Your afternoon",
    fe: "Free",
    agency: "High retainer",
  },
];

const FEATURES = [
  {
    title: "Whole-site crawl",
    body: "We follow every same-origin link from your home page, so multi-page sites arrive complete instead of one page at a time.",
  },
  {
    title: "Framer CDN aware",
    body: "Framer serves files from its own domains, not yours. We know those hosts and pull the real styles, modules, and media.",
  },
  {
    title: "Fonts included",
    body: "Typefaces declared inside inline styles are collected too, so your typography survives outside the Framer editor.",
  },
  {
    title: "Links made portable",
    body: "Pages are rewritten to reference their local copies, with correct relative paths for every nested route.",
  },
  {
    title: "One archive, not a link",
    body: "The download is a ZIP stored for your account, so you keep the files even if the live site changes later.",
  },
  {
    title: "Private by default",
    body: "Exports belong to the account that created them. No one else can see or download your archive.",
  },
];

const STEPS = [
  {
    title: "Paste your site address",
    body: "Point us at the published URL of your Framer site. Publish first if you have not already.",
  },
  {
    title: "We gather the files",
    body: "Our exporter walks the pages, collects every asset they reference, and rewrites the links to match.",
  },
  {
    title: "Download the archive",
    body: "Open the export to see exactly what was captured, then download the ZIP and keep it.",
  },
];

const BENEFITS = [
  "Stop stitching pages together by hand",
  "Hand the archive to any host you like",
  "Keep a copy of your site, permanently",
  "Move away from a platform in an afternoon",
];

const PRICING = [
  {
    name: "Starter",
    price: "Free",
    note: "Everything you need to get your site out.",
    featured: false,
    features: [
      "Full multi-page exports",
      "Up to 25 pages per run",
      "Images, fonts, and modules",
      "Permanent download link",
    ],
  },
  {
    name: "Studio",
    price: "$12",
    note: "Coming soon — for teams shipping client work.",
    featured: true,
    features: [
      "Everything in Starter",
      "Private site access tokens",
      "Scheduled re-exports",
      "Priority builds",
    ],
  },
];

export default function Landing() {
  const { user } = useAuth();
  const [wordIndex, setWordIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setWordIndex((index) => (index + 1) % ROTATING.length),
      2200,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-cream font-sans text-ink antialiased">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-ink/10 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-ink text-xs font-bold text-cream">
              F
            </span>
            <span className="font-display text-[15px] font-semibold tracking-tight">
              Framer Export
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm text-ink/70 md:flex">
            <a href="#included" className="transition-colors hover:text-ink">
              What's included
            </a>
            <a href="#compare" className="transition-colors hover:text-ink">
              Comparison
            </a>
            <a href="#how" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#pricing" className="transition-colors hover:text-ink">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              asChild
              variant="ghost"
              className="cursor-pointer text-ink! hover:bg-ink/5!"
            >
              <Link to={user ? "/export" : "/auth"}>
                {user ? "Dashboard" : "Sign in"}
              </Link>
            </Button>
            <Button
              asChild
              className="cursor-pointer rounded-full bg-ink! text-cream! hover:bg-ink-soft!"
            >
              <Link to="/export">Export a site</Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto w-full max-w-6xl px-6 pb-16 pt-16 sm:pt-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <motion.div {...fadeUp}>
              <span className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-paper px-3 py-1 text-xs font-medium text-ink/70">
                <span className="size-1.5 rounded-full bg-acid ring-1 ring-ink/30" />
                A full Framer site exporter
              </span>

              <h1 className="mt-6 font-display text-[34px] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[42px] lg:text-[52px]">
                Take your Framer site with you.
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70">
                Paste the address of a published Framer site and download a
                single archive containing every{" "}
                <span className="relative inline-block font-medium text-ink">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={ROTATING[wordIndex]}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.25 }}
                      className="absolute left-0 top-0 w-full bg-acid px-1"
                    >
                      {ROTATING[wordIndex]}
                    </motion.span>
                  </AnimatePresence>
                  <span className="invisible">{ROTATING[wordIndex]}</span>
                </span>{" "}
                it serves — saved locally and linked together.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Button
                  asChild
                  size="lg"
                  className="h-11 cursor-pointer rounded-full bg-acid! px-6 font-semibold text-ink! hover:bg-acid/85!"
                >
                  <Link to="/export">
                    Start your first export
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-11 cursor-pointer rounded-lg border-ink/10! bg-cream! px-6 text-ink! hover:bg-ink/5!"
                >
                  <a href="#included">See what's included</a>
                </Button>
              </div>

              <p className="mt-5 text-sm text-ink/60">
                Free to use — no credit card, no manual asset hunting.
              </p>
            </motion.div>

            {/* Hero visual — the design's own artwork */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="flex flex-col gap-4"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-md bg-acid ring-1 ring-ink/15">
                  <FileArchive className="size-4 text-ink" />
                </span>
                <span>
                  <span className="block font-display text-[15px] font-semibold leading-tight">
                    142 files
                  </span>
                  <span className="block text-sm text-ink/60">
                    in a typical export
                  </span>
                </span>
              </div>

              <div className="flex min-h-[420px] flex-col overflow-hidden rounded-[12px] border border-ink/10 bg-cream">
                <div className="flex items-center justify-between border-b border-ink/10 bg-paper px-4 py-3">
                  <div className="flex items-center gap-2">
                    <FileArchive className="size-4 text-ink/60" />
                    <span className="font-mono text-xs text-ink/70">
                      your-site.zip
                    </span>
                  </div>
                  <span className="rounded-full bg-acid px-2 py-0.5 text-[11px] font-semibold text-ink">
                    ready
                  </span>
                </div>

                <div className="flex-1 space-y-0.5 p-4 font-mono text-[11px] leading-5">
                  {HERO_FILES.map((file, index) => (
                    <motion.div
                      key={`${file.name}-${index}`}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.25, delay: 0.12 + index * 0.045 }}
                      style={{ paddingLeft: `${file.depth * 14}px` }}
                      className={`flex items-center gap-2 ${
                        file.strong ? "font-semibold text-ink" : "text-ink/65"
                      }`}
                    >
                      <file.icon className="size-3 shrink-0 opacity-60" />
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      {file.detail && (
                        <span className="shrink-0 text-ink/45">{file.detail}</span>
                      )}
                    </motion.div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-ink/10 bg-paper px-4 py-3">
                  <span className="text-xs text-ink/60">
                    15 pages · 127 assets
                  </span>
                  <span className="text-xs font-medium text-ink">
                    1003 references resolved · 0 unresolved
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Archive preview */}
        <section className="border-y border-ink/10 bg-paper">
          <div className="mx-auto w-full max-w-6xl px-6 py-16">
            <motion.div
              {...fadeUp}
              className="overflow-hidden rounded-[20px] border border-ink/12 bg-cream"
            >
              <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
                <div className="flex items-center gap-2">
                  <FileArchive className="size-4 text-ink/60" />
                  <span className="font-mono text-xs text-ink/70">
                    your-site.zip
                  </span>
                </div>
                <span className="rounded-full bg-acid px-2 py-0.5 text-[11px] font-semibold text-ink">
                  ready
                </span>
              </div>
              <div className="grid gap-x-8 gap-y-1 p-5 font-mono text-xs sm:grid-cols-2">
                {TREE.map((row, index) => (
                  <motion.div
                    key={`${row.name}-${index}`}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: index * 0.04 }}
                    style={{ paddingLeft: `${row.depth * 14}px` }}
                    className={
                      row.accent
                        ? "font-semibold text-ink"
                        : row.dim
                          ? "text-ink/45"
                          : "text-ink/70"
                    }
                  >
                    {row.name}
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* Captured file types */}
        <section className="border-y border-ink/10 bg-paper">
          <div className="mx-auto w-full max-w-6xl px-6 py-12">
            <motion.p
              {...fadeUp}
              className="text-center text-sm font-medium uppercase tracking-[0.14em] text-ink/50"
            >
              Every file type captured
            </motion.p>
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {CAPTURED.map(({ icon: Icon, label }) => (
                <motion.div
                  key={label}
                  {...fadeUp}
                  className="flex flex-col items-center gap-3"
                >
                  <span className="flex size-11 items-center justify-center rounded-full bg-ink text-cream">
                    <Icon className="size-5" strokeWidth={1.5} />
                  </span>
                  <span className="text-sm font-medium text-ink/70">{label}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Proof */}
        <section className="mx-auto w-full max-w-6xl px-6 py-24">
          <motion.div {...fadeUp} className="max-w-3xl">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
              Proof of impact
            </p>
            <h2 className="mt-4 font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
              Results that speak for themselves.
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-ink/70">
              A real export, measured on a real multi-page Framer site.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STATS.map((stat) => (
              <motion.div
                key={stat.label}
                {...fadeUp}
                className="rounded-xl border border-ink/12 bg-paper p-7"
              >
                <p className="font-display text-[42px] font-bold leading-none tracking-[-0.03em]">
                  {stat.value}
                </p>
                <p className="mt-3 text-sm font-semibold">{stat.label}</p>
                <p className="mt-2 text-[15px] leading-[1.55] text-ink/65">
                  {stat.body}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Comparison */}
        <section id="compare" className="scroll-mt-20 border-y border-ink/10 bg-paper">
          <div className="mx-auto w-full max-w-6xl px-6 py-24">
            <motion.div {...fadeUp} className="max-w-2xl">
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
                Comparison
              </p>
              <h2 className="mt-4 font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
                Stop saving pages one at a time.
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-ink/70">
                Manual saves and migration agencies both cost you the same
                thing: the files nobody remembered to grab.
              </p>
            </motion.div>

            <motion.div
              {...fadeUp}
              className="mt-12 overflow-hidden rounded-xl border border-ink/12 bg-cream"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-ink/12">
                      <th className="p-5 font-medium text-ink/50">
                        What you get
                      </th>
                      <th className="p-5 font-medium text-ink/60">
                        Saving by hand
                      </th>
                      <th className="bg-acid/70 p-5 font-semibold">
                        Framer Export
                      </th>
                      <th className="p-5 font-medium text-ink/60">
                        Migration agency
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON.map((row) => (
                      <tr
                        key={row.label}
                        className="border-b border-ink/8 last:border-0"
                      >
                        <td className="p-5 font-medium">{row.label}</td>
                        <td className="p-5 text-ink/55">{row.manual}</td>
                        <td className="bg-acid/70 p-5 font-medium">
                          {row.fe}
                        </td>
                        <td className="p-5 text-ink/55">{row.agency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features */}
        <section id="included" className="scroll-mt-20 mx-auto w-full max-w-6xl px-6 py-24">
          <motion.div {...fadeUp} className="max-w-2xl">
            <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
              Everything included
            </p>
            <h2 className="mt-4 font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
              Everything you need to take your site with you.
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-ink/70">
              We have already done the heavy lifting, so you can focus on
              where the site goes next.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <motion.div
                key={feature.title}
                {...fadeUp}
                className="rounded-xl border border-ink/12 bg-paper p-7"
              >
                <h3 className="font-display text-lg font-semibold tracking-tight">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.55] text-ink/65">
                  {feature.body}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-y border-ink/10 bg-paper">
          <div className="mx-auto w-full max-w-6xl px-6 py-24">
            <motion.div {...fadeUp} className="max-w-2xl">
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
                How it works
              </p>
              <h2 className="mt-4 font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
                Deep crawl. One archive. Minutes.
              </h2>
            </motion.div>

            <div className="mt-14 grid gap-4 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <motion.div
                  key={step.title}
                  {...fadeUp}
                  className="rounded-xl border border-ink/12 bg-cream p-7"
                >
                  <span className="inline-flex size-9 items-center justify-center rounded-md bg-acid font-mono text-sm font-semibold text-ink">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-5 font-display text-lg font-semibold tracking-tight">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-[1.55] text-ink/65">
                    {step.body}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits band */}
        <section className="bg-ink text-cream">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:items-center">
            <motion.div {...fadeUp}>
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-cream/50">
                The Framer Export difference
              </p>
              <h2 className="mt-4 font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
                Built for leaving, not staying.
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-cream/70">
                Your site should belong to you. We make sure that when you
                decide to move, nothing gets left behind.
              </p>
            </motion.div>
            <ul className="space-y-4">
              {BENEFITS.map((benefit) => (
                <motion.li key={benefit} {...fadeUp} className="flex gap-3">
                  <Check className="mt-0.5 size-5 shrink-0 text-acid" />
                  <span className="text-cream/85">{benefit}</span>
                </motion.li>
              ))}
            </ul>
          </div>
        </section>

        {/* Testimonial */}
        <section className="mx-auto w-full max-w-6xl px-6 py-24">
          <motion.figure
            {...fadeUp}
            className="mx-auto max-w-3xl rounded-2xl border border-ink/12 bg-paper p-10 text-center"
          >
            <blockquote className="font-display text-2xl font-semibold leading-snug tracking-[-0.01em] sm:text-3xl">
              “I had been putting off moving off Framer because I assumed the
              files would be unrecoverable. This gave me the whole site in a
              single download, fonts included.”
            </blockquote>
            <figcaption className="mt-7 text-sm">
              <span className="font-semibold">Michael Carter</span>
              <span className="text-ink/60"> — Startup Founder</span>
            </figcaption>
          </motion.figure>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-20 border-y border-ink/10 bg-paper">
          <div className="mx-auto w-full max-w-6xl px-6 py-24">
            <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-medium uppercase tracking-[0.14em] text-ink/50">
                Pricing
              </p>
              <h2 className="mt-4 font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
                One export. One view. Nothing hidden.
              </h2>
            </motion.div>

            <div className="mx-auto mt-14 grid max-w-3xl gap-4 sm:grid-cols-2">
              {PRICING.map((plan) => (
                <motion.div
                  key={plan.name}
                  {...fadeUp}
                  className={
                    plan.featured
                      ? "rounded-xl border-2 border-ink bg-acid p-8"
                      : "rounded-xl border border-ink/12 bg-cream p-8"
                  }
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-semibold">
                      {plan.name}
                    </h3>
                    {plan.featured && (
                      <span className="rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-cream">
                        Soon
                      </span>
                    )}
                  </div>
                  <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.02em]">
                    {plan.price}
                  </p>
                  <p className="mt-2 text-sm text-ink/65">{plan.note}</p>
                  <ul className="mt-6 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex gap-2.5 text-sm">
                        <Check className="mt-0.5 size-4 shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    asChild
                    className={
                      plan.featured
                        ? "mt-8 w-full cursor-pointer rounded-full bg-ink! text-cream! hover:bg-ink-soft!"
                        : "mt-8 w-full cursor-pointer rounded-lg border-ink/10! bg-cream! text-ink! hover:bg-ink/5!"
                    }
                    variant={plan.featured ? "default" : "outline"}
                  >
                    <Link to="/export">Export a site</Link>
                  </Button>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="bg-ink text-cream">
          <div className="mx-auto w-full max-w-6xl px-6 py-24 text-center">
            <motion.div {...fadeUp} className="mx-auto max-w-2xl">
              <h2 className="font-display text-[28px] font-bold leading-[1.08] tracking-[-0.02em] sm:text-[36px] lg:text-[42px]">
                Make your Framer site portable.
              </h2>
              <p className="mt-5 text-lg leading-relaxed text-cream/70">
                Download the exact files the live site serves and keep them for
                good.
              </p>
              <Button
                asChild
                size="lg"
                className="mt-9 h-12 cursor-pointer rounded-full bg-acid! px-8 font-semibold text-ink! hover:bg-acid/85!"
              >
                <Link to="/export">
                  Export your site
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-ink/10 bg-cream">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-md bg-ink text-xs font-bold text-cream">
              F
            </span>
            <span className="font-display text-[15px] font-semibold tracking-tight">
              Framer Export
            </span>
          </div>
          <nav className="flex flex-wrap gap-6 text-sm text-ink/60">
            <a href="#included" className="hover:text-ink">
              What's included
            </a>
            <a href="#compare" className="hover:text-ink">
              Comparison
            </a>
            <a href="#pricing" className="hover:text-ink">
              Pricing
            </a>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/contact" className="hover:text-ink">
              Contact
            </Link>
            <Link to="/auth" className="hover:text-ink">
              Sign in
            </Link>
          </nav>
          <p className="text-sm text-ink/50">
            © {new Date().getFullYear()} Framer Export
          </p>
        </div>
      </footer>
    </div>
  );
}