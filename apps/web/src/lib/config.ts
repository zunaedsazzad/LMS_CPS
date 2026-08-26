/**
 * Values safe to reference from the browser.
 *
 * These must be read as static `process.env.NEXT_PUBLIC_*` expressions so
 * Next.js can inline them at build time.
 */
export const publicConfig = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  strapiUrl: process.env.NEXT_PUBLIC_STRAPI_URL ?? "http://localhost:1337",
} as const;
