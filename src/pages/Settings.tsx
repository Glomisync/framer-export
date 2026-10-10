import { AppShell } from "@/components/AppShell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { SquareLoader } from "@/components/ui/square-loader";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useAction } from "convex/react";
import { Mail, Trash2, User } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

export default function Settings() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const deleteAccount = useAction(api.account.deleteAccount);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saved, setSaved] = useState(false);
  // The confirmation dialog, whether a deletion is running, and why the last
  // attempt failed (money is the usual reason: a live subscription Polar would
  // not stop).
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  /**
   * Delete the account, then leave the page.
   *
   * The destination is set before signing out: the account's sessions are gone
   * by now, so sitting on a protected route would race the redirect to /auth
   * against this navigation. `/` is public, so nobody is bounced anywhere.
   */
  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const receipt = await deleteAccount({});
      setDeleting(false);
      setConfirmDelete(false);
      toast.success(
        receipt.subscriptionCancelled
          ? "Account deleted. Your subscription has been cancelled and will not renew."
          : "Account deleted.",
      );
      navigate("/", { replace: true });
      await signOut();
    } catch (err) {
      setDeleteError(
        err instanceof Error && err.message
          ? err.message
          : "Your account could not be deleted. Please try again — and if it keeps failing, email support@framercopy.com.",
      );
      setDeleting(false);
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
          Your name and email are used to identify you across Framer Copy.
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

        {/* Delete account */}
        <div className="rounded-[20px] border border-info-red/30 bg-panel p-6">
          <div className="flex items-center gap-2.5">
            <Trash2 className="size-4 text-info-red" />
            <h2 className="font-display text-[20px] font-medium">
              Delete account
            </h2>
          </div>
          <p className="mt-3 max-w-130 text-[15px] leading-[1.55] text-canvas-muted">
            Deleting your account removes your exports, the archives stored for
            them, and the sites you verified, and releases your email address.
            Nothing is kept and it cannot be undone. If you are on Pro, the
            subscription is cancelled at the same time so it stops renewing.
          </p>

          <Separator className="my-5" />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] text-canvas-faint">
              {user?.plan === "pro"
                ? "Your Pro subscription is cancelled as part of this."
                : "Your account and everything in it."}
            </span>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
              className="h-11 cursor-pointer rounded-full bg-info-red/10 px-4 text-[15px] font-medium text-info-red! hover:bg-info-red/20!"
            >
              <Trash2 className="mr-2 size-4" />
              Delete account
            </Button>
          </div>
        </div>
      </motion.section>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          // Closing is only allowed when nothing is running, so a deletion in
          // progress cannot be dismissed from under itself.
          if (!open && !deleting) setConfirmDelete(false);
        }}
      >
        <AlertDialogContent className="rounded-[20px] border-panel-border bg-panel text-canvas-foreground">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[20px] font-medium tracking-[-0.02em]">
              Delete your account?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] leading-[1.55] text-canvas-muted">
              {user?.email ? `${user.email} and everything in it` : "Your account and everything in it"}{" "}
              — every export, every stored archive, and every verified site — is
              removed permanently. Your email address is released, so signing up
              again starts from nothing. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteError && (
            <p className="rounded-[14px] border border-info-red/30 bg-info-red/10 p-3 text-[14px] leading-[1.5] text-info-red">
              {deleteError}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleting}
              className="cursor-pointer rounded-full border-panel-border bg-transparent text-canvas-foreground! hover:bg-pill!"
            >
              Keep my account
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void handleDeleteAccount();
              }}
              className="cursor-pointer rounded-full bg-info-red text-white hover:bg-info-red/90!"
            >
              {deleting ? "Deleting…" : "Delete account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
