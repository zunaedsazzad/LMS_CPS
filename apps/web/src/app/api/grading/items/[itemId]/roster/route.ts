import type { NextRequest } from "next/server";

import { respond } from "@/lib/api";
import { getRoster, requireGradingAccess } from "@/lib/queries/grading";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  return respond(async () => {
    await requireGradingAccess();
    const { itemId } = await params;
    const { rows, ...meta } = await getRoster(itemId);
    return { data: rows, meta };
  });
}
