import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getResults, requireProgressAccess } from "@/lib/queries/progress";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  return respond(async () => {
    const { userId } = await params;
    await requireProgressAccess(userId);
    return { data: await getResults(userId) };
  });
}
