"use client";

import { Globe, Lock, Pencil, RotateCcw, Target } from "lucide-react";
import * as React from "react";

import {
  basicsErrors,
  courseToDraft,
  draftToPayload,
  hasAnyError,
  settingsErrors,
  type CourseFormDraft,
  type EditableCourse,
} from "@/components/courses/course-form";
import { ListEditor } from "@/components/courses/list-editor";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CoverField } from "@/components/ui/cover-field";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPatch } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import { cn, slugify } from "@/lib/utils";

const TABS = [
  { id: "basics", label: "Basics" },
  { id: "settings", label: "Settings" },
] as const;

type TabId = (typeof TABS)[number]["id"];

/**
 * The course editor.
 *
 * **Tabs, not a wizard.** A wizard walks you through decisions you have not
 * made yet, which is exactly wrong once you have opened the form to change one
 * field. The same field groups the create flow uses are simply laid out as
 * freely navigable tabs, with one Save.
 *
 * Mounted only while open, so each opening loads fresh data and starts from a
 * clean draft rather than whatever the last edit left behind.
 */
export function CourseEditDialog({
  open,
  onOpenChange,
  courseId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  onSaved?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <CourseEditForm courseId={courseId} onOpenChange={onOpenChange} onSaved={onSaved} />
      )}
    </Dialog>
  );
}

function CourseEditForm({
  courseId,
  onOpenChange,
  onSaved,
}: {
  courseId: string;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const toast = useToast();
  const [tab, setTab] = React.useState<TabId>("basics");
  const [saving, setSaving] = React.useState(false);

  const { data, error, loading } = useAsyncData(
    `course-edit:${courseId}`,
    () => apiGet<{ data: EditableCourse }>(`/api/courses/${courseId}`),
    "Could not load this course.",
  );

  const course = data?.data ?? null;

  /*
   * The draft is keyed to the course it was seeded from. Reading it back when
   * the two disagree means a load that arrives after mount seeds the form
   * without an effect writing state — and an edit in progress is never
   * clobbered by a late response.
   */
  const [edit, setEdit] = React.useState<{ id: string; draft: CourseFormDraft } | null>(null);
  const seeded = edit?.id === courseId ? edit.draft : null;
  const draft = seeded ?? (course ? courseToDraft(course) : null);

  function patch(changes: Partial<CourseFormDraft>) {
    if (!draft) return;
    setEdit({ id: courseId, draft: { ...draft, ...changes } });
  }

  const slugEdited = React.useRef(false);

  const trimmedSlug = draft?.slug.trim() ?? "";
  const debouncedSlug = useDebounced(trimmedSlug, 400);

  /*
   * `excludeId` is what makes this usable while editing: without it a course
   * always collides with its own slug and the form reports its existing URL as
   * taken the moment it opens.
   */
  const slugCheck = useAsyncData(
    debouncedSlug ? `slug:${courseId}:${debouncedSlug}` : "slug:none",
    async () =>
      debouncedSlug
        ? apiGet<{ available: boolean }>(
            `/api/courses/slug-available?slug=${encodeURIComponent(
              debouncedSlug,
            )}&excludeId=${encodeURIComponent(courseId)}`,
          )
        : null,
  );

  const slugStatus: "idle" | "checking" | "free" | "taken" = !trimmedSlug
    ? "idle"
    : trimmedSlug !== debouncedSlug || slugCheck.loading
      ? "checking"
      : slugCheck.error || !slugCheck.data
        ? "idle"
        : slugCheck.data.available
          ? "free"
          : "taken";

  const basics = draft ? basicsErrors(draft, slugStatus === "taken") : null;
  const settings = draft ? settingsErrors(draft) : null;

  const basicsValid = basics ? !hasAnyError(basics) : false;
  const settingsValid = settings ? !hasAnyError(settings) : false;

  /*
   * Compared against the SAVED course rather than tracked with a flag, so
   * typing a change and undoing it correctly leaves Save disabled.
   */
  const isDirty =
    Boolean(course && draft) &&
    JSON.stringify(draft) !== JSON.stringify(courseToDraft(course!));

  const canSave = !saving && basicsValid && settingsValid && isDirty;

  async function save() {
    if (!draft || !canSave) return;
    setSaving(true);
    try {
      await apiPatch(`/api/courses/${courseId}`, draftToPayload(draft));
      toast.add("success", `${draft.name.trim()} updated.`);
      onOpenChange(false);
      onSaved?.();
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not save those changes.",
      );
    } finally {
      setSaving(false);
    }
  }

  const noun = draft?.type === "batch" ? "batch" : "course";

  return (
    <DialogContent className="h-[min(44rem,88vh)] max-w-2xl lg:max-w-4xl">
      <DialogHeader className="pb-0">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Pencil className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle>{course ? `Edit ${noun}` : "Loading…"}</DialogTitle>
            <DialogDescription>{course?.name ?? " "}</DialogDescription>
          </div>
          {isDirty && (
            <button
              type="button"
              onClick={() => setEdit(null)}
              className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-text-subtle transition-colors hover:bg-accent hover:text-foreground sm:inline-flex"
            >
              <RotateCcw className="h-3 w-3" />
              Revert
            </button>
          )}
        </div>

        {/*
         * The tab rail renders from the first frame, even while loading.
         * Skeletonising chrome dissolves a real control into a grey bar and
         * back, which reads as a glitch rather than as progress.
         */}
        <nav className="mt-3 flex gap-1">
          {TABS.map((entry) => {
            const valid = entry.id === "basics" ? basicsValid : settingsValid;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                className={cn(
                  "flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2 pt-1 pb-2.5 text-[11px] font-bold tracking-wide uppercase transition-colors outline-none",
                  tab === entry.id
                    ? "border-primary text-foreground"
                    : "border-border text-text-subtle hover:text-foreground",
                )}
              >
                {entry.label}
                {/*
                 * A tab you are NOT on can be the one blocking Save. The dot is
                 * how you find it without hunting.
                 */}
                {!loading && draft && !valid && (
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-status-danger" />
                )}
              </button>
            );
          })}
        </nav>
      </DialogHeader>

      <DialogBody>
        {error ? (
          <p className="py-10 text-center text-sm text-status-danger-foreground">{error}</p>
        ) : !draft || !basics || !settings ? (
          <FieldSkeletons />
        ) : tab === "basics" ? (
          <BasicsTab
            draft={draft}
            errors={basics}
            slugStatus={slugStatus}
            onPatch={patch}
            onSlug={(value) => {
              slugEdited.current = true;
              patch({ slug: slugify(value) });
            }}
          />
        ) : (
          <SettingsTab draft={draft} errors={settings} onPatch={patch} />
        )}
      </DialogBody>

      <DialogFooter>
        <Button
          variant="outline"
          size="sm"
          className="h-10 gap-1.5 border-border-strong px-4"
          onClick={() => onOpenChange(false)}
          disabled={saving}
        >
          Cancel
        </Button>
        <Button
          size="sm"
          className="h-10 min-w-32 gap-2 px-5 font-semibold sm:min-w-40"
          disabled={!canSave}
          title={!isDirty && course ? "Nothing has changed yet" : undefined}
          onClick={() => void save()}
        >
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function BasicsTab({
  draft,
  errors,
  slugStatus,
  onPatch,
  onSlug,
}: {
  draft: CourseFormDraft;
  errors: { name: string; slug: string };
  slugStatus: "idle" | "checking" | "free" | "taken";
  onPatch: (changes: Partial<CourseFormDraft>) => void;
  onSlug: (value: string) => void;
}) {
  const noun = draft.type === "batch" ? "batch" : "course";

  return (
    <div className="flex flex-col gap-5">
      <Field label="Name" error={errors.name || undefined} required>
        <Input
          value={draft.name}
          maxLength={255}
          onChange={(event) => onPatch({ name: event.target.value })}
          className="h-11 text-base font-semibold"
        />
      </Field>

      {draft.type === "batch" && (
        <Field label="Label" hint="A short qualifier shown beside the name, like “2026 Morning”.">
          <Input
            value={draft.label}
            maxLength={100}
            onChange={(event) => onPatch({ label: event.target.value })}
            className="h-11 font-medium"
          />
        </Field>
      )}

      <Field
        label="URL"
        error={errors.slug || undefined}
        hint={
          slugStatus === "checking"
            ? "Checking…"
            : slugStatus === "free"
              ? "Available."
              : `This ${noun} lives at /courses/${draft.slug || "…"}`
        }
        required
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-sm text-text-subtle">/courses/</span>
          <Input
            value={draft.slug}
            maxLength={100}
            onChange={(event) => onSlug(event.target.value)}
            className={cn(
              "h-11 font-mono text-sm",
              slugStatus === "taken" && "border-status-danger",
              slugStatus === "free" && "border-status-success-border",
            )}
          />
        </div>
      </Field>

      <CoverField
        url={draft.coverUrl}
        hint="Shown on the catalogue card and at the top of the course page. Landscape works best."
        onChange={(image) =>
          onPatch({ coverId: image?.id ?? null, coverUrl: image?.url ?? null })
        }
      />

      <Field label="Description">
        <Textarea
          value={draft.description}
          rows={4}
          placeholder="What will learners get out of this?"
          onChange={(event) => onPatch({ description: event.target.value })}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subjects">
          <ListEditor
            value={draft.subject}
            onChange={(subject) => onPatch({ subject })}
            placeholder="Physics"
            max={20}
            variant="chips"
            splitOnComma
          />
        </Field>
        <Field label="Level">
          <Input
            value={draft.level}
            maxLength={100}
            placeholder="Beginner"
            onChange={(event) => onPatch({ level: event.target.value })}
            className="h-10"
          />
        </Field>
      </div>

      {/*
       * Open, not tucked behind a disclosure. These are the fields people come
       * to the editor to change, and a collapsed section reads as an absent
       * feature.
       */}
      <section className="space-y-4 rounded-lg border border-border bg-secondary/40 p-4">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Syllabus</h3>
        </div>

        <Field
          label="Learning outcomes"
          hint="Type one and press Enter, or use the + button. Repeat for each."
        >
          <ListEditor
            value={draft.learningOutcomes}
            onChange={(learningOutcomes) => onPatch({ learningOutcomes })}
            placeholder="Explain Newton's three laws"
            max={50}
          />
        </Field>

        <Field
          label="Prerequisites"
          hint="Type one and press Enter, or use the + button. Repeat for each."
        >
          <ListEditor
            value={draft.prerequisites}
            onChange={(prerequisites) => onPatch({ prerequisites })}
            placeholder="Basic algebra"
            max={50}
          />
        </Field>

        <Field label="Topics" hint="Commas split into separate topics.">
          <ListEditor
            value={draft.topics}
            onChange={(topics) => onPatch({ topics })}
            placeholder="Kinematics, Dynamics"
            max={50}
            variant="chips"
            splitOnComma
          />
        </Field>
      </section>
    </div>
  );
}

function SettingsTab({
  draft,
  errors,
  onPatch,
}: {
  draft: CourseFormDraft;
  errors: ReturnType<typeof settingsErrors>;
  onPatch: (changes: Partial<CourseFormDraft>) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <PrivacyChoice
          selected={draft.privacy === "private"}
          icon={Lock}
          title="Private"
          description="Off the catalogue. Only staff and people you enrol can reach it."
          onSelect={() => onPatch({ privacy: "private" })}
        />
        <PrivacyChoice
          selected={draft.privacy === "public"}
          icon={Globe}
          title="Public"
          description="Listed in the catalogue, open to enrolment."
          onSelect={() => onPatch({ privacy: "public" })}
        />
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-secondary/40 p-4">
        <ToggleRow
          label="Limit seats"
          hint="Cap how many learners can enrol."
          checked={draft.hasStudentLimit}
          onChange={(hasStudentLimit) => onPatch({ hasStudentLimit })}
        />
        {draft.hasStudentLimit && (
          <Field label="Maximum students" error={errors.seats || undefined}>
            <Input
              value={draft.maximumStudents}
              inputMode="numeric"
              placeholder="30"
              onChange={(event) => onPatch({ maximumStudents: event.target.value })}
              className="h-9"
            />
          </Field>
        )}

        <ToggleRow
          label="Set a start date"
          hint="Content stays locked until then."
          checked={draft.hasStartDate}
          onChange={(hasStartDate) => onPatch({ hasStartDate })}
        />
        {draft.hasStartDate && (
          <Field label="Starts" error={errors.startDate || undefined}>
            <Input
              type="datetime-local"
              value={draft.startDate}
              onChange={(event) => onPatch({ startDate: event.target.value })}
              className="h-9"
            />
          </Field>
        )}

        <ToggleRow
          label="Set an end date"
          checked={draft.hasEndDate}
          onChange={(hasEndDate) => onPatch({ hasEndDate })}
        />
        {draft.hasEndDate && (
          <>
            <Field label="Ends" error={errors.endDate || undefined}>
              <Input
                type="datetime-local"
                value={draft.endDate}
                onChange={(event) => onPatch({ endDate: event.target.value })}
                className="h-9"
              />
            </Field>
            <ToggleRow
              label="Keep access after it ends"
              hint="Turn off to lock content once the end date passes."
              checked={draft.accessAfterEnd}
              onChange={(accessAfterEnd) => onPatch({ accessAfterEnd })}
            />
          </>
        )}

        <ToggleRow
          label="Sequential progress"
          hint="Each item stays locked until the one before it is complete."
          checked={draft.sequentialProgress}
          onChange={(sequentialProgress) => onPatch({ sequentialProgress })}
        />
      </div>

      <div className="space-y-2.5 rounded-lg border border-border bg-secondary/40 p-4">
        <ToggleRow
          label="Set an enrolment window"
          hint="Outside it, nobody new can join."
          checked={draft.hasEnrollmentStart || draft.hasEnrollmentEnd}
          onChange={(enabled) =>
            onPatch({ hasEnrollmentStart: enabled, hasEnrollmentEnd: enabled })
          }
        />
        {(draft.hasEnrollmentStart || draft.hasEnrollmentEnd) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Opens" error={errors.enrollmentStart || undefined}>
              <Input
                type="datetime-local"
                value={draft.enrollmentStartDate}
                onChange={(event) => onPatch({ enrollmentStartDate: event.target.value })}
                className="h-9"
              />
            </Field>
            <Field label="Closes" error={errors.enrollmentEnd || undefined}>
              <Input
                type="datetime-local"
                value={draft.enrollmentEndDate}
                onChange={(event) => onPatch({ enrollmentEndDate: event.target.value })}
                className="h-9"
              />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
}

function PrivacyChoice({
  selected,
  icon: Icon,
  title,
  description,
  onSelect,
}: {
  selected: boolean;
  icon: typeof Globe;
  title: string;
  description: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-4 text-left transition-all",
        selected
          ? "border-primary bg-primary/5"
          : "border-border bg-card hover:border-border-strong",
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-lg",
          selected ? "bg-primary text-primary-foreground" : "bg-muted text-text-subtle",
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <span className="text-xs leading-relaxed text-text-subtle">{description}</span>
    </button>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-text-subtle">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
      />
    </label>
  );
}

/** Body-only skeletons; the header and tab rail are already real. */
function FieldSkeletons() {
  return (
    <div className="flex flex-col gap-5">
      {[
        ["w-24", "h-11"],
        ["w-20", "h-11"],
        ["w-28", "h-24"],
      ].map(([label, control], index) => (
        <div key={index} className="space-y-2">
          <div className={cn("h-2.5 animate-pulse rounded bg-skeleton", label)} />
          <div className={cn("w-full animate-pulse rounded-md bg-skeleton-strong", control)} />
        </div>
      ))}
      <div className="h-40 w-full animate-pulse rounded-lg bg-skeleton" />
    </div>
  );
}
