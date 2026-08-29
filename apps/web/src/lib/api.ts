import "server-only";

import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { isUserRole, type UserRole } from "@/lib/permissions";
import { StrapiError } from "@/lib/strapi";

export interface RequestViewer {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
}

/** The signed-in caller, or null. */
export async function getViewer(): Promise<RequestViewer | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const raw = (session.user as { role?: unknown }).role;
  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email,
    // An unrecognised role degrades to the least-privileged one rather than
    // throwing: a strange value means our own data drifted, and a 500 would
    // take the app down for one bad row.
    role: isUserRole(raw) ? raw : "student",
  };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function unauthorized(message = "Authentication required") {
  return new ApiError(401, message);
}

export function forbidden(message = "You do not have access to this") {
  return new ApiError(403, message);
}

export function notFound(message = "Not found") {
  return new ApiError(404, message);
}

export function badRequest(message: string) {
  return new ApiError(400, message);
}

/**
 * Re-raises a Strapi refusal carrying **its own** message.
 *
 * `handler` below deliberately withholds upstream bodies, because a generic
 * Strapi error can name internal collections. That caution is wrong for the
 * handful of purpose-built endpoints whose refusals we author ourselves — a
 * learner told "Request refused." instead of "You are already enrolled in this
 * course" has nothing to act on. Use this ONLY where the CMS handler is one of
 * ours and its messages are written for a human.
 *
 * 5xx is never forwarded: an upstream stack trace is not a user-facing message.
 */
export function forwardStrapiError(error: unknown, fallback: string): never {
  if (error instanceof StrapiError && error.status >= 400 && error.status < 500) {
    let message: string | null = null;
    try {
      const parsed = JSON.parse(error.body) as { error?: { message?: unknown } };
      if (typeof parsed.error?.message === "string") message = parsed.error.message;
    } catch {
      // A non-JSON body means Strapi refused before its own error formatter ran.
    }
    throw new ApiError(error.status, message ?? fallback);
  }
  throw error;
}

export async function requireViewer(): Promise<RequestViewer> {
  const viewer = await getViewer();
  if (!viewer) throw unauthorized();
  return viewer;
}

export async function requireRoles(roles: UserRole[]): Promise<RequestViewer> {
  const viewer = await requireViewer();
  if (!roles.includes(viewer.role)) throw forbidden();
  return viewer;
}

/**
 * Wraps a route handler so thrown errors become the right status.
 *
 * A Strapi refusal is passed through with its own status rather than collapsed
 * to a 500: when the CMS says 403 the caller genuinely lacks permission, and
 * reporting that as a server fault sends them chasing the wrong problem. The
 * upstream body is *not* forwarded — it can name internal collections.
 */
export function handler<T>(run: () => Promise<T>) {
  return async (): Promise<NextResponse> => {
    try {
      return NextResponse.json(await run());
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      if (error instanceof StrapiError) {
        console.error(error.message);
        const status = error.status >= 400 && error.status < 500 ? error.status : 502;
        return NextResponse.json(
          { error: status === 502 ? "The content service is unavailable." : "Request refused." },
          { status },
        );
      }
      console.error(error);
      return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
    }
  };
}

/** Runs `run`, mapping thrown errors to responses. For handlers taking args. */
export async function respond<T>(run: () => Promise<T>): Promise<NextResponse> {
  return handler(run)();
}

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

export interface Paging {
  page: number;
  pageSize: number;
}

/**
 * Page numbers below 1 and sizes outside 1..100 are clamped, not rejected — a
 * caller asking for page 0 wants the first page, and refusing them a list over
 * an off-by-one is worse than quietly serving the sane thing.
 */
export function readPaging(params: URLSearchParams): Paging {
  const page = Number.parseInt(params.get("page") ?? "1", 10);
  const pageSize = Number.parseInt(params.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10);
  return {
    page: Number.isFinite(page) ? Math.max(1, page) : 1,
    pageSize: Number.isFinite(pageSize)
      ? Math.min(MAX_PAGE_SIZE, Math.max(1, pageSize))
      : DEFAULT_PAGE_SIZE,
  };
}

/**
 * Whitelists a query value against a known set.
 *
 * ⚠️ Filter values are whitelisted, never cast. Anything unrecognised resolves
 * to the fallback rather than being trusted through to a query builder.
 */
export function readEnum<T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: T,
): T {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Trimmed free text, or null. Blank must mean "no filter", not "matches empty". */
export function readSearch(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
