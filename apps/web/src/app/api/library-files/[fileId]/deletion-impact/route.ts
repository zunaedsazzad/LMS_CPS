import type { NextRequest } from "next/server";

import { forbidden, requireViewer, respond } from "@/lib/api";
import { hasGlobalCapability } from "@/lib/permissions";
import { getDeletionImpact } from "@/lib/queries/library";
import { staffedCapabilityUnion } from "@/lib/queries/staff";

/**
 * What deleting this file would destroy.
 *
 * Counted live rather than cached: a stale number here would understate a
 * cascade nobody can undo, and the whole point is that the confirmation states
 * the damage instead of warning about it vaguely.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  return respond(async () => {
    const viewer = await requireViewer();
    const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
    if (!hasGlobalCapability(viewer.role, "curriculum.manage", union)) {
      throw forbidden("You do not have access to the content library.");
    }

    const { fileId } = await params;
    return { data: await getDeletionImpact(fileId) };
  });
}
