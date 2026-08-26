import type { NextRequest } from "next/server";

import { badRequest, forbidden, notFound, requireRoles, respond } from "@/lib/api";
import { isUserRole } from "@/lib/permissions";
import { countAdmins, getUserById, setUserRole } from "@/lib/queries/users";

/**
 * Changes one user's role. Admin only.
 *
 * Two refusals beyond the role check, both about not locking anyone out:
 *
 *  - **An admin cannot demote themselves.** They would lose the panel mid-click
 *    and, if they were the only admin, the platform would have none.
 *  - **The last admin cannot be demoted by anyone.** With zero admins nobody can
 *    assign roles again, and recovery means running `npm run set-role` against
 *    the database by hand.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  return respond(async () => {
    const viewer = await requireRoles(["admin"]);
    const { userId } = await params;

    const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
    const role = body?.role;

    if (!isUserRole(role)) throw badRequest("Unknown role.");

    const target = await getUserById(userId);
    if (!target) throw notFound("No such user.");

    if (target.role === role) return { data: target };

    if (target.role === "admin" && role !== "admin") {
      if (target.id === viewer.id) {
        throw forbidden("You cannot change your own role. Ask another admin.");
      }
      if ((await countAdmins()) <= 1) {
        throw forbidden("This is the last admin. Promote someone else first.");
      }
    }

    const updated = await setUserRole(userId, role);
    if (!updated) throw notFound("No such user.");

    return { data: updated };
  });
}
