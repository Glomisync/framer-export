import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { SectionCard } from "@/components/SectionCard";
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
import { SquareLoader } from "@/components/ui/square-loader";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { useAction, useMutation } from "convex/react";
import { Check, CreditCard, LogOut, Mail, ShieldAlert, User } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

export default function Settings() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const deleteAccount = useAction(api.account.deleteAccount);
  const updateProfile = useMutation(api.users.updateProfile);

  // The name is a draft until it is saved. Null means "not edited yet", so the
  // field shows whatever the account holds the moment it arrives.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // The confirmation dialog, whether a deletion is running, and why the last
  // attempt failed (money is the usual reason: a live subscription Polar would
  // not stop).
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const name = nameDraft ?? user?.name ?? "";
  const savedName = (user?.name ?? "").trim();
  const dirty = name.trim() !== savedName;
  const isPro = user?.plan === "pro" || user?.plan === "lifetime";
  const isLifetime = user?.plan === "lifetime";

  /** Write the draft name to the account. */
  const handleSave = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      await updateProfile({ name });
      setNameDraft(null);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2500);
    } catch (err) {
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : "Your profile could not be saved. Please try again.",
      );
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
          : "Your account could not be deleted. Please try again — and if it keeps failing, email aerixlabs@gmail.com.",
      );
      setDeleting(false);
    }
  };

  return (
    <AppShell email={user?.email}>
      <PageHeader
        eyebrow="Settings"
        title="Your account."
        description="Your name and email identify you across Framer Copy. The plan shown here is the one your account is currently on."
      />

      <div className="mt-10 space-y-6">
        {/* Profile */}
        <SectionCard
          icon={User}
          title="Profile"
          description="How your account is identified."
        >
          <div className="max-w-xl space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="profile-name"
                className="text-[13px] font-medium text-canvas-foreground"
              >
                Name
              </label>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => {
                  setNameDraft(event.target.value);
                  setJustSaved(false);
                }}
                placeholder="Your name"
                maxLength={80}
                autoComplete="name"
                className="h-11 rounded-[14px] border-panel-border bg-canvas! text-canvas-foreground! placeholder:text-canvas-faint! hover:border-canvas-foreground/20! focus-visible:border-canvas-foreground/30!"
              />
            </div>

            <div className="space-y-2">
              <span className="text-[13px] font-medium text-canvas-foreground">
                Email
              </span>
              <div className="flex h-11 items-center gap-2.5 rounded-[14px] border border-panel-border bg-canvas px-3.5">
                <Mail className="size-4 shrink-0 text-canvas-faint" />
                <span className="min-w-0 flex-1 truncate text-[14px] text-canvas-muted">
                  {user?.email ?? "—"}
                </span>
              </div>
              <p className="text-[13px] text-canvas-faint">
                Email is managed by your sign-in provider. You cannot change it
                here.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span
                className={cn(
                  "flex items-center gap-1.5 text-[13px]",
                  dirty && !justSaved
                    ? "text-measure-soft"
                    : "text-canvas-faint",
                )}
                aria-live="polite"
              >
                {justSaved && !dirty ? (
                  <>
                    <Check className="size-3.5 text-frame" />
                    Saved
                  </>
                ) : dirty ? (
                  "Unsaved changes"
                ) : (
                  "Everything is saved"
                )}
              </span>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleSave()}
                disabled={saving || !dirty}
                className="h-10 cursor-pointer rounded-full bg-pill! px-4 text-[14px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
              >
                {saving ? (
                  <SquareLoader className="mr-2 h-[14px] w-[14px] shrink-0" />
                ) : (
                  <Check className="mr-2 size-4" />
                )}
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </SectionCard>

        {/* Plan */}
        <SectionCard
          icon={CreditCard}
          title="Plan"
          description="Your current billing tier."
          headerExtra={
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.06em]",
                isPro
                  ? "bg-measure-soft/15 text-measure-soft"
                  : "bg-pill text-canvas-muted",
              )}
            >
              {isLifetime ? "Lifetime" : isPro ? "Pro" : "Free"}
            </span>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-[17px] font-medium">
                {isLifetime ? "Lifetime" : isPro ? "Pro" : "Free"}
              </p>
              <p className="mt-1 text-[13px] leading-[1.5] text-canvas-faint">
                {isPro
                  ? "No monthly export limits. Archives are deleted from our servers an hour after each build."
                  : "Archives are deleted from our servers an hour after each build."}
              </p>
            </div>
            <Button
              asChild
              variant="secondary"
              className="h-10 cursor-pointer rounded-full bg-pill! px-4 text-[14px] font-medium text-canvas-foreground! hover:bg-pill-hover!"
            >
              <Link to="/billing">Change plan</Link>
            </Button>
          </div>
        </SectionCard>

        {/* Session */}
        <SectionCard
          icon={LogOut}
          title="Session"
          description="Sign out of your account on this browser."
        >
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              void signOut();
            }}
            className="h-10 cursor-pointer rounded-full border border-panel-border px-4 text-[14px] text-canvas-foreground! hover:bg-pill!"
          >
            Sign out
          </Button>
        </SectionCard>

        {/* Delete account */}
        <SectionCard
          icon={ShieldAlert}
          title="Delete account"
          tone="danger"
          description={
            <>
              Deleting your account removes your exports, the archives stored
              for them, and the sites you verified, and releases your email
              address. Nothing is kept and it cannot be undone. If you are on
              Pro, the subscription is cancelled at the same time so it stops
              renewing; a Lifetime purchase is revoked as part of this.
            </>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13px] text-canvas-faint">
              {isPro
                ? (isLifetime
                  ? "Your Lifetime purchase is revoked as part of this."
                  : "Your Pro subscription is cancelled as part of this.")
                : "Your account and everything in it."}
            </span>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
              className="h-10 cursor-pointer rounded-full bg-info-red/10 px-4 text-[14px] font-medium text-info-red! hover:bg-info-red/20!"
            >
              Delete account
            </Button>
          </div>
        </SectionCard>
      </div>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          // Closing is only allowed when nothing is running, so a deletion in
          // progress cannot be dismissed from under itself.
          if (!open && !deleting) setConfirmDelete(false);
        }}
      >
        <AlertDialogContent className="rounded-[20px] border-panel-border bg-panel text-canvas-foreground shadow-pop">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[20px] font-medium tracking-[-0.02em]">
              Delete your account?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] leading-[1.55] text-canvas-muted">
              {user?.email
                ? `${user.email} and everything in it`
                : "Your account and everything in it"}{" "}
              — every export, every stored archive, and every verified site — is
              removed permanently. Your email address is released, so signing up
              again starts from nothing, and any Lifetime purchase is revoked.
              This cannot be undone.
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
