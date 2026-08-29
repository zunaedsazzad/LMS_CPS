import {
  Activity,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  ClipboardPen,
  CircleUser,
  FileStack,
  FileText,
  GraduationCap,
  Layers,
  Library,
  LayoutDashboard,
  ListChecks,
  Newspaper,
  Plus,
  Shield,
  SquareLibrary,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";

import type { CapabilityKey, Capabilities, UserRole } from "@/lib/permissions";

export const MENU_ITEM_IDS = [
  "overview",
  "courses-group",
  "manage-courses",
  "batches-group",
  "batches",
  "courses",
  "my-progress",
  "students-group",
  "manage-students",
  "students-by-course",
  "contents",
  "blog-group",
  "manage-blog",
  "assessments-group",
  "assessment-management",
  "exam-grading",
  "assignment-grading",
  "manage-staff",
  "manage-instructors",
  "manage-users",
  "account-group",
  "profile",
] as const;

export type MenuItemId = (typeof MENU_ITEM_IDS)[number];

const MENU_ITEM_ID_SET = new Set<string>(MENU_ITEM_IDS);

export function isMenuItemId(value: string): value is MenuItemId {
  return MENU_ITEM_ID_SET.has(value);
}

/**
 * A command, not a destination.
 *
 * An action selects its target panel and then fires a one-shot signal that
 * panel consumes. Actions are deliberately excluded from the selectable set and
 * never survive in `?section=` — a transient form is not a place you can be
 * linked back to.
 */
export const MENU_ACTION_IDS = [
  "create-course",
  "create-batch",
  "invite-student",
  "create-post",
] as const;
export type MenuActionId = (typeof MENU_ACTION_IDS)[number];

type Icon = typeof LayoutDashboard;

export interface MenuAction {
  id: MenuActionId;
  label: string;
  icon: Icon;
  targetItemId: MenuItemId;
}

export interface MenuLeaf {
  id: MenuItemId;
  label: string;
  icon: Icon;
  description: string;
  actions?: MenuAction[];
}

export interface MenuSubItem extends MenuLeaf {
  children?: MenuLeaf[];
}

export interface MenuItem extends MenuLeaf {
  children?: MenuSubItem[];
}

/**
 * A fired action on its way to the panel that fulfils it.
 *
 * The nonce is monotonic rather than a boolean: running the same action twice
 * in a row must still register, and a panel that mounts *because* of the action
 * has to see it on its very first render. Nonce `0` means nothing pending.
 */
export interface PendingAction {
  id: MenuActionId;
  nonce: number;
}

const ACCOUNT_GROUP: MenuItem = {
  id: "account-group",
  label: "Account",
  icon: UserCog,
  description: "Your profile and sign-in details.",
  children: [
    {
      id: "profile",
      label: "Profile",
      icon: CircleUser,
      description: "Your name, bio and account details.",
    },
  ],
};

/**
 * The blog, shared verbatim by the Admin and Content Manager navs.
 *
 * One constant rather than two copies because the two roles hold it on exactly
 * the same terms — the blog is the platform's own voice, and there is no
 * per-course anything to narrow it by. An Instructor never sees this, however
 * many courses they staff.
 */
const BLOG_GROUP: MenuItem = {
  id: "blog-group",
  label: "Blog",
  icon: Newspaper,
  description: "Articles on the public site.",
  actions: [
    { id: "create-post", label: "Write a post", icon: Plus, targetItemId: "manage-blog" },
  ],
  children: [
    {
      id: "manage-blog",
      label: "Manage posts",
      icon: FileText,
      description: "Write, schedule, publish and archive posts.",
    },
  ],
};

function adminItems(): MenuItem[] {
  return [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      description: "How the platform is doing at a glance.",
    },
    {
      // Courses, Batches and Students are three sibling groups of one shape:
      // the command that creates the thing leads, the list of them follows.
      id: "courses-group",
      label: "Courses",
      icon: Library,
      description: "Every course on the platform.",
      actions: [
        { id: "create-course", label: "Create a course", icon: Plus, targetItemId: "manage-courses" },
      ],
      children: [
        {
          id: "manage-courses",
          label: "Manage courses",
          icon: BookOpen,
          description: "Create, edit, archive and delete courses.",
        },
      ],
    },
    {
      // A batch IS a course, so this is a presentation peer of Courses and
      // nothing more: same panel, same endpoint, only the `type` filter differs.
      id: "batches-group",
      label: "Batches",
      icon: Layers,
      description: "Courses filed as batches.",
      actions: [
        { id: "create-batch", label: "Create a batch", icon: Plus, targetItemId: "batches" },
      ],
      children: [
        {
          id: "batches",
          label: "Manage batches",
          icon: SquareLibrary,
          description: "Create, edit, archive and delete batches.",
        },
      ],
    },
    {
      id: "students-group",
      label: "Students",
      icon: GraduationCap,
      description: "The learner roster and its enrolments.",
      actions: [
        { id: "invite-student", label: "Add a student", icon: UserPlus, targetItemId: "manage-students" },
      ],
      children: [
        {
          id: "students-by-course",
          label: "By course",
          icon: BookOpen,
          description: "The roster of one course at a time.",
        },
        {
          id: "manage-students",
          label: "All students",
          icon: UsersRound,
          description: "Every learner on the platform.",
        },
      ],
    },
    {
      id: "contents",
      label: "Content library",
      icon: FileStack,
      description: "Files uploaded once and placed into any lesson.",
    },
    BLOG_GROUP,
    {
      // Authoring and marking are one job seen from two ends, so they share a
      // group rather than sitting as unrelated top-level rows.
      id: "assessments-group",
      label: "Exams & assignments",
      icon: ClipboardList,
      description: "Author assessments and mark what comes back.",
      children: [
        {
          id: "assessment-management",
          label: "Assessment library",
          icon: ListChecks,
          description: "Author quizzes and place them into lessons.",
        },
        {
          id: "exam-grading",
          label: "Exam grading",
          icon: ClipboardCheck,
          description: "Mark timed exam submissions.",
        },
        {
          id: "assignment-grading",
          label: "Assignment grading",
          icon: ClipboardPen,
          description: "Mark assignment submissions.",
        },
      ],
    },
    {
      id: "manage-staff",
      label: "Staff",
      icon: Users,
      description: "Who teaches what, and who administers the platform.",
      children: [
        {
          id: "manage-instructors",
          label: "Instructors",
          icon: UserCheck,
          description: "Assign instructors to courses and set their capabilities.",
        },
        {
          id: "manage-users",
          label: "Users & roles",
          icon: Shield,
          description: "Every account, and the role each one holds.",
        },
      ],
    },
    ACCOUNT_GROUP,
  ];
}

/**
 * A Content Manager's nav is the admin one minus everything that ACTS on
 * people.
 *
 * They see how learners are getting on — a fact about the material they own —
 * but there is no staff, no users, no grading, and no `invite-student` action:
 * reading a roster is not the same authority as changing who is on it.
 */
function contentManagerItems(): MenuItem[] {
  return [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      description: "What is in the library and the catalogue.",
    },
    {
      id: "courses-group",
      label: "Courses",
      icon: Library,
      description: "Every course on the platform.",
      actions: [
        { id: "create-course", label: "Create a course", icon: Plus, targetItemId: "manage-courses" },
      ],
      children: [
        {
          id: "manage-courses",
          label: "Manage courses",
          icon: BookOpen,
          description: "Create and edit courses and their curriculum.",
        },
      ],
    },
    {
      id: "batches-group",
      label: "Batches",
      icon: Layers,
      description: "Courses filed as batches.",
      actions: [
        { id: "create-batch", label: "Create a batch", icon: Plus, targetItemId: "batches" },
      ],
      children: [
        {
          id: "batches",
          label: "Manage batches",
          icon: SquareLibrary,
          description: "Create and edit batches and their curriculum.",
        },
      ],
    },
    {
      // Read-only. No `invite-student` action here, unlike the admin's copy of
      // this group — a Content Manager sees the roster, they do not set it.
      id: "students-group",
      label: "Students",
      icon: GraduationCap,
      description: "How learners are getting on with the material.",
      children: [
        {
          id: "students-by-course",
          label: "By course",
          icon: BookOpen,
          description: "The roster of one course at a time.",
        },
        {
          id: "manage-students",
          label: "All students",
          icon: UsersRound,
          description: "Every learner on the platform.",
        },
      ],
    },
    {
      id: "contents",
      label: "Content library",
      icon: FileStack,
      description: "Files uploaded once and placed into any lesson.",
    },
    {
      id: "assessment-management",
      label: "Assessment library",
      icon: ListChecks,
      description: "Author quizzes and place them into lessons.",
    },
    BLOG_GROUP,
    ACCOUNT_GROUP,
  ];
}

/**
 * Instructors get the admin order, flattened wherever a group would hold a
 * single row: they cannot create a course or a batch, so Courses and Batches
 * are destinations rather than groups.
 *
 * There is no platform-wide learner roster here on purpose — that job is
 * per-course, on the course's own Students tab.
 */
function instructorItems(): MenuItem[] {
  return [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      description: "Your courses and what needs marking.",
    },
    {
      id: "manage-courses",
      label: "Courses",
      icon: Library,
      description: "The courses you are assigned to.",
    },
    {
      id: "batches",
      label: "Batches",
      icon: Layers,
      description: "The batches you are assigned to.",
    },
    {
      id: "students-by-course",
      label: "Students",
      icon: GraduationCap,
      description: "Who is enrolled on your courses, and how far each has got.",
    },
    {
      id: "contents",
      label: "Content library",
      icon: FileStack,
      description: "Files uploaded once and placed into any lesson.",
    },
    {
      id: "assessments-group",
      label: "Exams & assignments",
      icon: ClipboardList,
      description: "Author assessments and mark what comes back.",
      children: [
        {
          id: "assessment-management",
          label: "Assessment library",
          icon: ListChecks,
          description: "Author quizzes and place them into your lessons.",
        },
        {
          id: "exam-grading",
          label: "Exam grading",
          icon: ClipboardCheck,
          description: "Mark timed exam submissions.",
        },
        {
          id: "assignment-grading",
          label: "Assignment grading",
          icon: ClipboardPen,
          description: "Mark assignment submissions.",
        },
      ],
    },
    ACCOUNT_GROUP,
  ];
}

function studentItems(): MenuItem[] {
  return [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      description: "Where you are up to, and what is next.",
    },
    {
      id: "courses",
      label: "My courses",
      icon: GraduationCap,
      description: "Everything you are enrolled in.",
    },
    {
      id: "my-progress",
      label: "My progress",
      icon: Activity,
      description: "What you have reached, your scores, and when you have been working.",
    },
    ACCOUNT_GROUP,
  ];
}

/**
 * Instructor entries that need a specific capability.
 *
 * An entry appears only when at least one assigned course grants it — a union
 * computed server-side. Absent that summary, hide it: a secure default beats
 * exposing a panel the backend would reject anyway.
 *
 * ⚠️ `batches` must NEVER appear in this map. It and `manage-courses` render
 * the same panel over the same endpoint, differing only by the `type` filter.
 * Gating one and not the other would make `course.type` decide permissions —
 * and `type` is presentation only.
 */
const INSTRUCTOR_ITEM_CAPABILITY: Partial<Record<MenuItemId, CapabilityKey>> = {
  contents: "curriculum.manage",
  "assessment-management": "curriculum.manage",
  "exam-grading": "grading.manage",
  "assignment-grading": "grading.manage",
  // Someone else's progress is a fact about a person, so it rides on the same
  // capability that lets you mark their work.
  "students-by-course": "grading.manage",
};

function instructorItemAllowed(itemId: MenuItemId, capabilities: Capabilities): boolean {
  const required = INSTRUCTOR_ITEM_CAPABILITY[itemId];
  return !required || capabilities[required];
}

/** Drops gated entries the instructor holds nowhere, then prunes empty groups. */
function filterInstructorItems(items: MenuItem[], capabilities: Capabilities): MenuItem[] {
  const result: MenuItem[] = [];
  for (const item of items) {
    if (!item.children) {
      if (instructorItemAllowed(item.id, capabilities)) result.push(item);
      continue;
    }
    const children = item.children.filter((child) => instructorItemAllowed(child.id, capabilities));
    // A group whose every child was gated away becomes an empty disclosure —
    // drop the group itself rather than leave one behind.
    if (children.length > 0) result.push({ ...item, children });
  }
  return result;
}

export function getMenuItems(
  role: UserRole,
  staffedCapabilities: Capabilities | null = null,
): MenuItem[] {
  switch (role) {
    case "admin":
      return adminItems();
    case "content_manager":
      return contentManagerItems();
    case "instructor":
      return filterInstructorItems(
        instructorItems(),
        staffedCapabilities ?? ({} as Capabilities),
      );
    default:
      return studentItems();
  }
}

/** Every row at every level, parents included — the set `?section=` validates against. */
export function getSelectableItems(items: MenuItem[]): MenuLeaf[] {
  return items.flatMap((item) => [
    item,
    ...(item.children ?? []).flatMap((sub) => [sub, ...(sub.children ?? [])]),
  ]);
}

export function getMenuItemById(items: MenuItem[], id: MenuItemId | null): MenuLeaf | null {
  if (!id) return null;
  return getSelectableItems(items).find((item) => item.id === id) ?? null;
}

/** The nearest parent a row hangs under — its shelf if it has one, else its group. */
export function getParentItem(items: MenuItem[], id: MenuItemId | null): MenuLeaf | null {
  if (!id) return null;
  for (const item of items) {
    for (const sub of item.children ?? []) {
      if (sub.children?.some((child) => child.id === id)) return sub;
      if (sub.id === id) return item;
    }
  }
  return null;
}

/** The first row under a parent that owns no panel of its own. */
export function getFirstChildId(items: MenuItem[], id: MenuItemId | null): MenuItemId | null {
  if (!id) return null;
  for (const item of items) {
    if (item.id === id) return item.children?.[0]?.id ?? null;
    const sub = item.children?.find((candidate) => candidate.id === id);
    if (sub) return sub.children?.[0]?.id ?? null;
  }
  return null;
}

/**
 * Resolves a requested section to one that actually renders a panel.
 *
 * A `?section=` naming a group or a shelf resolves through to its first real
 * child — deep links from outside the nav (an email, the overview's quick
 * links) can legitimately name a parent. Two hops is the depth the nav has.
 */
export function resolveSelectedItem(
  items: MenuItem[],
  requested: string | null,
): MenuItemId | null {
  const selectable = getSelectableItems(items);
  if (selectable.length === 0) return null;

  let id: MenuItemId | null =
    requested && isMenuItemId(requested) && selectable.some((item) => item.id === requested)
      ? requested
      : (selectable[0]?.id ?? null);

  for (let hop = 0; hop < 2; hop += 1) {
    const child = getFirstChildId(items, id);
    if (!child) break;
    id = child;
  }

  return id;
}
