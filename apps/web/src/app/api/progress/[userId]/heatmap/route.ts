import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getHeatmap, requireProgressAccess } from "@/lib/queries/progress";

/**
 * A year of daily activity.
 *
 * `tz` comes from the browser so days bucket against the viewer's wall clock.
 * Without it, late-evening study west of UTC lands on the following day and the
 * calendar stops matching the learner's memory of their own week.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  return respond(async () => {
    const { userId } = await params;
    await requireProgressAccess(userId);

    const search = request.nextUrl.searchParams;
    const rawYear = Number(search.get("year"));
    const year = Number.isInteger(rawYear) && rawYear > 1970 && rawYear < 3000 ? rawYear : null;

    return { data: await getHeatmap(userId, year, search.get("tz") ?? "UTC") };
  });
}
