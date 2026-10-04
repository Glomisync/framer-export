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
    }).index("email", ["email"]), // index for the email. do not remove or modify

    // one row per completed site export.
    // VERSION 1: whole multi-page Framer sites, exported by Framer users only.
    exports: defineTable({
      // The source Framer site this export was built from.
      siteName: v.string(),
      // How the site is delivered to the user after export.
      // "direct_download" writes the exact site files to a custodial mounted
      // directory and triggers a browser download.
      delivery: v.literal("direct_download"),
      // Human-readable summary: pages, assets, total size, build time.
      summary: v.string(),
      // Free-form status text updated through the progress pipeline.
      status: v.string(),
      // Raw asset manifest: relative paths -> content hashes -> sizes.
      assetManifest: v.string(),
      // When the export was created.
      createdAt: v.number(),
      // When the download was served.
      downloadedAt: v.optional(v.number()),
    })

    // tableName: defineTable({
    //   ...
    //   // table fields
    // }).index("by_field", ["field"])
  },
  {
    schemaValidation: false,
  },
);

export default schema;
