import type { NextRequest } from "next/server";

import { badRequest, forbidden, readEnum, readPaging, readSearch, requireViewer, respond } from "@/lib/api";
import { classifyExternalUrl, externalFileType } from "@/lib/external-media";
import { detectFileType } from "@/lib/file-types";
import { hasGlobalCapability } from "@/lib/permissions";
import {
  getLibraryOverview,
  listLibraryFiles,
  type AddedPreset,
  type LibrarySortBy,
  type StatusFilter,
  type UsageFilter,
} from "@/lib/queries/library";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";
import { FILE_TYPES, type FileType } from "@/lib/types";

const SORT_BY: readonly LibrarySortBy[] = [
  "updatedAt",
  "createdAt",
  "title",
  "size",
  "placements",
];
const USAGE: readonly UsageFilter[] = ["all", "placed", "unplaced"];
const STATUS: readonly StatusFilter[] = ["all", "ready", "processing"];
const ADDED: readonly AddedPreset[] = ["all", "last7", "last30", "last90", "thisYear"];

/** Platform-level `curriculum.manage`. Learners never reach the library. */
async function requireLibraryAccess() {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;
  if (!hasGlobalCapability(viewer.role, "curriculum.manage", union)) {
    throw forbidden("You do not have access to the content library.");
  }
  return viewer;
}

export async function GET(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireLibraryAccess();
    const params = request.nextUrl.searchParams;
    const { page, pageSize } = readPaging(params);

    const typeParam = params.get("fileType");
    const fileType: FileType | "all" =
      typeParam && (FILE_TYPES as readonly string[]).includes(typeParam)
        ? (typeParam as FileType)
        : "all";

    const usage = readEnum(params.get("usage"), USAGE, "all");

    const [{ files, total }, overview] = await Promise.all([
      listLibraryFiles(viewer, {
        search: readSearch(params.get("search")),
        fileType,
        usage,
        status: readEnum(params.get("status"), STATUS, "all"),
        added: readEnum(params.get("added"), ADDED, "all"),
        sortBy: readEnum(params.get("sortBy"), SORT_BY, "updatedAt"),
        sortOrder: readEnum(params.get("sortOrder"), ["asc", "desc"] as const, "desc"),
        page,
        pageSize,
      }),
      // The band is fetched alongside the list but built from its own
      // unfiltered query — it answers a different question.
      getLibraryOverview(),
    ]);

    return { data: files, meta: { page, pageSize, total }, overview };
  });
}

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;

/**
 * Adds a link to the library.
 *
 * A link is a library row like any other — placed in many lessons, counted by
 * the placement machinery, covered by the deletion-impact preview. It simply
 * carries a `sourceUrl` where an upload carries bytes, and Strapi refuses a row
 * holding both or neither.
 *
 * ⚠️ The URL is validated and **stored**, never fetched. It reaches the browser
 * and is embedded or linked there; the server requesting it would be
 * server-side request forgery. See the content proxy for the guards.
 */
async function createLink(request: NextRequest, viewerId: string) {
  const body = ((await request.json().catch(() => null)) ?? {}) as {
    url?: unknown;
    title?: unknown;
    durationSeconds?: unknown;
  };

  const raw = typeof body.url === "string" ? body.url.trim() : "";
  if (!raw) throw badRequest("Paste a link first.");

  const media = classifyExternalUrl(raw);
  if (!media) throw badRequest("That link must be a full http:// or https:// address.");

  const title =
    (typeof body.title === "string" ? body.title.trim() : "") ||
    // A bare host is a poor name but an honest one, and the author can rename
    // it — better than an entry called "Untitled" among a hundred others.
    `${media.host} link`;

  // Offered because the sidebar shows durations and an embed cannot report its
  // own; it is a courtesy figure, so a nonsense value is simply dropped.
  const duration =
    typeof body.durationSeconds === "number" && Number.isFinite(body.durationSeconds)
      ? Math.max(0, Math.floor(body.durationSeconds)) || null
      : null;

  const created = await strapiFetch<StrapiResponse<{ documentId: string }>>("/library-files", {
    method: "POST",
    body: {
      data: {
        title,
        fileType: externalFileType(media),
        sourceUrl: media.url,
        durationSeconds: duration,
        uploadStatus: "complete",
        createdByUserId: viewerId,
      },
    },
  });

  return { data: created.data };
}

/**
 * Uploads a file into the library, or adds a link to one.
 *
 * Which is decided by the content type: a link is JSON, an upload is multipart.
 *
 * For an upload, order matters: the size cap is asserted **before** the bytes
 * leave for storage. A cap enforced after the upload still leaves the object
 * behind, and an orphaned object is storage nobody can find or reclaim.
 *
 * The row is created only once the asset is stored, so a failed upload never
 * leaves a library entry pointing at nothing.
 */
export async function POST(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireLibraryAccess();

    if (request.headers.get("content-type")?.includes("application/json")) {
      return createLink(request, viewer.id);
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw badRequest("Choose a file to upload.");
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw badRequest("That file is larger than the 200 MB limit.");
    }

    const title = String(form.get("title") ?? "").trim() || file.name || "Untitled";
    const fileType = detectFileType({ mimeType: file.type, fileName: file.name });

    const upload = new FormData();
    upload.append("files", file, file.name);
    const uploaded = await strapiFetch<{ id: number; url: string }[]>("/upload", {
      method: "POST",
      body: upload,
    });

    const asset = uploaded[0];
    if (!asset) throw badRequest("The upload did not complete. Please try again.");

    const created = await strapiFetch<StrapiResponse<{ documentId: string }>>("/library-files", {
      method: "POST",
      body: {
        data: {
          title,
          fileType,
          asset: asset.id,
          fileSizeBytes: file.size,
          uploadStatus: "complete",
          createdByUserId: viewer.id,
        },
      },
    });

    return { data: created.data };
  });
}
