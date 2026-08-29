import type { NextRequest } from "next/server";

import { badRequest, requireViewer, respond } from "@/lib/api";
import { strapiFetch } from "@/lib/strapi";

/** A single answer file, capped well below the library's limit. */
const MAX_ANSWER_FILE_BYTES = 25 * 1024 * 1024;

/**
 * Uploads one answer file and returns its id.
 *
 * The id is all the client gets back, and the id is all it sends when saving
 * the answer — the size, name and type are read from the upload table on the
 * server. A client that reported its own would be a client that could claim a
 * 2 KB `.pdf` and attach whatever it liked.
 *
 * The size cap is asserted BEFORE the bytes leave for storage. Enforced after,
 * it would still leave the object behind, and an orphaned object is storage
 * nobody can find or reclaim.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  return respond(async () => {
    await requireViewer();
    await params;

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw badRequest("Choose a file to attach.");
    if (file.size > MAX_ANSWER_FILE_BYTES) {
      throw badRequest("That file is larger than the 25 MB limit.");
    }

    const upload = new FormData();
    upload.append("files", file, file.name);
    const uploaded = await strapiFetch<{ id: number; url: string; name: string; mime: string; size: number }[]>(
      "/upload",
      { method: "POST", body: upload },
    );

    const asset = uploaded[0];
    if (!asset) throw badRequest("The upload did not complete. Please try again.");

    return {
      data: {
        id: asset.id,
        url: asset.url,
        fileName: asset.name,
        mime: asset.mime,
        bytes: Math.round(Number(asset.size ?? 0) * 1024),
      },
    };
  });
}
