import type { NextRequest } from "next/server";

import { readEnum, readPaging, readSearch, requireRoles, respond } from "@/lib/api";
import { USER_ROLES, type UserRole } from "@/lib/permissions";
import { listUsers } from "@/lib/queries/users";

/**
 * The user directory. Admin only.
 *
 * Not merely because the panel is admin-only in the nav — a hand-typed request
 * must be refused too, which is why the check is here rather than in the
 * component that renders the result.
 */
export async function GET(request: NextRequest) {
  return respond(async () => {
    await requireRoles(["admin"]);

    const params = request.nextUrl.searchParams;
    const { page, pageSize } = readPaging(params);
    const roleParam = params.get("role");
    const role = roleParam ? readEnum<UserRole | "all">(roleParam, [...USER_ROLES, "all"], "all") : "all";

    const { users, total } = await listUsers({
      search: readSearch(params.get("search")),
      role: role === "all" ? null : role,
      page,
      pageSize,
    });

    return { data: users, meta: { page, pageSize, total } };
  });
}
