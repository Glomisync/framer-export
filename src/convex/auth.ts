// THIS FILE IS READ ONLY. Do not touch this file unless you are correctly adding a new auth provider in accordance to the vly auth documentation

import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { PasswordResetEmail } from "./passwordReset";

// Email + password is the only way to sign in to this project.
//
// The Password provider is given an email provider for its `reset` option,
// which is what makes "forgot password" work: Convex Auth emails a short code
// and verifies it before letting the password change (see
// ./passwordReset.ts for the sending side).
//
// `verify` is still deliberately left unset. Nothing is emailed at sign up, and
// an account works immediately — Convex Auth only asks for confirmation when an
// email provider is passed to `verify`.
//
// The template's Anonymous provider has been removed: nothing ever called
// signIn("anonymous"), so it only widened the ways an account could be
// created without ever being used.
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [Password({ reset: PasswordResetEmail })],
});
