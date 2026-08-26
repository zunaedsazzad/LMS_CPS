import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect only — this checks for the presence of the session
 * cookie, not its validity, so it stays fast and does no database round trip.
 * Every protected page still re-validates with `auth.api.getSession()` on the
 * server, which is where the real authorization decision is made.
 *
 * (`proxy.ts` is the Next.js 16 replacement for `middleware.ts`.)
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("redirectTo", request.nextUrl.pathname);
    return NextResponse.redirect(signIn);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
