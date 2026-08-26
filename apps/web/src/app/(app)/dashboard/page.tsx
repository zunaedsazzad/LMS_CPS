import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { auth } from "@/lib/auth";
import { isUserRole } from "@/lib/permissions";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { StrapiError } from "@/lib/strapi";

export const metadata: Metadata = { title: "Dashboard" };

/** Session-dependent, so never statically rendered. */
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  // `proxy.ts` already redirected an unauthenticated visitor, but that check is
  // an optimistic cookie sniff. This is where the real decision is made.
  if (!session) redirect("/sign-in?redirectTo=%2Fdashboard");

  const rawRole = (session.user as { role?: unknown }).role;
  const role = isUserRole(rawRole) ? rawRole : "student";

  const viewer = {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email,
    role,
  };

  /*
   * The union of an instructor's capabilities across every course they staff.
   * The nav needs it to decide which capability-gated panels to show at all.
   * Only instructors have grants; every other role holds capabilities by role.
   *
   * A failure here yields null, which the menu reads as "no capabilities" and
   * hides the gated entries — the secure default. Better a thinner nav than a
   * panel whose every request would 403.
   */
  let staffedCapabilities = null;
  if (role === "instructor") {
    try {
      staffedCapabilities = await staffedCapabilityUnion(viewer);
    } catch (error) {
      if (!(error instanceof StrapiError)) throw error;
      console.warn(`[dashboard] could not resolve staff capabilities: ${error.message}`);
    }
  }

  return (
    <div className="h-dvh min-h-0 overflow-hidden">
      {/* `useSearchParams` in the shell needs a Suspense boundary above it. */}
      <Suspense fallback={<div className="h-full w-full bg-background" />}>
        <DashboardShell viewer={viewer} staffedCapabilities={staffedCapabilities} />
      </Suspense>
    </div>
  );
}
