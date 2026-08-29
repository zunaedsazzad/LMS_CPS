import "server-only";

import { listUsers } from "@/lib/queries/users";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

export interface PlatformStudentRow {
  userId: string;
  name: string | null;
  email: string;
  joinedAt: string;
  /** Enrollments that still hold a seat — `removed` rows are not counted. */
  enrollments: number;
  /** Of those, the ones actually admitted. `paused` is on the roster, not in. */
  active: number;
}

interface EnrollmentRow {
  userId: string;
  status: string;
}

/**
 * Every learner on the platform, with how many courses each is on.
 *
 * ⚠️ **No "last active" column, deliberately.** Producing one for a page of
 * learners means the newest progress row *per user*, which Strapi's REST layer
 * cannot express — the honest versions are a query per learner or a bounded
 * scan that silently reports the quietest people as never active, and a wrong
 * "never active" is the single most misleading thing this list could say. The
 * drill-in already answers it properly, with a heatmap and an activity feed.
 *
 * The enrollment counts ARE bulk: one query for the whole page, matched in
 * memory, because users live in Better Auth's tables and enrollments in
 * Strapi's, so there is no join to push down.
 */
export async function listPlatformStudents({
  search,
  page,
  pageSize,
}: {
  search: string | null;
  page: number;
  pageSize: number;
}): Promise<{ rows: PlatformStudentRow[]; total: number }> {
  const { users, total } = await listUsers({ role: "student", search, page, pageSize });
  if (users.length === 0) return { rows: [], total };

  const enrollments = await strapiFetch<StrapiResponse<EnrollmentRow[]>>("/course-enrollments", {
    query: {
      "filters[userId][$in]": users.map((user) => user.id),
      "filters[status][$ne]": "removed",
      "fields[0]": "userId",
      "fields[1]": "status",
      // A page of 20 learners on 25 courses each is still inside this bound;
      // beyond it the counts would understate, so it is set well clear.
      "pagination[pageSize]": 1000,
    },
  });

  const counts = new Map<string, { enrollments: number; active: number }>();
  for (const row of enrollments.data) {
    const entry = counts.get(row.userId) ?? { enrollments: 0, active: 0 };
    entry.enrollments += 1;
    if (row.status === "active") entry.active += 1;
    counts.set(row.userId, entry);
  }

  return {
    rows: users.map((user) => ({
      userId: user.id,
      name: user.name,
      email: user.email,
      joinedAt: user.createdAt,
      enrollments: counts.get(user.id)?.enrollments ?? 0,
      active: counts.get(user.id)?.active ?? 0,
    })),
    total,
  };
}
