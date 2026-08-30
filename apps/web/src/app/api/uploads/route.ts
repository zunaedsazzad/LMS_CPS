import type { NextRequest } from "next/server";

import { badRequest, forbidden, requireViewer, respond } from "@/lib/api";
import { canManageBlog, hasGlobalCapability } from "@/lib/permissions";
import { staffedCapabilityUnion } from "@/lib/queries/staff";
import { mediaUrl, strapiFetch } from "@/lib/strapi";

/**
 * Puts one image into Strapi's media library and hands back its id.
 *
 * This endpoint **attaches nothing**. It stores bytes and returns an id; the
 * decision about whether this caller may put that image on *that* course or
 * *that* post is made by the route that saves the record, which is the only
 * place that knows which record is meant. Splitting it that way is what keeps
 * an instructor with `course.settings` on one course from being able to set a
 * cover on another simply by holding an upload token.
 *
 * The gate here is therefore the weaker question — may this person author
 * anything at all — and a student can never pass it.
 *
 * ⚠️ An upload whose form is then abandoned leaves an unreferenced file in
 * storage. That is inherent to uploading before saving (the Strapi admin panel
 * behaves the same way), and the alternative — holding the bytes in the browser
 * until save — moves a multi-megabyte payload into every form submission. The
 * media library lists orphans, and they can be deleted there.
 */

/**
 * Covers are rendered inline at card and hero sizes. The content library's
 * 200 MB ceiling is right for a lecture recording and absurd for a thumbnail:
 * a 40 MB "cover" is a mistake, and refusing it here is kinder than serving it
 * to every visitor.
 */
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** What the browser may send. Mirrors what Strapi's upload security allows. */
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];

export interface UploadedImage {
  id: number;
  url: string | null;
  name: string;
  width: number | null;
  height: number | null;
}

interface StrapiUploadedFile {
  id: number;
  url: string;
  name: string;
  width: number | null;
  height: number | null;
}

async function requireUploader() {
  const viewer = await requireViewer();
  const union = viewer.role === "instructor" ? await staffedCapabilityUnion(viewer) : null;

  const mayAuthor =
    canManageBlog(viewer.role) ||
    hasGlobalCapability(viewer.role, "curriculum.manage", union) ||
    hasGlobalCapability(viewer.role, "course.settings", union);

  if (!mayAuthor) throw forbidden("You do not have permission to upload images.");
  return viewer;
}

export async function POST(request: NextRequest) {
  return respond(async () => {
    await requireUploader();

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");

    if (!(file instanceof File) || file.size === 0) {
      throw badRequest("Choose an image to upload.");
    }
    /*
     * Both checks run before the bytes leave for storage. A cap enforced after
     * the upload still leaves the object behind, and an orphan nobody asked for
     * is worse than a refusal.
     */
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      throw badRequest("That file is not an image. Use a JPEG, PNG, WebP, AVIF or GIF.");
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw badRequest("That image is larger than the 8 MB limit.");
    }

    const upload = new FormData();
    upload.append("files", file, file.name);

    const uploaded = await strapiFetch<StrapiUploadedFile[]>("/upload", {
      method: "POST",
      body: upload,
    });

    const asset = uploaded[0];
    if (!asset) throw badRequest("The upload did not complete. Please try again.");

    const image: UploadedImage = {
      id: asset.id,
      // Absolutised here rather than in the browser: Strapi returns a
      // host-relative path for local storage, and the two apps are on
      // different origins in development.
      url: mediaUrl(asset.url),
      name: asset.name,
      width: asset.width,
      height: asset.height,
    };

    return { data: image };
  });
}
