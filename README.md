## Overview

This project uses the following tech stack:
- Vite
- Typescript
- React Router v7 (all imports from `react-router` instead of `react-router-dom`)
- React 19 (for frontend components)
- Tailwind v4 (for styling)
- Shadcn UI (for UI components library)
- Lucide Icons (for icons)
- Convex (for backend & database)
- Convex Auth (for authentication)
- Framer Motion (for animations)
- Three js (for 3d models)

All relevant files live in the 'src' directory.

Use bun for the package manager.

## Setup

This project is set up already and running on a cloud environment, as well as a convex development in the sandbox.

## Environment Variables

The project is set up with project specific CONVEX_DEPLOYMENT and VITE_CONVEX_URL environment variables on the client side.

The convex server has a separate set of environment variables that are accessible by the convex backend.

Currently, these variables include auth-specific keys: JWKS, JWT_PRIVATE_KEY, and SITE_URL.


# Billing (Polar)

Pro is sold through Polar. Nothing about billing is mocked: the checkout, the
customer portal, and the webhook that actually grants Pro all talk to Polar.

These server-side variables drive it:

| Variable | Purpose |
| --- | --- |
| `POLAR_ACCESS_TOKEN` | Organization access token (`polar_oat_…`) for creating checkouts and portal sessions |
| `POLAR_PRO_PRODUCT_ID` | The Pro product's id |
| `POLAR_WEBHOOK_SECRET` | The webhook endpoint's signing secret (`whsec_…`) |
| `POLAR_SERVER` | Set to `sandbox` to use Polar's sandbox; anything else means production |
| `APP_URL` | Optional. The public site origin used for checkout return URLs. Falls back to the browser's own origin, which is what a preview environment needs |

Create a webhook in Polar pointed at
`https://<deployment>.convex.site/polar/webhook` and subscribe it to the
`subscription.*` events. `/billing` prints the exact URL whenever a variable is
missing. Leave `POLAR_WEBHOOK_SECRET` unset and a completed payment can never be
confirmed, so the plan will not change.

How a plan changes:

1. `/billing` calls `polar.createProCheckout`, which creates a checkout naming
the account's id as both `external_customer_id` and metadata.
2. Polar delivers `subscription.*` events to the route in `src/convex/http.ts`.
3. `polar.handlePolarWebhook` verifies the signature and checks the timestamp,
then `exports.applyPolarSubscription` writes `plan` on the user row.

Nothing the browser can call writes `plan`. `exports.setUserPlan` stays as an
operator override to be run from the Convex dashboard.

## When a webhook never arrives

A delivery can be missed — the secret added after the first sale, the endpoint
down for a few minutes, a retry window that ran out. "Re-check with Polar" on
`/billing` (and "Check payment status" on the banner Polar returns to) covers
that: `polar.reconcileProPlan` reads the signed-in account's subscriptions
straight from Polar's API and `exports.reconcilePolarPlan` writes the answer.

The rules are asymmetric on purpose. A read that grants Pro is applied even if
it is incomplete, because the worst case is an account waiting a moment longer.
A read that would *take Pro away* needs the whole list, the row must name this
account, and the account must not have changed since the read started — so a
half-read page or a webhook landing mid-read can never revoke a paying
customer. If Polar has no subscription for the account at all, the linkage is
cleared rather than given an invented status.

Three pieces are deliberately separated from Convex so they can be tested
directly: `src/convex/polarSignature.ts` (signature verification, which accepts
both of Polar's signing schemes — Standard Webhooks for secrets created on or
after 2026-09-08, and the older raw-string key before that),
`src/convex/subscriptionRules.ts` (`shouldApplyEvent`: which statuses grant Pro,
and why a late event from a replaced subscription must not revoke a newer one),
and its `reconcilePlan`: which subscription wins when re-reading Polar, and when
a revoke is safe at all.


# Using Authentication (Important!)

You must follow these conventions when using authentication.

## Auth is already set up.

All convex authentication functions are already set up. Auth is email + password only: no one-time codes at sign in, no confirmation emails, and no anonymous sign-in. A forgotten password is reset by an emailed code — see "Password reset" below.

The provider list is defined in `src/convex/auth.ts`.

Treat `src/convex/auth.config.ts` and `src/convex/auth.ts` as read-only: only change them when you are deliberately adding or removing an auth provider. Enabling password reset was exactly that: `auth.ts` now passes an email provider to the Password provider's `reset` option.

## Password reset

`/auth` → "Forgot your password?" asks for the email, emails a six-digit code, and takes the code back together with a new password. A successful reset replaces the password and ends every other session on the account.

The sending side is `src/convex/passwordReset.ts`, which Convex Auth calls with the code it generated. It needs one thing from you:

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | A Resend API key, from <https://resend.com/api-keys>. `AUTH_RESEND_KEY` works as well |
| `AUTH_EMAIL_FROM` | Optional. The sender, e.g. `Framer Copy <hello@yourdomain.com>`. Defaults to `Framer Copy <onboarding@resend.dev>` |

Resend only delivers from an address on a domain you have verified, and its `onboarding@resend.dev` testing address only ever delivers to the address that owns the Resend account. So set `AUTH_EMAIL_FROM` after verifying a domain, or reset mail will be refused with Resend's own explanation (which the page shows).

Until `RESEND_API_KEY` is set, asking for a reset fails with a message saying so — it does not pretend to have sent anything.

Two things worth knowing about the implementation:

- **Only existing accounts can be reset.** Convex Auth refuses the request with `InvalidAccountId` for an unregistered address; the page turns that into an invitation to create an account. That confirms whether an address is registered, the same way the sign-up form does when it says an account already exists. If that trade should go the other way, the fix is the one message in `describeSignInError` in `src/pages/Auth.tsx`.
- **One code per address per minute.** The request step is reachable by anyone, so `passwordResetRequests` holds a cooldown: a second request inside the minute is refused with the wait, and the row a send writes is deleted an hour later, so nothing is kept. The rules are pure functions, so they can be checked without a deployment.

## Using Convex Auth on the backend

On the `src/convex/users.ts` file, you can use the `getCurrentUser` function to get the current user's data.

## Using Convex Auth on the frontend

The `/auth` page is already set up to use auth. Navigate to `/auth` for all log in / sign up sequences.

You MUST use this hook to get user data. Never do this yourself without the hook:
```typescript
import { useAuth } from "@/hooks/use-auth";

const { isLoading, isAuthenticated, user, signIn, signOut } = useAuth();
```

## Protected Routes

The starter `/dashboard` route is protected with `RequireAuth`. Extend that page
for the product's authenticated experience, and reuse `RequireAuth` when adding
another protected route — do NOT hand-roll a redirect to `/auth`, since landing
on a bare sign-in form with no explanation of what was blocked is confusing.

`RequireAuth` states the block on the page the visitor asked for and sends them
to `/auth?returnTo=<current route>` when they choose to sign in, so they come
back to it. Pass `title` and `description` to say what the page is:

```tsx
<Route
  path="/dashboard"
  element={
    <RequireAuth
      title="Sign in to view your dashboard"
      description="Your projects and settings live here."
    >
      <Dashboard />
    </RequireAuth>
  }
/>
```

Pass `redirectImmediately` for a route where bouncing straight to `/auth` really
is better.

## Auth Page

The auth page is defined in `src/pages/Auth.tsx`. Send sign-in and sign-up actions
to `/auth`.

## Authorization

You can perform authorization checks on the frontend and backend.

On the frontend, you can use the `useAuth` hook to get the current user's data and authentication state.

You should also be protecting queries, mutations, and actions at the base level, checking for authorization securely.

## Adding a redirect after auth

The `/auth` route in `src/main.tsx` redirects to `/dashboard` by default. If the
product's main authenticated route is different, update `redirectAfterAuth` to
that route. A validated same-origin `returnTo` query parameter takes priority so
users can resume the protected page they originally requested. Never leave an
authenticated product redirecting back to the public landing page.

## Complete authenticated products

When the requested product implies accounts, a workspace, a dashboard, or other
signed-in functionality, the task is not complete with only a landing page and
auth form. Build the main authenticated experience, protect its route, and verify
that signing in reaches it.

# Frontend Conventions

You will be using the Vite frontend with React 19, Tailwind v4, and Shadcn UI.

Generally, pages should be in the `src/pages` folder, and components should be in the `src/components` folder.

Shadcn primitives are located in the `src/components/ui` folder and should be used by default.

## Page routing

Your page component should go under the `src/pages` folder.

When adding a page, update the react router configuration in `src/main.tsx` to include the new route you just added.

## Shad CN conventions

Follow these conventions when using Shad CN components, which you should use by default.
- Remember to use "cursor-pointer" to make the element clickable
- For title text, use the "tracking-tight font-bold" class to make the text more readable
- Always make apps MOBILE RESPONSIVE. This is important
- AVOID NESTED CARDS. Try and not to nest cards, borders, components, etc. Nested cards add clutter and make the app look messy.
- AVOID SHADOWS. Avoid adding any shadows to components. stick with a thin border without the shadow.
- Avoid skeletons; instead, use the loader2 component to show a spinning loading state when loading data.


## Landing Pages

You must always create good-looking designer-level styles to your application. 
- Make it well animated and fit a certain "theme", ie neo brutalist, retro, neumorphism, glass morphism, etc

Use known images and emojis from online.

If the user is logged in already, show the get started button to say "Dashboard" or "Profile" instead to take them there.

## Responsiveness and formatting

Make sure pages are wrapped in a container to prevent the width stretching out on wide screens. Always make sure they are centered aligned and not off-center.

Always make sure that your designs are mobile responsive. Verify the formatting to ensure it has correct max and min widths as well as mobile responsiveness.

- Always create sidebars for protected dashboard pages and navigate between pages
- Always create navbars for landing pages
- On these bars, the created logo should be clickable and redirect to the index page

## Animating with Framer Motion

You must add animations to components using Framer Motion. It is already installed and configured in the project.

To use it, import the `motion` component from `framer-motion` and use it to wrap the component you want to animate.


### Other Items to animate
- Fade in and Fade Out
- Slide in and Slide Out animations
- Rendering animations
- Button clicks and UI elements

Animate for all components, including on landing page and app pages.

## Three JS Graphics

Your app comes with three js by default. You can use it to create 3D graphics for landing pages, games, etc.


## Colors

You can override colors in: `src/index.css`

This uses the oklch color format for tailwind v4.

Always use these color variable names.

Make sure all ui components are set up to be mobile responsive and compatible with both light and dark mode.

Set theme using `dark` or `light` variables at the parent className.

## Styling and Theming

When changing the theme, always change the underlying theme of the shad cn components app-wide under `src/components/ui` and the colors in the index.css file.

Avoid hardcoding in colors unless necessary for a use case, and properly implement themes through the underlying shad cn ui components.

When styling, ensure buttons and clickable items have pointer-click on them (don't by default).

Always follow a set theme style and ensure it is tuned to the user's liking.

## Toasts

You should always use toasts to display results to the user, such as confirmations, results, errors, etc.

Use the shad cn Sonner component as the toaster. For example:

```
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
export function SonnerDemo() {
  return (
    <Button
      variant="outline"
      onClick={() =>
        toast("Event has been created", {
          description: "Sunday, December 03, 2023 at 9:00 AM",
          action: {
            label: "Undo",
            onClick: () => console.log("Undo"),
          },
        })
      }
    >
      Show Toast
    </Button>
  )
}
```

Remember to import { toast } from "sonner". Usage: `toast("Event has been created.")`

## Dialogs

Always ensure your larger dialogs have a scroll in its content to ensure that its content fits the screen size. Make sure that the content is not cut off from the screen.

Ideally, instead of using a new page, use a Dialog instead. 

# Using the Convex backend

You will be implementing the convex backend. Follow your knowledge of convex and the documentation to implement the backend.

## The Convex Schema

You must correctly follow the convex schema implementation.

The schema is defined in `src/convex/schema.ts`.

Do not include the `_id` and `_creationTime` fields in your queries (it is included by default for each table).
Do not index `_creationTime` as it is indexed for you. Never have duplicate indexes.


## Convex Actions: Using CRUD operations

When running anything that involves external connections, you must use a convex action with "use node" at the top of the file.

You cannot have queries or mutations in the same file as a "use node" action file. Thus, you must use pre-built queries and mutations in other files.

You can also use the pre-installed internal crud functions for the database:

```ts
// in convex/users.ts
import { crud } from "convex-helpers/server/crud";
import schema from "./schema.ts";

export const { create, read, update, destroy } = crud(schema, "users");

// in some file, in an action:
const user = await ctx.runQuery(internal.users.read, { id: userId });

await ctx.runMutation(internal.users.update, {
  id: userId,
  patch: {
    status: "inactive",
  },
});
```


## Common Convex Mistakes To Avoid

When using convex, make sure:
- Document IDs are referenced as `_id` field, not `id`.
- Document ID types are referenced as `Id<"TableName">`, not `string`.
- Document object types are referenced as `Doc<"TableName">`.
- Keep schemaValidation to false in the schema file.
- You must correctly type your code so that it passes the type checker.
- You must handle null / undefined cases of your convex queries for both frontend and backend, or else it will throw an error that your data could be null or undefined.
- Always use the `@/folder` path, with `@/convex/folder/file.ts` syntax for importing convex files.
- This includes importing generated files like `@/convex/_generated/server`, `@/convex/_generated/api`
- Remember to import functions like useQuery, useMutation, useAction, etc. from `convex/react`
- NEVER have return type validators.
