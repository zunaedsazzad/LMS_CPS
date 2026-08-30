import "server-only";

import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { env } from "@/lib/env";

/** Strapi 5 wraps every REST response in `{ data, meta }`. */
export interface StrapiResponse<T> {
  data: T;
  meta: {
    pagination?: {
      page: number;
      pageSize: number;
      pageCount: number;
      total: number;
    };
  };
}

/**
 * How long any single CMS call may take before it is abandoned.
 *
 * ⚠️ Without this, `fetch` waits forever. A CMS that is merely *slow* — a
 * missing index, a saturated connection pool, a query that grew with the data —
 * then holds the Next.js request open until the browser or the platform gives
 * up, and what the user sees is a bare "request timed out" with nothing in any
 * log to explain it. Failing at a known boundary turns that into a 502 and a
 * line naming the path.
 *
 * Generous on purpose: this is a backstop for something being wrong, not a
 * performance budget.
 */
const REQUEST_TIMEOUT_MS = 15_000;

export class StrapiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`Strapi ${status} on ${path}: ${body}`);
    this.name = "StrapiError";
  }
}

/**
 * Exchanges the caller's Better Auth session for a short-lived JWT.
 *
 * Returns null when there is no active session, so callers fall back to an
 * unauthenticated (public) request rather than failing.
 */
async function getStrapiToken(): Promise<string | null> {
  try {
    const result = await auth.api.getToken({ headers: await headers() });
    return result?.token ?? null;
  } catch {
    return null;
  }
}

type QueryValue = string | number | boolean | undefined | null | (string | number)[];

interface StrapiFetchOptions extends Omit<RequestInit, "body"> {
  /** Attach the caller's Better Auth JWT. Defaults to true. */
  auth?: boolean;
  body?: unknown;
  query?: Record<string, QueryValue>;
}

function appendQuery(url: URL, query: Record<string, QueryValue>) {
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    // Repeated keys, not a comma-joined string: Strapi's filter syntax reads
    // `foo[0]=a&foo[1]=b`, and a joined value arrives as one literal filter.
    if (Array.isArray(value)) {
      value.forEach((entry, index) => url.searchParams.set(`${key}[${index}]`, String(entry)));
      continue;
    }
    url.searchParams.set(key, String(value));
  }
}

export async function strapiFetch<T>(
  path: string,
  {
    auth: useAuth = true,
    body,
    query,
    headers: extraHeaders,
    ...init
  }: StrapiFetchOptions = {},
): Promise<T> {
  const url = new URL(`/api${path.startsWith("/") ? path : `/${path}`}`, env.STRAPI_URL);
  if (query) appendQuery(url, query);

  const requestHeaders = new Headers(extraHeaders);
  requestHeaders.set("Accept", "application/json");

  const isFormData = body instanceof FormData;
  // FormData must set its own Content-Type — it carries the multipart boundary,
  // and overwriting it makes the body unparseable at the other end.
  if (body !== undefined && !isFormData) requestHeaders.set("Content-Type", "application/json");

  if (useAuth) {
    const token = await getStrapiToken();
    if (token) requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      // `AbortSignal.timeout` rather than a manual controller and `setTimeout`:
      // it needs no clearing, so it cannot leak a timer on the success path.
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
      headers: requestHeaders,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch (error) {
    // A timeout and a refused connection are the same thing to a caller — the
    // CMS did not answer — so both surface as one error naming the path.
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? `did not respond within ${REQUEST_TIMEOUT_MS / 1000}s`
        : `is unreachable (${error instanceof Error ? error.message : String(error)})`;
    throw new StrapiError(504, url.pathname, `The content service ${reason}.`);
  }

  if (!response.ok) {
    throw new StrapiError(response.status, url.pathname, await response.text());
  }

  // 204 No Content — DELETE and some PUT responses.
  if (response.status === 204) return undefined as T;

  return (await response.json()) as T;
}

/**
 * Runs a read and returns a fallback when Strapi is unreachable or refuses.
 *
 * Public pages must render with whatever they can get: a CMS that is down
 * should cost the visitor a course shelf, not the whole site. Reserved for
 * reads — a failed write must surface, never be swallowed.
 */
export async function strapiFetchOr<T>(fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StrapiError) {
      console.warn(`[strapi] ${error.message}`);
    } else {
      console.warn("[strapi] request failed", error);
    }
    return fallback;
  }
}

/** Turns a Strapi media URL into an absolute one; local uploads are host-relative. */
export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return new URL(url, env.STRAPI_URL).toString();
}
