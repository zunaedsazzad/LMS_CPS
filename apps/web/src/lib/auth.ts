import { betterAuth, type BetterAuthOptions } from "better-auth";
import { bearer, jwt } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

import { env } from "@/lib/env";

/**
 * Better Auth talks to Supabase Postgres directly over `pg`.
 *
 * Use the *session pooler* connection string from Supabase (port 5432) rather
 * than the transaction pooler (6543) — Better Auth's Kysely queries rely on
 * prepared statements, which the transaction pooler does not support.
 */
const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
  max: 10,
});

/**
 * Exported separately so `scripts/migrate.ts` can build the schema from the
 * exact same config the running app uses.
 */
export const authOptions = {
  appName: "LMS CPS",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: pool,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh the session once a day
  },

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "student",
        // Not settable from the sign-up payload — only from trusted server code.
        // Everyone signs up a student; promotion to admin / content_manager /
        // instructor happens through the Admin users panel or `npm run set-role`.
        input: false,
      },
      /*
       * No `avatar` field here: Better Auth already ships `image` on the user,
       * and a second column for the same fact is a second thing to keep in
       * step. `queries/users.ts` reads `image`.
       *
       * Adding or removing anything in this block is a schema change — run
       * `npm run auth:migrate` after, or sign-up fails at the INSERT.
       */
      bio: { type: "string", required: false, input: true },
    },
  },

  plugins: [
    /**
     * Mints short-lived, asymmetrically signed (EdDSA/Ed25519) JWTs at
     * `GET /api/auth/token` and publishes the public keys at
     * `GET /api/auth/jwks`. Strapi verifies tokens against that JWKS, so the
     * two services never need to share a symmetric secret.
     */
    jwt({
      jwt: {
        issuer: env.BETTER_AUTH_URL,
        audience: env.JWT_AUDIENCE,
        expirationTime: "15m",
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          name: user.name,
          role: (user as { role?: string }).role ?? "student",
        }),
      },
    }),
    /** Accept `Authorization: Bearer <session-token>` alongside cookies. */
    bearer(),
    /** Must stay last: lets server actions set auth cookies. */
    nextCookies(),
  ],
} satisfies BetterAuthOptions;

export const auth = betterAuth(authOptions);

export type Session = typeof auth.$Infer.Session;
