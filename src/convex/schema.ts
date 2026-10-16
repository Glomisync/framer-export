import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { Infer, v } from "convex/values";

// default user roles. can add / remove based on the project as needed
export const ROLES = {
  ADMIN: "admin",
  USER: "user",
  MEMBER: "member",
} as const;

export const roleValidator = v.union(
  v.literal(ROLES.ADMIN),
  v.literal(ROLES.USER),
  v.literal(ROLES.MEMBER),
);
export type Role = Infer<typeof roleValidator>;

const schema = defineSchema(
  {
    // default auth tables using convex auth.
    ...authTables, // do not remove or modify

    // the users table is the default users table that is brought in by the authTables
    users: defineTable({
      name: v.optional(v.string()), // name of the user. do not remove
      image: v.optional(v.string()), // image of the user. do not remove
      email: v.optional(v.string()), // email of the user. do not remove
      emailVerificationTime: v.optional(v.number()), // email verification time. do not remove
      isAnonymous: v.optional(v.boolean()), // is the user anonymous. do not remove

      role: v.optional(roleValidator), // role of the user. do not remove

      // Billing tier. Missing/"free" keeps no archives on the server;
      // "pro" (the $19/mo subscription) and "lifetime" (the $99 one-time
      // purchase) keep the paid limits.
      plan: v.optional(
        v.union(
          v.literal("free"),
          v.literal("pro"),
          v.literal("lifetime"),
        ),
      ),

      // Polar billing linkage, written only by the verified webhook.
      // The customer Polar keeps for this account, so the portal can be opened
      // and support can correlate the two sides.
      polarCustomerId: v.optional(v.string()),
      // The subscription currently granting (or that last granted) Pro. Kept so
      // a late event from a replaced subscription cannot revoke a newer one.
      polarSubscriptionId: v.optional(v.string()),
      // Polar's status: active | trialing | past_due | canceled | paused | …
      subscriptionStatus: v.optional(v.string()),
      // Polar linkage from the one-time $99 purchase, written only by the
      // verified webhook.
      lifetimeOrderId: v.optional(v.string()),
      lifetimePaidAt: v.optional(v.number()),
      // When the current paid period ends, for "renews on…" copy. Not used by
      // the lifetime tier, which never renews.
      subscriptionCurrentPeriodEnd: v.optional(v.number()),
    }).index("email", ["email"]), // index for the email. do not remove or modify

    // one row per exported Framer site.
    // VERSION 1: whole multi-page Framer sites, exported by Framer users only.
    exports: defineTable({
      // The signed-in user who requested the export.
      userId: v.optional(v.string()),
      // The published Framer site URL that was exported.
      siteUrl: v.string(),
      // A human-friendly name for the site, derived from the URL.
      siteName: v.string(),
      // queued | building | ready | failed | downloaded
      status: v.string(),
      // What was pulled down: "full" walked every linked page (up to the
      // build's MAX_PAGES), "single" captured only the submitted address.
      // Free accounts get one "full" run per calendar month.
      mode: v.optional(v.union(v.literal("full"), v.literal("single"))),
      // Human-readable summary: pages, assets, total size.
      summary: v.string(),
      // Populated when a build fails so the UI can explain what went wrong.
      error: v.optional(v.string()),
      // JSON-encoded file lists so the UI can show exact pages and assets.
      pages: v.string(),
      assets: v.string(),
      // Total bytes across every file in the archive.
      totalBytes: v.number(),
      // Number of files in the archive.
      fileCount: v.number(),
      // How many asset references across the exported pages now point at a
      // file inside the archive.
      referenceCount: v.optional(v.number()),
      // How many references still point at the live site because we could not
      // download them. Zero means the archive is fully self-contained.
      unresolvedCount: v.optional(v.number()),
      // The generated ZIP in Convex file storage, ready to download.
      // For free users this is set only for the download window: the build
      // action schedules the archive to be deleted shortly after, so nothing
      // persists for the account. It is null once reclaimed (or if never set).
      storageId: v.union(v.id("_storage"), v.null()),
      // When the export was created.
      createdAt: v.number(),
      // When the download was served.
      downloadedAt: v.optional(v.number()),
      // The deploy-ready variant of this archive (Vercel/Netlify/Cloudflare
      // configs, cache headers, and a deploy guide), built on demand for paid
      // plans. Ephemeral: cleared an hour after it is generated, never counted
      // against the storage cap, and separate from `storageId` on purpose —
      // deleting it must never touch the archive itself.
      deployStorageId: v.optional(v.id("_storage")),
      deployGeneratedAt: v.optional(v.number()),
    })
      .index("by_user", ["userId"])
      .index("by_createdAt", ["createdAt"]),

    // one row per rate-limited action, kept only as long as its window needs.
    // One row per action, not one per account: the counts are this small.
    rateLimitEvents: defineTable({
      // Which limit this belongs to, e.g. "export:<userId>" or "site:<origin>".
      key: v.string(),
      // When the action happened.
      at: v.number(),
    }).index("by_key", ["key"]),

    // one row per email address that asked for a password reset.
    // It exists only to hold the cooldown between two reset emails, and the
    // send that wrote it deletes it an hour later, so nothing is kept here.
    passwordResetRequests: defineTable({
      email: v.string(),
      // When a reset code was last sent to this address.
      sentAt: v.number(),
    }).index("by_email", ["email"]),

    // one row per (device, account) binding, written by the signup/signin
    // handshake. The device fingerprint hashes browser signals; the local
    // secret is the cheap per-browser token that binds sessions together.
    // Rows live roughly as long as the binding, and clearing them — a delete
    // or an enforcement pass moves an account off them — lets a device reuse
    // its slot for another account.
    deviceBindings: defineTable({
      // The device fingerprint hash from @fingerprintjs/fingerprintjs.
      fingerprintHash: v.string(),
      // The persisted per-browser random secret.
      deviceSecret: v.string(),
      // The account the device is currently bound to.
      userId: v.string(),
      // When the binding was last confirmed by a sign-in or signup.
      boundAt: v.number(),
    })
      .index("by_fingerprint", ["fingerprintHash"])
      .index("by_user", ["userId"])
      .index("by_secret", ["deviceSecret"]),

    // one row per (user, site origin) ownership verification.
    // A site is verified once and remembered, so later exports skip the check.
    siteVerifications: defineTable({
      // The signed-in user who claimed the site.
      userId: v.string(),
      // The site's origin, e.g. https://my-studio.framer.website
      origin: v.string(),
      // The address the user first submitted.
      siteUrl: v.string(),
      // Human-friendly site name, derived from the host.
      siteName: v.string(),
      // The code the user publishes on their own site to prove ownership.
      token: v.string(),
      // pending until that code is actually found on the live site.
      status: v.union(v.literal("pending"), v.literal("verified")),
      createdAt: v.number(),
      verifiedAt: v.optional(v.number()),
    })
      .index("by_user_origin", ["userId", "origin"])
      .index("by_user", ["userId"]),
  },
  {
    schemaValidation: false,
  },
);
export default schema;
