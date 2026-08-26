import type { NextRequest } from "next/server";

import { forbidden, requireViewer, respond } from "@/lib/api";
import { hasGlobalCapability } from "@/lib/permissions";
import { listPlacements } from "@/lib/queries/library";
import { staffedCapabilityUnion } from "@/lib/queries/staff";

/**
 * Where this file is used.
 *
 * Read-only. Placements are created and edited from a course's curriculum; the
 * library only answers the question its own placement count raises — a count is
 * the one number you cannot act on.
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
    const { placements, total, courseCount } = await listPlacements(fileId);
    return { data: placements, meta: { total, courseCount } };
  });
}
