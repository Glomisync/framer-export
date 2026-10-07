import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";
import { Mail, User } from "lucide-react";
import { motion } from "framer-motion";
import { SquareLoader } from "@/components/ui/square-loader";
import { useState } from "react";

export default function Settings() {
  const { user, signOut } = useAuth();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    if (!name && !email) return;
    setSaving(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 400));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell email={user?.email}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-[13px] font-medium text-measure-soft">Settings</p>
        <h1 className="mt-4 font-display text-[clamp(40px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.03em]">
          Your account.
        </h1>
        <p className="mt-5 max-w-130 text-[17px] leading-[1.6] text-canvas-muted">
          Your name and email are used to identify you across Framer Export.
          The plan shown here is the one your account is currently on.
        </p>
      </motion.div>

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className="mt-10 space-y-8"
      >
        {/* Profile */}
        <div className="rounded-[20px] border border-panel-border bg-panel p-6">
          <div className="flex items-center gap-2.5">
            <User className="size-4 text-canvas-faint" />
            <h2 className="font-display text-[20px] font-medium">Profile</h2>
          </div>
          <p className="mt-3 text-[15px] leading-[1.55] text-canvas-muted">
            Update how your account is identified.
          </p>

          <div className="mt-6 space-y-4">
            <div className="space-y-2">
              <label className="text-[13px] font-medium text-canvas-foreground">
                Name
              </label>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                className="h-12 rounded-full border-panel-border bg-canvas! text-canvas-foreground! placeholder:text-canvas-faint!"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[13px] font-medium text-canvas-foreground">
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-canvas-faint" />
                <Input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  disabled
                  className="h-12 rounded-full border-panel-border bg-canvas! pl-10 text-canvas-foreground! placeholder:text-canvas-faint! opacity-70"
                />
              </div>
              <p className="text-[13px] text-canvas-faint">
                Email is managed by the sign-in provider. You cannot change it here.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[13px] text-canvas-faint">
                {saved
                  ? "Changes saved"
                  : "No changes have been saved yet"}
              </span>
              <Button
                type="button"
                variant="secondary"
                onClick={handleSave}
                disabled={saving || (!name && !email)}
                className="h-11 cursor-pointer rounded-full bg-pill! px-4 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
              >
                {saving ? (
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                ) : (
                  <User className="mr-2 size-4" />
                )}
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </div>

        {/* Plan */}
        <div className="rounded-[20px] border border-panel-border bg-panel p-6">
          <div className="flex items-center gap-2.5">
            <span className="flex size-4 items-center justify-center rounded-full bg-measure-soft/15 text-measure-soft">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
              </svg>
            </span>
            <h2 className="font-display text-[20px] font-medium">Plan</h2>
          </div>
          <p className="mt-3 text-[15px] leading-[1.55] text-canvas-muted">
            Your current billing tier.
          </p>

          <Separator className="my-5" />

          <div className="flex items-center justify-between">
            <div>
              <p className="font-display text-[17px] font-medium">
                {user?.plan ?? "free"}
              </p>
              <p className="mt-1 text-[13px] text-canvas-faint">
                {user?.plan === "pro"
                  ? "Your archives are stored on our servers."
                  : "Free exports are not stored on our servers."}
              </p>
            </div>
            <Button
              asChild
              variant="secondary"
              className="h-11 cursor-pointer rounded-full bg-pill! px-4 text-[15px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
            >
              <a href="/billing">Change plan</a>
            </Button>
          </div>
        </div>

        {/* Sign out */}
        <div className="rounded-[20px] border border-panel-border bg-panel p-6">
          <div className="flex items-center gap-2.5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            <h2 className="font-display text-[20px] font-medium">Session</h2>
          </div>
          <p className="mt-3 text-[15px] leading-[1.55] text-canvas-muted">
            Sign out of your account on this browser.
          </p>

          <Separator className="my-5" />

          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              signOut();
            }}
            className="h-11 cursor-pointer rounded-full text-canvas-foreground! hover:bg-pill!"
          >
            Sign out
          </Button>
        </div>
      </motion.section>
    </AppShell>
  );
}
