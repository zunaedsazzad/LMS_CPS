import type { NextRequest } from "next/server";

import { badRequest, requireViewer, respond } from "@/lib/api";
import {
  parseInstructorProfile,
  serializeInstructorProfile,
} from "@/lib/instructor-profile";
import { getUserById, updateOwnProfile } from "@/lib/queries/users";

/** The caller's own profile, as the editor needs it. */
export async function GET() {
  return respond(async () => {
    const viewer = await requireViewer();
    const user = await getUserById(viewer.id);
    if (!user) throw badRequest("Your account could not be read.");

    return {
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
        bio: user.bio,
        role: user.role,
        ...parseInstructorProfile(user),
      },
    };
  });
}

/**
 * Edits **your own** profile, and nobody else's.
 *
 * ⚠️ There is no `userId` in the path or the body on purpose. The row updated
 * is the one the session names, so this route cannot be turned into a way to
 * rewrite another person's public page — the mistake the progress endpoints
 * were rewritten to close (see docs §10.2).
 *
 * `role` is likewise absent: promotion is an Admin decision made through
 * `/api/users/:id/role`, and accepting it here would let anyone promote
 * themselves.
 */
export async function PATCH(request: NextRequest) {
  return respond(async () => {
    const viewer = await requireViewer();
    const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;

    const data: Record<string, string | null> = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (name.length < 2) throw badRequest("A name needs at least 2 characters.");
      data.name = name.slice(0, 80);
    }

    if (typeof body.bio === "string" || body.bio === null) {
      const bio = typeof body.bio === "string" ? body.bio.trim() : "";
      data.bio = bio ? bio.slice(0, 1200) : null;
    }

    if (typeof body.image === "string" || body.image === null) {
      const image = typeof body.image === "string" ? body.image.trim() : "";
      if (image) {
        // An avatar URL goes straight into an `img src` on a public page, so it
        // gets the same protocol guard as everything else authored here.
        let parsed: URL;
        try {
          parsed = new URL(image);
        } catch {
          throw badRequest("An avatar needs a full http:// or https:// address.");
        }
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          throw badRequest("An avatar needs a full http:// or https:// address.");
        }
        data.image = parsed.toString();
      } else {
        data.image = null;
      }
    }

    // Sanitised on the way in as well as out: these are JSON text columns, and
    // a value that never reaches the database cannot be rendered from it.
    Object.assign(
      data,
      serializeInstructorProfile({
        qualifications: body.qualifications as string[] | undefined,
        skills: body.skills as never,
        socialLinks: body.socialLinks as never,
      }),
    );

    if (Object.keys(data).length === 0) throw badRequest("Nothing to update.");

    const updated = await updateOwnProfile(viewer.id, data);
    if (!updated) throw badRequest("Your account could not be updated.");

    return {
      data: {
        id: updated.id,
        name: updated.name,
        image: updated.image,
        bio: updated.bio,
        ...parseInstructorProfile(updated),
      },
    };
  });
}
