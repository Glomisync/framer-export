import { Logo } from "@/components/Logo";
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
    label: "Pages per full-site run",
    body: "A whole site in one run. Free accounts get one of those a month, plus single pages.",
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
    body: "The download is a single ZIP you keep on your own machine, so the files stay with you even if the live site changes later.",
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

const LAUNCHES = [
  {
    date: "Shipped Oct 2026",
    badge: "New",
    title: "Ready-to-deploy ZIPs",
    body: "Every archive now opens straight into a deployable folder — index.html at the root, assets beside it. Unzip, point any static host at the folder, and you are live. No reshuffling, no broken paths.",
  },
  {
    date: "Sep 2026",
    title: "Saved archives on Pro",
    body: "Pro accounts keep their last 20 ZIPs on our servers, so a deleted folder on your laptop is no longer a lost export. Re-download any saved archive from the dashboard, any time.",
  },
  {
    date: "Aug 2026",
    title: "25-page full-site runs",
    body: "One run now crawls up to 25 pages — mega-menus, footers, and depth-three routes included — and rewrites every link to resolve inside the archive, not back at the Framer CDN.",
  },
];

const BENEFITS = [
  "Stop stitching pages together by hand",
  "Hand the archive to any host you like",
  "Keep a copy of your site, permanently",
  "Move away from a platform in an afternoon",
];

type PricingPlan = {
  name: string;
  price: string;
  /** Appended to the price, e.g. "/month". */
  priceSuffix?: string;
  note: string;
  featured: boolean;
  badge?: string;
  cta: string;
  features: string[];
};

const PRICING: PricingPlan[] = [
  {
    name: "Free",
    price: "Free",
    note: "Everything you need to get your site out today.",
    featured: false,
    cta: "Start for free",
    features: [
      "5 exports a month",
      "One of them can be a full site",
      "Single-page exports for the rest",
      "Images, fonts, and modules",
      "Download right away — nothing kept on our servers",
    ],
  },
  {
    name: "Pro",
    price: "$9",
    priceSuffix: "/month",
    note: "Unlimited exports, and your ZIPs stay saved here for re-downloading.",
    featured: false,
    badge: "Save your ZIPs",
    cta: "Get Pro — $9/mo",
    features: [
      "Unlimited exports every month",
      "Full-site runs any day, no monthly cap",
      "Up to 20 ZIPs kept on our servers",
      "Re-download any saved ZIP any time",
      "Cancel in Polar's portal whenever you like",
    ],
  },
  {
    name: "Lifetime",
    price: "$99",
    note: "One payment. Unlimited exports, forever — no subscription, no renewals.",
    featured: true,
    badge: "Pay once",
    cta: "Get Lifetime — $99",
    features: [
      "Everything in Free, forever",
      "No export limits, no monthly caps",
      "One-time payment — the price never comes up again",
      "Every archive deleted within an hour",
      "Nothing you build is ever stored on our servers",
    ],
  },
];

/** Section eyebrow + headline pair, matched to the design's H2 ramp. */
function SectionHeading({
  eyebrow,
  title,
  children,
  centered = false,
}: {
  eyebrow: string;
  title: React.ReactNode;
  children?: React.ReactNode;
  centered?: boolean;
}) {
  return (
    <motion.div {...fadeUp} className={centered ? "text-center" : "max-w-3xl"}>
      <p className="text-[13px] font-medium text-measure-soft">{eyebrow}</p>
      <h2 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
        {title}
      </h2>
      {children && (
        <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
          {children}
        </p>
      )}
    </motion.div>
  );
}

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
    <div className="min-h-screen bg-canvas font-sans text-canvas-foreground antialiased">
      {/* Nav */}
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

          <nav className="hidden items-center gap-1 text-sm text-canvas-muted md:flex">
            <a
              href="#included"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:text-canvas-foreground"
            >
              What's included
            </a>
            <a
              href="#compare"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:text-canvas-foreground"
            >
              Comparison
            </a>
            <a
              href="#how"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:text-canvas-foreground"
            >
              How it works
            </a>
            <a
              href="#launches"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:text-canvas-foreground"
            >
              New launches
            </a>
            <a
              href="#pricing"
              className="flex h-8 items-center rounded-full px-3 transition-colors duration-100 hover:text-canvas-foreground"
            >
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={user ? "/export" : "/auth"}
              className="hidden h-8 items-center rounded-full px-3 text-sm text-canvas-muted transition-colors duration-100 hover:text-canvas-foreground sm:flex"
            >
              {user ? "Dashboard" : "Log in"}
            </Link>
            <Button
              asChild
              className="h-8 cursor-pointer rounded-full bg-canvas-foreground! px-4 text-[15px] font-medium text-canvas! hover:opacity-90!"
            >
              <Link to={user ? "/export" : "/auth"}>
                {user ? "Open dashboard" : "Sign up"}
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative isolate flex flex-col items-center space-y-7 bg-canvas px-6 pt-37.5 text-center">
          {/* The warmth the rest of the site closes on, hinted behind the fold-in
              headline so the brand color is felt here, not only at the end. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 left-1/2 -z-1 h-120 max-h-[70vh] w-120 max-w-[92vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,214,10,0.14),transparent_72%)]"
          />
          <h1 className="font-display text-[clamp(42px,6.8vw,98px)] font-bold leading-[0.97] tracking-[-0.04em]">
            Take your Framer
            <br />
            site with you.
          </h1>
          <p className="max-w-130 text-[21px] font-semibold leading-[1.55] text-canvas-muted">
            Paste a published Framer address and download one archive with every{" "}
            <span className="relative inline-block font-medium text-canvas-foreground">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={ROTATING[wordIndex]}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  className="absolute left-0 top-0 w-full bg-measure-soft px-1.5 text-canvas"
                >
                  {ROTATING[wordIndex]}
                </motion.span>
              </AnimatePresence>
              <span className="invisible">{ROTATING[wordIndex]}</span>
            </span>{" "}
            it serves — saved locally and linked together.
          </p>
          <div className="flex items-center gap-3">
            <Button
              asChild
              className="h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90!"
            >
              <Link to={user ? "/export" : "/auth"}>
                Start for free
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
            >
              <a href="#included">See what&apos;s included</a>
            </Button>
          </div>
          <p className="text-[13px] text-canvas-faint">
            Free to use — no credit card, no manual asset hunting.
          </p>
        </section>

        {/* Hero visual — the archive itself */}
        <section className="bg-canvas pt-24 md:pt-32">
          <div className="mx-auto max-w-7xl px-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="overflow-hidden rounded-[10px] border border-canvas-foreground/10"
            >
              <div className="flex items-center justify-between border-b border-panel-border bg-panel px-4 py-3">
                <div className="flex items-center gap-2">
                  <FileArchive className="size-4 text-canvas-muted" />
                  <span className="font-mono text-[13px] text-canvas-muted">
                    your-site.zip
                  </span>
                </div>
                <span className="rounded-full bg-frame/15 px-2 py-0.5 text-[11px] font-medium text-frame">
                  ready
                </span>
              </div>

              <div className="space-y-0.5 bg-canvas p-5 font-mono text-[13px] leading-6">
                {HERO_FILES.map((file, index) => (
                  <motion.div
                    key={`${file.name}-${index}`}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.25, delay: 0.12 + index * 0.045 }}
                    style={{ paddingLeft: `${file.depth * 14}px` }}
                    className={`flex items-center gap-2 ${
                      file.strong
                        ? "font-semibold text-canvas-foreground"
                        : "text-canvas-muted"
                    }`}
                  >
                    <file.icon className="size-3 shrink-0 opacity-60" />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    {file.detail && (
                      <span className="shrink-0 text-canvas-faint">
                        {file.detail}
                      </span>
                    )}
                  </motion.div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-panel-border bg-panel px-4 py-3">
                <span className="text-[13px] text-canvas-muted">
                  15 pages · 127 assets
                </span>
                <span className="text-[13px] font-medium text-canvas-foreground">
                  1003 references resolved · 0 unresolved
                </span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Captured file types */}
        <section className="bg-canvas pt-14 pb-20 md:pb-30">
          <div className="mx-auto max-w-7xl px-6">
            <motion.p
              {...fadeUp}
              className="text-center text-[15px] font-medium text-canvas-faint"
            >
              Every file type captured
            </motion.p>
            <div className="mt-12 grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4">
              {CAPTURED.map(({ icon: Icon, label }) => (
                <motion.div
                  key={label}
                  {...fadeUp}
                  className="flex flex-col items-center gap-4"
                >
                  <span className="flex size-14 items-center justify-center rounded-full bg-pill text-canvas-foreground">
                    <Icon className="size-6" strokeWidth={1.5} />
                  </span>
                  <span className="text-[17px] text-canvas-muted">{label}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Proof */}
        <section className="mx-auto w-full max-w-7xl px-6 py-20 md:py-30">
          <SectionHeading eyebrow="Proof of impact" title={<>Results that speak for themselves.</>}>
            A real export, measured on a real multi-page Framer site.
          </SectionHeading>

          <div className="mt-16 md:mt-24 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {STATS.map((stat) => (
              <motion.div
                key={stat.label}
                {...fadeUp}
                className="flex flex-col gap-2.5 border-t border-panel-border pt-5"
              >
                <p className="font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                  {stat.value}
                </p>
                <p className="text-[13px] font-medium text-canvas-foreground">
                  {stat.label}
                </p>
                <p className="max-w-85 text-[15px] leading-[1.45] text-canvas-muted">
                  {stat.body}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Comparison */}
        <section
          id="compare"
          className="scroll-mt-20 border-y border-panel-border bg-panel/40"
        >
          <div className="mx-auto w-full max-w-7xl px-6 py-20 md:py-30">
            <SectionHeading
              eyebrow="Comparison"
              title={<>Stop saving pages one at a time.</>}
            >
              Manual saves and migration agencies both cost you the same thing:
              the files nobody remembered to grab.
            </SectionHeading>

            <motion.div
              {...fadeUp}
              className="mt-16 md:mt-24 overflow-hidden rounded-[10px] border border-panel-border bg-canvas"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-panel-border">
                      <th className="p-5 font-medium text-canvas-faint">
                        What you get
                      </th>
                      <th className="p-5 font-medium text-canvas-muted">
                        Saving by hand
                      </th>
                      <th className="bg-measure-soft/10 p-5 font-medium text-canvas-foreground">
                        Framer Copy
                      </th>
                      <th className="p-5 font-medium text-canvas-muted">
                        Migration agency
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARISON.map((row) => (
                      <tr
                        key={row.label}
                        className="border-b border-panel-border last:border-0"
                      >
                        <td className="p-5 font-medium">{row.label}</td>
                        <td className="p-5 text-canvas-muted">{row.manual}</td>
                        <td className="bg-measure-soft/10 p-5 font-medium">
                          {row.fe}
                        </td>
                        <td className="p-5 text-canvas-muted">{row.agency}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features */}
        <section
          id="included"
          className="scroll-mt-20 mx-auto w-full max-w-7xl px-6 py-20 md:py-30"
        >
          <SectionHeading
            eyebrow="Everything included"
            title={<>Everything you need to take your site with you.</>}
          >
            We have already done the heavy lifting, so you can focus on where the
            site goes next.
          </SectionHeading>

          <div className="mt-16 md:mt-24 grid gap-10 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <motion.div
                key={feature.title}
                {...fadeUp}
                className="border-t border-panel-border pt-5"
              >
                <h3 className="font-display text-[24px] font-medium">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-[17px] leading-[1.6] text-canvas-muted">
                  {feature.body}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section
          id="how"
          className="scroll-mt-20 border-y border-panel-border bg-panel/40"
        >
          <div className="mx-auto w-full max-w-7xl px-6 py-20 md:py-30">
            <SectionHeading
              eyebrow="How it works"
              title={<>Deep crawl. One archive. Minutes.</>}
            />

            <div className="mt-16 md:mt-24 grid gap-10 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <motion.div
                  key={step.title}
                  {...fadeUp}
                  className="border-t border-panel-border pt-5"
                >
                  <span className="font-mono text-[13px] text-canvas-faint">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-4 font-display text-[24px] font-medium">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-[17px] leading-[1.6] text-canvas-muted">
                    {step.body}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits band */}
        <section className="bg-canvas">
          <div className="mx-auto grid w-full max-w-7xl gap-16 px-6 py-20 md:py-30 lg:grid-cols-2 lg:items-center">
            <motion.div {...fadeUp}>
              <p className="text-[13px] font-medium text-measure-soft">
                The Framer Copy difference
              </p>
              <h2 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
                Built for leaving, not staying.
              </h2>
              <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
                Your site should belong to you. We make sure that when you decide
                to move, nothing gets left behind.
              </p>
            </motion.div>
            <ul className="space-y-4">
              {BENEFITS.map((benefit) => (
                <motion.li key={benefit} {...fadeUp} className="flex gap-3">
                  <Check className="mt-0.5 size-5 shrink-0 text-measure-soft" />
                  <span className="text-[15px] leading-[1.45] text-canvas-muted md:text-[17px]">
                    {benefit}
                  </span>
                </motion.li>
              ))}
            </ul>
          </div>
        </section>

        {/* Testimonial */}
        <section className="mx-auto w-full max-w-7xl px-6 py-20 md:py-30">
          <motion.figure
            {...fadeUp}
            className="mx-auto max-w-3xl rounded-[20px] border border-panel-border bg-panel p-10 text-center"
          >
            <blockquote className="font-display text-[clamp(24px,3vw,40px)] font-semibold leading-[1.1] tracking-[-0.03em]">
              &ldquo;I had been putting off moving off Framer because I assumed the
              files would be unrecoverable. This gave me the whole site in a
              single download, fonts included.&rdquo;
            </blockquote>
            <figcaption className="mt-7 text-[13px]">
              <span className="font-medium">Michael Carter</span>
              <span className="text-canvas-muted"> — Startup Founder</span>
            </figcaption>
          </motion.figure>
        </section>

        {/* New launches */}
        <section
          id="launches"
          className="scroll-mt-20 mx-auto w-full max-w-7xl px-6 py-20 md:py-30"
        >
          <SectionHeading
            eyebrow="New launches"
            title={<>Freshly shipped.</>}
          >
            Framer Copy improves week over week. Here is what landed most
            recently — ready-to-deploy ZIPs lead the list.
          </SectionHeading>

          <div className="mt-16 md:mt-24 grid gap-10 md:grid-cols-3">
            {LAUNCHES.map((launch) => (
              <motion.article
                key={launch.title}
                {...fadeUp}
                className="rounded-[10px] border border-panel-border bg-panel/40 p-6"
              >
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[13px] text-canvas-faint">
                    {launch.date}
                  </p>
                  {"badge" in launch && launch.badge && (
                    <span className="rounded-full bg-measure-soft px-2 py-0.5 text-[11px] font-medium text-canvas">
                      {launch.badge}
                    </span>
                  )}
                </div>
                <h3 className="mt-4 font-display text-[22px] font-medium">
                  {launch.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.55] text-canvas-muted">
                  {launch.body}
                </p>
              </motion.article>
            ))}
          </div>

          <motion.div {...fadeUp} className="mt-12 text-center">
            <Link
              to="/updates"
              className="group inline-flex items-center gap-2 text-[15px] font-medium text-canvas-muted transition-colors hover:text-canvas-foreground"
            >
              View the full changelog
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </motion.div>
        </section>

        {/* Pricing */}
        <section
          id="pricing"
          className="scroll-mt-20 border-y border-panel-border bg-panel/40"
        >
          <div className="mx-auto w-full max-w-7xl px-6 py-20 md:py-30">
            <SectionHeading
              centered
              eyebrow="Pricing"
              title={<>One export. One view. Nothing hidden.</>}
            />

            <div className="mx-auto mt-16 md:mt-24 grid max-w-3xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PRICING.map((plan) => (
                <motion.div
                  key={plan.name}
                  {...fadeUp}
                  className={
                    plan.featured
                      ? "rounded-[10px] border border-measure-soft/40 bg-measure-soft/10 p-8"
                      : "rounded-[10px] border border-panel-border bg-canvas p-8"
                  }
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-[17px] font-medium">
                      {plan.name}
                    </h3>
                    {plan.featured && (
                      <span className="rounded-full bg-measure-soft px-2 py-0.5 text-[11px] font-medium text-canvas">
                        {plan.badge ?? "Pay once"}
                      </span>
                    )}
                  </div>
                  <p className="mt-4 font-display text-[42px] font-bold leading-none tracking-[-0.04em]">
                    {plan.price}
                    {"priceSuffix" in plan && plan.priceSuffix && (
                      <span className="ml-1 text-[15px] font-medium tracking-normal text-canvas-muted">
                        {plan.priceSuffix}
                      </span>
                    )}
                  </p>
                  <p className="mt-2 text-[15px] leading-[1.45] text-canvas-muted">
                    {plan.note}
                  </p>
                  <ul className="mt-6 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex gap-2.5 text-[15px] leading-[1.45]"
                      >
                        <Check className="mt-0.5 size-4 shrink-0 text-measure-soft" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    asChild
                    variant={plan.featured ? "default" : "secondary"}
                    className={
                      plan.featured
                        ? "mt-8 h-auto w-full cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90!"
                        : "mt-8 h-auto w-full cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
                    }
                  >
                    <Link to={user ? "/billing" : "/auth"}>{plan.cta}</Link>
                  </Button>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="relative flex flex-col items-center overflow-hidden bg-canvas px-6 pt-20 md:pt-30 pb-0 text-center">
          <motion.h2
            {...fadeUp}
            className="z-5 font-display text-[clamp(40px,5.6vw,82px)] font-bold leading-[0.97] tracking-[-0.04em]"
          >
            Your site.
            <br />
            In one archive.
          </motion.h2>
          <motion.div {...fadeUp} className="z-5 mt-9 flex items-center gap-3">
            <Button
              asChild
              className="h-auto cursor-pointer rounded-full bg-canvas-foreground! px-4 py-1.5 text-[15px] font-medium text-canvas! hover:opacity-90!"
            >
              <Link to={user ? "/export" : "/auth"}>
                Start for free
                <ArrowRight className="ml-2 size-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              className="h-auto cursor-pointer rounded-full bg-pill! px-4 py-1.5 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
            >
              <a href="#how">See how it works</a>
            </Button>
          </motion.div>
          <div className="z-1 -mt-20 w-[max(100%,64rem)] select-none lg:-mt-16">
            <div
              aria-hidden="true"
              className="h-64 w-full rounded-t-[10px] bg-[radial-gradient(120%_100%_at_50%_100%,rgba(255,214,10,0.35),transparent_70%)]"
            />
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-canvas">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-16 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="flex items-center gap-2 font-display text-[15px] font-bold">
              <Logo className="size-5 rounded-[6px]" />
              Framer Copy
            </p>
            <p className="mt-2 max-w-60 text-[13px] leading-[1.5] text-canvas-muted">
              Download the exact files your published Framer site serves.
            </p>
          </div>
          <div>
            <p className="mb-3 text-sm font-medium text-canvas-foreground">
              Product
            </p>
            <ul className="space-y-2">
              <li>
                <a
                  href="#included"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  What&apos;s included
                </a>
              </li>
              <li>
                <a
                  href="#compare"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Comparison
                </a>
              </li>
              <li>
                <a
                  href="#how"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  How it works
                </a>
              </li>
              <li>
                <a
                  href="#launches"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  New launches
                </a>
              </li>
              <li>
                <Link
                  to="/updates"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Updates
                </Link>
              </li>
              <li>
                <a
                  href="#pricing"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Pricing
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-medium text-canvas-foreground">
              Company
            </p>
            <ul className="space-y-2">
              <li>
                <Link
                  to="/terms"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Terms
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Privacy
                </Link>
              </li>
              <li>
                <Link
                  to="/contact"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Contact
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-medium text-canvas-foreground">
              Account
            </p>
            <ul className="space-y-2">
              <li>
                <Link
                  to="/export"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Dashboard
                </Link>
              </li>
              <li>
                <Link
                  to="/auth"
                  className="text-sm text-canvas-muted transition-colors hover:text-canvas-foreground"
                >
                  Sign in
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 border-t border-panel-border px-6 py-8 text-[13px] text-canvas-faint">
          <span>© {new Date().getFullYear()} Framer Copy</span>
          <span>Export speed, measured on real Framer sites.</span>
        </div>
      </footer>
    </div>
  );
}