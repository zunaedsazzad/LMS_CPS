/**
 * The role and capability contract.
 *
 * This is the AUTHORITATIVE copy — every real authorization decision is made
 * here, in Strapi, on every request. `apps/web/src/lib/permissions.ts` mirrors
 * these shapes so the frontend can render the right UI without a round trip;
 * that copy decides what is *shown*, this one decides what is *allowed*. Keep
 * the two in step.
 */

export const USER_ROLES = ['admin', 'content_manager', 'instructor', 'student'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

/**
 * An unrecognised role is treated as a student, not rejected.
 *
 * The claim comes from a signed token we minted, so a strange value means our
 * own data drifted — degrading to the least-privileged role keeps the request
 * safe while a 500 would take the whole app down for one bad row.
 */
export function coerceRole(value: unknown): UserRole {
  return isUserRole(value) ? value : 'student';
}

export const CAPABILITY_KEYS = [
  'curriculum.manage',
  'grading.manage',
  'enrollments.manage',
  'payments.manage',
  'communication.manage',
  'reviews.moderate',
  'referral.manage',
  'course.settings',
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];
export type Capabilities = Record<CapabilityKey, boolean>;

export function isCapabilityKey(value: unknown): value is CapabilityKey {
  return typeof value === 'string' && (CAPABILITY_KEYS as readonly string[]).includes(value);
}

/**
 * Drops unknown values, removes duplicates, returns canonical catalogue order.
 *
 * Grants arrive from a client form and are stored verbatim in a JSON column, so
 * this runs on the way in AND on the way out — a row written before a key was
 * retired must not resurrect it.
 */
export function sanitizeCapabilityKeys(value: unknown): CapabilityKey[] {
  if (!Array.isArray(value)) return [];
  const granted = new Set(value.filter(isCapabilityKey));
  return CAPABILITY_KEYS.filter((key) => granted.has(key));
}

export function buildCapabilities(granted: Iterable<CapabilityKey>, grantAll = false): Capabilities {
  const set = new Set(granted);
  return Object.fromEntries(
    CAPABILITY_KEYS.map((key) => [key, grantAll || set.has(key)])
  ) as Capabilities;
}

export const NO_CAPABILITIES: Capabilities = buildCapabilities([]);
export const ALL_CAPABILITIES: Capabilities = buildCapabilities([], true);

export const DEFAULT_STAFF_CAPABILITIES: CapabilityKey[] = [
  'curriculum.manage',
  'grading.manage',
  'communication.manage',
];

/**
 * What a Content Manager holds on every course: content authority without
 * people authority. They build the library and the courses; grading, rosters
 * and user administration are not theirs.
 */
export const CONTENT_MANAGER_CAPABILITIES: CapabilityKey[] = [
  'curriculum.manage',
  'course.settings',
];

export const CONTENT_MANAGER_CAPABILITY_SET: Capabilities = buildCapabilities(
  CONTENT_MANAGER_CAPABILITIES
);

/**
 * Who may READ another person's progress, by role alone.
 *
 * A Content Manager is on this list and holds no capability that put them
 * there, which is the point: seeing how a cohort is getting on is a fact about
 * the material, and they own the material. It is deliberately NOT expressed by
 * adding `grading.manage` to their set — that key also opens marking, result
 * publication and the roster's write paths, none of which are theirs.
 *
 * An instructor is absent here because their answer is not role-shaped: they
 * see progress on the courses they staff with `grading.manage`, and nothing
 * else. That check needs a course in scope, so it lives at the call site.
 */
export function canViewStudentProgress(role: UserRole): boolean {
  return role === 'admin' || role === 'content_manager';
}
