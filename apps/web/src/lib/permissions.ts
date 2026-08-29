/**
 * The role and capability contract, shared by both apps.
 *
 * `apps/cms/src/lib/permissions.ts` holds the *authoritative* copy — Strapi
 * makes every real authorization decision. This module exists so the web app
 * can render the right UI without a round trip, and it must stay in step with
 * the CMS one. Anything here decides what is *shown*; nothing here decides what
 * is *allowed*.
 */

export const USER_ROLES = ["admin", "content_manager", "instructor", "student"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: "Admin",
  content_manager: "Content Manager",
  instructor: "Instructor",
  student: "Student",
};

export const ROLE_DESCRIPTION: Record<UserRole, string> = {
  admin: "Full control of the platform. Manages users and assigns their roles.",
  content_manager: "Creates and manages courses, lessons and the content library.",
  instructor: "Runs the courses they are assigned to, and sees their students' progress.",
  student: "Enrols in courses, studies lessons, takes quizzes and tracks progress.",
};

/**
 * The eight-key catalogue, in canonical order.
 *
 * Keys whose subsystem is not built yet (`payments.manage`, `reviews.moderate`,
 * `referral.manage`) are still defined: a staff grant that already carries them
 * stays valid when those land, and dropping them now would mean a migration
 * later. They simply gate nothing today.
 */
export const CAPABILITY_KEYS = [
  "curriculum.manage",
  "grading.manage",
  "enrollments.manage",
  "payments.manage",
  "communication.manage",
  "reviews.moderate",
  "referral.manage",
  "course.settings",
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];
export type Capabilities = Record<CapabilityKey, boolean>;

export interface CapabilityDef {
  key: CapabilityKey;
  label: string;
  description: string;
  /** Whether this capability's subsystem exists in the app today. */
  active: boolean;
}

export const CAPABILITY_CATALOG: readonly CapabilityDef[] = [
  {
    key: "curriculum.manage",
    label: "Curriculum Management",
    description: "Create and edit lessons and items; use the content and assessment libraries.",
    active: true,
  },
  {
    key: "grading.manage",
    label: "Grading & Submissions",
    description: "View and grade student submissions.",
    active: true,
  },
  {
    key: "enrollments.manage",
    label: "Enrollment Management",
    description: "Enroll, view and remove students.",
    active: true,
  },
  {
    key: "payments.manage",
    label: "Payment Plan Management",
    description: "Set up and edit pricing, plans and discounts.",
    active: false,
  },
  {
    key: "communication.manage",
    label: "Announcements, Classes & Q&A",
    description: "Post announcements, schedule classes, answer questions.",
    active: false,
  },
  {
    key: "reviews.moderate",
    label: "Review Moderation",
    description: "Manage and respond to course reviews.",
    active: false,
  },
  {
    key: "referral.manage",
    label: "Referral Management",
    description: "Configure the course referral program.",
    active: false,
  },
  {
    key: "course.settings",
    label: "Course Settings",
    description: "Edit course details, schedule and privacy.",
    active: true,
  },
];

export function isCapabilityKey(value: unknown): value is CapabilityKey {
  return typeof value === "string" && (CAPABILITY_KEYS as readonly string[]).includes(value);
}

/**
 * Drops unknown values, removes duplicates, and returns the result in canonical
 * catalogue order. Never trust an incoming key array — it arrives from a client
 * form and is stored verbatim.
 */
export function sanitizeCapabilityKeys(value: unknown): CapabilityKey[] {
  if (!Array.isArray(value)) return [];
  const granted = new Set(value.filter(isCapabilityKey));
  return CAPABILITY_KEYS.filter((key) => granted.has(key));
}

export function buildCapabilities(
  granted: Iterable<CapabilityKey>,
  grantAll = false,
): Capabilities {
  const set = new Set(granted);
  return Object.fromEntries(
    CAPABILITY_KEYS.map((key) => [key, grantAll || set.has(key)]),
  ) as Capabilities;
}

export const NO_CAPABILITIES: Capabilities = buildCapabilities([]);
export const ALL_CAPABILITIES: Capabilities = buildCapabilities([], true);

/** What a newly assigned instructor gets. */
export const DEFAULT_STAFF_CAPABILITIES: CapabilityKey[] = [
  "curriculum.manage",
  "grading.manage",
  "communication.manage",
];

export type CapabilityPresetId = "default" | "full" | "grading" | "custom";

export const CAPABILITY_PRESETS: readonly {
  id: CapabilityPresetId;
  label: string;
  description: string;
  permissions: CapabilityKey[];
}[] = [
  {
    id: "default",
    label: "Default",
    description: "Curriculum, grading and communication — what a new assignment gets.",
    permissions: DEFAULT_STAFF_CAPABILITIES,
  },
  {
    id: "full",
    label: "Full access",
    description: "Every capability on this course.",
    permissions: [...CAPABILITY_KEYS],
  },
  {
    id: "grading",
    label: "Grading only",
    description: "Grade submissions; no curriculum or roster access.",
    permissions: ["grading.manage"],
  },
  { id: "custom", label: "Custom", description: "Pick individual capabilities.", permissions: [] },
];

export function matchCapabilityPreset(granted: CapabilityKey[]): CapabilityPresetId {
  const sorted = sanitizeCapabilityKeys(granted).join(",");
  for (const preset of CAPABILITY_PRESETS) {
    if (preset.id === "custom") continue;
    if (sanitizeCapabilityKeys(preset.permissions).join(",") === sorted) return preset.id;
  }
  return "custom";
}

/**
 * The capabilities a Content Manager holds on every course.
 *
 * Content authority without people authority: they build the library and the
 * courses, but grading, rosters and user administration are not theirs. This is
 * the one place that definition lives.
 */
export const CONTENT_MANAGER_CAPABILITIES: CapabilityKey[] = [
  "curriculum.manage",
  "course.settings",
];

/** The shape every course-scoped screen receives. */
export interface CoursePermissions {
  isLoggedIn: boolean;
  isAdmin: boolean;
  isContentManager: boolean;
  isAssignedInstructor: boolean;
  isCourseStaff: boolean;
  isEnrolled: boolean;
  hasValidAccess: boolean;
  canEnroll: boolean;
  enrollmentStatus: string | null;
  capabilities: Capabilities;
}

export const ANONYMOUS_COURSE_PERMISSIONS: CoursePermissions = {
  isLoggedIn: false,
  isAdmin: false,
  isContentManager: false,
  isAssignedInstructor: false,
  isCourseStaff: false,
  isEnrolled: false,
  hasValidAccess: false,
  canEnroll: false,
  enrollmentStatus: null,
  capabilities: NO_CAPABILITIES,
};

/**
 * Platform-wide capability check, for screens that are not course-scoped — the
 * content and assessment libraries.
 *
 * An instructor passes when they hold the key on **at least one** course they
 * staff, because the library is a single org-wide pool rather than a per-course
 * one. `staffedCapabilities` is that union, computed server-side; absent it,
 * refuse. Hiding a panel the backend would reject anyway is the safe default.
 */
export function hasGlobalCapability(
  role: UserRole,
  capability: CapabilityKey,
  staffedCapabilities: Capabilities | null = null,
): boolean {
  if (role === "admin") return true;
  if (role === "content_manager") return CONTENT_MANAGER_CAPABILITIES.includes(capability);
  if (role === "instructor") return staffedCapabilities?.[capability] ?? false;
  return false;
}

/** Only an Admin may change what someone else can do. */
export function canManageUsers(role: UserRole): boolean {
  return role === "admin";
}

/**
 * Who may READ another person's progress, by role alone.
 *
 * A Content Manager is here and holds no capability that put them there: seeing
 * how a cohort is getting on is a fact about the material, and they own the
 * material. Deliberately NOT expressed by adding `grading.manage` to their set,
 * which would also open marking, result publication and the roster's writes.
 *
 * An instructor is absent because their answer is not role-shaped — they see
 * the courses they staff with `grading.manage` and nothing else, which needs a
 * course in scope.
 */
export function canViewStudentProgress(role: UserRole): boolean {
  return role === "admin" || role === "content_manager";
}

/** Assigning staff is a platform-membership decision, never a course capability. */
export function canManageCourseStaff(role: UserRole): boolean {
  return role === "admin";
}

/**
 * Whether to OFFER the enrol-by-hand control, not whether a request may make
 * one — Strapi decides that, per course, on `enrollments.manage`.
 *
 * Admin only, and narrower than the real rule on purpose. An instructor may
 * hold `enrollments.manage` on a course, but the roster screen is reached
 * through `grading.manage` and does not resolve the other key, so offering them
 * a button that would 403 about half the time is worse than not offering it.
 * A Content Manager reads the roster and never sets it.
 */
export function canEnrolStudents(role: UserRole): boolean {
  return role === "admin";
}

export function canCreateCourse(role: UserRole): boolean {
  return role === "admin" || role === "content_manager";
}

/**
 * Who may write the blog.
 *
 * Flat, like `canCreateCourse`, and never a role floor: an Instructor must not
 * inherit the blog from sitting below a Content Manager in some ordering. The
 * blog is the platform's own voice rather than a course's, which is exactly why
 * it is the one authoring surface an instructor does not reach, however many
 * courses they staff.
 */
export function canManageBlog(role: UserRole): boolean {
  return role === "admin" || role === "content_manager";
}
