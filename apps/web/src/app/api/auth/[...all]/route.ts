import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

/**
 * Mounts every Better Auth endpoint under /api/auth/*, including:
 *   POST /api/auth/sign-up/email
 *   POST /api/auth/sign-in/email
 *   POST /api/auth/sign-out
 *   GET  /api/auth/get-session
 *   GET  /api/auth/token   -> short-lived JWT for the Strapi REST API
 *   GET  /api/auth/jwks    -> public keys Strapi uses to verify that JWT
 */
export const { GET, POST } = toNextJsHandler(auth);
