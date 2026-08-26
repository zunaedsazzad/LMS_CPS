"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, jwtClient } from "better-auth/client/plugins";

import type { auth } from "@/lib/auth";
import { publicConfig } from "@/lib/config";

export const authClient = createAuthClient({
  baseURL: publicConfig.appUrl,
  plugins: [
    /*
     * Carries the server's `additionalFields` (role, bio) into the client's
     * types. Without it `signUp.email({ bio })` is a type error and
     * `session.user.role` comes back as `never`. Type-only inference — no
     * runtime cost, and it cannot drift from the server config.
     */
    inferAdditionalFields<typeof auth>(),
    jwtClient(),
  ],
});

export const { signIn, signUp, signOut, useSession, getSession } = authClient;
