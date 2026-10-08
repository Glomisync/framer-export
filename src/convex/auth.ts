// THIS FILE IS READ ONLY. Do not touch this file unless you are correctly adding a new auth provider in accordance to the vly auth documentation

import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";

// Email + password is the only way to sign in to this project. No one-time
// code and no confirmation email is ever sent: Convex Auth only emails a code
// when an email provider is passed to the Password provider's `verify`
// option, and `verify` is deliberately left unset here.
//
// The template's Anonymous provider has been removed: nothing ever called
// signIn("anonymous"), so it only widened the ways an account could be
// created without ever being used.
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [Password],
});
