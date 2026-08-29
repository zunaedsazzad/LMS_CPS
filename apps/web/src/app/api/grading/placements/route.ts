import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { listGradingPlacements, requireGradingAccess } from "@/lib/queries/grading";

export async function GET(request: NextRequest) {
  return respond(async () => {
    await requireGradingAccess();
    const mode = request.nextUrl.searchParams.get("mode");
    const resolved = mode === "exam" || mode === "assignment" ? mode : null;
    return { data: await listGradingPlacements(resolved) };
  });
}
