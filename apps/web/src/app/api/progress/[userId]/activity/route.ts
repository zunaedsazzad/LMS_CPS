import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getActivity, requireProgressAccess } from "@/lib/queries/progress";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  return respond(async () => {
    const { userId } = await params;
    await requireProgressAccess(userId);
    const { events, meta } = await getActivity(
      userId,
      request.nextUrl.searchParams.get("tz") ?? "UTC",
    );
    return { data: events, meta };
  });
}
