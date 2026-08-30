"use client";

import { ArrowRight, BookOpen, Check, Globe, Lock, RotateCcw, Sparkles, Target } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  basicsErrors,
  createEmptyDraft,
  draftToPayload,
  hasAnyError,
  settingsErrors,
  type CourseFormDraft,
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
import { ApiClientError, apiGet, apiPost } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { CourseType } from "@/lib/types";
import { cn, slugify } from "@/lib/utils";

const STEPS = [
  { id: "basics", label: "Basics" },
  { id: "publish", label: "Publish" },
] as const;

/**
 * The create wizard.
 *
 * The reference design has three steps — Basics, Pricing, Publish — split by
 * **what a step asks of you**, one decision each. Pricing is out of scope here
 * (there is no payment provider), so it is dropped rather than left as an empty
 * step: a step that asks nothing is a click, not a decision.
 *
 * Step 1 gates the button; step 2 is entirely optional and editable afterwards.
 *
 * The form is mounted only while the dialog is open, so every opening starts
 * from a genuinely fresh draft.
 *
 * That unmount is what replaces a pile of "clear this when the dialog opens"
 * effects — and, more importantly, the bug they invite, where one field is
 * reset and another quietly keeps the previous course's value.
 */
export function CourseCreateDialog({
  open,
  onOpenChange,
  type,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: CourseType;
  onCreated?: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <CourseCreateForm type={type} onOpenChange={onOpenChange} onCreated={onCreated} />
      )}
    </Dialog>
  );
}

function CourseCreateForm({
  type,
  onOpenChange,
  onCreated,
}: {
  type: CourseType;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();

  const [draft, setDraft] = React.useState<CourseFormDraft>(() => createEmptyDraft(type));
  const [stepIndex, setStepIndex] = React.useState(0);
  const [forward, setForward] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  const nameRef = React.useRef<HTMLInputElement>(null);

  const reset = React.useCallback(() => {
    setDraft(createEmptyDraft(type));
    setStepIndex(0);
  }, [type]);

  // Focused via a ref rather than the `autofocus` attribute: Chrome ignores the
  // attribute when the document already has focus, which is always true here.
  React.useEffect(() => {
    if (stepIndex !== 0) return;
    const id = window.setTimeout(() => nameRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [stepIndex]);

  function patch(changes: Partial<CourseFormDraft>) {
    setDraft((current) => ({ ...current, ...changes }));
  }

  // Typing a name seeds the slug, but only while the user has not written their
  // own — overwriting a hand-edited URL on every keystroke is maddening.
  const slugEdited = React.useRef(false);

  function setName(value: string) {
    patch({ name: value, ...(slugEdited.current ? {} : { slug: slugify(value) }) });
  }

  const trimmedSlug = draft.slug.trim();
  const debouncedSlug = useDebounced(trimmedSlug, 400);

  /*
   * Availability is advisory. The create handler re-checks and can still return
   * 409 — two people typing the same slug at once both see "available" here,
   * and only the write can decide between them. A failed check therefore
   * resolves to `idle` rather than blocking the form.
   */
  const slugCheck = useAsyncData(
    debouncedSlug ? `slug:${debouncedSlug}` : "slug:none",
    async () =>
      debouncedSlug
        ? apiGet<{ available: boolean }>(
            `/api/courses/slug-available?slug=${encodeURIComponent(debouncedSlug)}`,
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

  const basics = basicsErrors(draft, slugStatus === "taken");
  const settings = settingsErrors(draft);

  // Plain functions, not memos: the reads must happen at call time so a jump to
  // the first blocking step sees the values as they are now.
  function stepValid(index: number): boolean {
    return index === 0 ? !hasAnyError(basics) : !hasAnyError(settings);
  }

  const canSubmit = STEPS.every((_, index) => stepValid(index));
  const isLast = stepIndex === STEPS.length - 1;

  function goToStep(next: number) {
    setForward(next > stepIndex);
    setStepIndex(next);
  }

  async function submit() {
    if (!canSubmit) {
      // Jump to the blocker rather than firing a toast the user has to decode.
      goToStep(STEPS.findIndex((_, index) => !stepValid(index)));
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiPost<{ data: { documentId: string; slug: string } }>(
        "/api/courses",
        draftToPayload(draft),
      );
      toast.add("success", `${draft.name.trim()} created.`);
      onOpenChange(false);
      onCreated?.();
      // Straight into the new course: an empty course is not the finished job —
      // its curriculum is.
      router.push(`/courses/${response.data.slug || response.data.documentId}`);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not create that course.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const noun = type === "batch" ? "batch" : "course";
  const isDirty = draft.name.trim().length > 0 || draft.slug.trim().length > 0;

  return (
    // A fixed height, not a max: the frame must not resize between steps.
    <DialogContent className="h-[min(44rem,88vh)] max-w-2xl lg:max-w-4xl">
        <DialogHeader className="pb-0">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle>New {noun}</DialogTitle>
              <DialogDescription>
                Step {stepIndex + 1} of {STEPS.length} · {STEPS[stepIndex].label}
              </DialogDescription>
            </div>
            {isDirty && (
              <button
                type="button"
                onClick={reset}
                className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-text-subtle transition-colors hover:bg-accent hover:text-foreground sm:inline-flex"
              >
                <RotateCcw className="h-3 w-3" />
                Start over
              </button>
            )}
          </div>

          {/*
           * Underline tabs rather than numbered circles joined by a rule: the
           * connector-behind-the-dot problem simply does not arise.
           */}
          <nav className="mt-3 flex gap-1">
            {STEPS.map((step, index) => {
              const active = index === stepIndex;
              const done = index < stepIndex && stepValid(index);
              // Reachable once every step before it is satisfied. Going
              // backwards is always allowed.
              const reachable = index <= stepIndex || STEPS.slice(0, index).every((_, i) => stepValid(i));
              return (
                <button
                  key={step.id}
                  type="button"
                  disabled={!reachable || submitting}
                  onClick={() => goToStep(index)}
                  className={cn(
                    "group flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 pt-1 pb-2.5 text-[11px] font-bold tracking-wide uppercase transition-colors outline-none",
                    reachable && !submitting ? "cursor-pointer" : "cursor-not-allowed",
                    active
                      ? "border-primary text-foreground"
                      : done
                        ? "border-primary/40 text-text-subtle hover:text-foreground"
                        : "border-border text-text-subtle/70",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full text-[10px] transition-colors",
                      active
                        ? "bg-primary text-primary-foreground"
                        : done
                          ? "bg-primary/15 text-primary"
                          : "bg-muted text-text-subtle",
                    )}
                  >
                    {done ? <Check className="h-2.5 w-2.5" /> : index + 1}
                  </span>
                  {step.label}
                </button>
              );
            })}
          </nav>
        </DialogHeader>

        <div className="flex min-h-0 flex-1">
          <DialogBody
            key={stepIndex}
            className={cn(
              "animate-in fade-in duration-200",
              forward ? "slide-in-from-right-6" : "slide-in-from-left-6",
            )}
          >
            {stepIndex === 0 ? (
              <BasicsStep
                draft={draft}
                errors={basics}
                slugStatus={slugStatus}
                nameRef={nameRef}
                onName={setName}
                onSlug={(value) => {
                  slugEdited.current = true;
                  patch({ slug: slugify(value) });
                }}
                onPatch={patch}
                onAdvance={() => stepValid(0) && goToStep(1)}
              />
            ) : (
              <PublishStep draft={draft} errors={settings} onPatch={patch} />
            )}
          </DialogBody>

          {/* The live preview rail: the course is visible from the first
              keystroke rather than revealed at the end. */}
          <aside className="hidden w-72 shrink-0 flex-col gap-4 overflow-y-auto overscroll-contain border-l border-border-strong bg-secondary/20 px-4 py-5 lg:flex">
            <PreviewCard draft={draft} />
            <SettingsSummary draft={draft} />
          </aside>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            className="h-10 gap-1.5 border-border-strong px-4"
            onClick={() => (stepIndex === 0 ? onOpenChange(false) : goToStep(stepIndex - 1))}
            disabled={submitting}
          >
            {stepIndex === 0 ? "Cancel" : "Back"}
          </Button>
          <Button
            size="sm"
            className="h-10 min-w-32 gap-2 px-5 font-semibold sm:min-w-40"
            disabled={submitting || !stepValid(stepIndex)}
            onClick={() => (isLast ? void submit() : goToStep(stepIndex + 1))}
          >
            {isLast ? (
              <>
                {draft.privacy === "public" ? (
                  <Globe className="h-4 w-4" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {submitting
                  ? "Creating…"
                  : draft.privacy === "public"
                    ? "Create & publish"
                    : "Create"}
              </>
            ) : (
              <>
                Continue
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function BasicsStep({
  draft,
  errors,
  slugStatus,
  nameRef,
  onName,
  onSlug,
  onPatch,
  onAdvance,
}: {
  draft: CourseFormDraft;
  errors: { name: string; slug: string };
  slugStatus: "idle" | "checking" | "free" | "taken";
  nameRef: React.RefObject<HTMLInputElement | null>;
  onName: (value: string) => void;
  onSlug: (value: string) => void;
  onPatch: (changes: Partial<CourseFormDraft>) => void;
  onAdvance: () => void;
}) {
  const noun = draft.type === "batch" ? "batch" : "course";

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          What is this {noun} called?
        </h2>
        <p className="text-[13px] text-text-subtle">
          Everything else can wait — you can edit all of it later.
        </p>
      </div>

      <div className="space-y-2">
        <Input
          ref={nameRef}
          value={draft.name}
          maxLength={255}
          placeholder={draft.type === "batch" ? "Applied Physics" : "Introduction to Physics"}
          onChange={(event) => onName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onAdvance();
            }
          }}
          className={cn(
            "h-14 rounded-xl border-2 text-center text-base font-semibold sm:text-lg",
            errors.name && draft.name ? "border-status-danger" : "border-primary",
          )}
        />
        {errors.name && draft.name && (
          <p className="text-center text-xs text-status-danger-foreground">{errors.name}</p>
        )}
      </div>

      {draft.type === "batch" && (
        <Field label="Label" hint="A short qualifier shown beside the name, like “2026 Morning”.">
          <Input
            value={draft.label}
            maxLength={100}
            placeholder="2026 Morning"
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
              : `This ${noun} will live at /courses/${draft.slug || "…"}`
        }
        required
      >
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-sm text-text-subtle">/courses/</span>
          <Input
            value={draft.slug}
            maxLength={100}
            placeholder="introduction-to-physics"
            onChange={(event) => onSlug(event.target.value)}
            className={cn(
              "h-11 font-mono text-sm",
              slugStatus === "taken" && "border-status-danger",
              slugStatus === "free" && "border-status-success-border",
            )}
          />
        </div>
      </Field>

      <details className="group rounded-lg border border-border bg-secondary/40">
        <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-semibold">
          <BookOpen className="h-4 w-4 text-primary" />
          Details
          <span className="ml-auto text-[11px] font-normal text-text-subtle">
            {draft.description ? "Described" : "Optional"}
          </span>
        </summary>
        <div className="space-y-4 border-t border-border px-4 py-4">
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
        </div>
      </details>

      {/*
       * Open, not behind a disclosure. These were collapsed, which made the
       * outcome and prerequisite editors read as an absent feature rather than
       * an optional one.
       */}
      <section className="space-y-4 rounded-lg border border-border bg-secondary/40 p-4">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Syllabus</h3>
          <span className="ml-auto text-[11px] font-normal text-text-subtle">Optional</span>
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

function PublishStep({
  draft,
  errors,
  onPatch,
}: {
  draft: CourseFormDraft;
  errors: ReturnType<typeof settingsErrors>;
  onPatch: (changes: Partial<CourseFormDraft>) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          Who should see it?
        </h2>
        <p className="text-[13px] text-text-subtle">
          Everything on this step is optional and editable later.
        </p>
      </div>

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

function PreviewCard({ draft }: { draft: CourseFormDraft }) {
  return (
    <div>
      <p className="mb-2 text-[10px] font-bold tracking-widest text-text-subtle uppercase">
        Preview
      </p>
      <div className="overflow-hidden rounded-[12px] border border-border bg-card p-3 shadow-sm">
        <div className="mb-2.5 flex aspect-[1.4/1] w-full items-center justify-center rounded-[12px] bg-surface-panel ring-1 ring-border ring-inset">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <BookOpen className="h-6 w-6" />
          </span>
        </div>
        <h3 className="line-clamp-2 text-base leading-snug font-semibold text-foreground">
          {draft.name.trim() || `Untitled ${draft.type}`}
        </h3>
        {draft.label.trim() && (
          <p className="mt-0.5 text-xs text-muted-foreground">{draft.label.trim()}</p>
        )}
        {draft.subject.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {draft.subject.slice(0, 3).map((subject) => (
              <span
                key={subject}
                className="rounded-full border border-border px-2 py-0.5 text-[10px] text-text-subtle"
              >
                {subject}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsSummary({ draft }: { draft: CourseFormDraft }) {
  const rows: [string, string][] = [
    ["Visibility", draft.privacy === "public" ? "Public" : "Private"],
    ["Seats", draft.hasStudentLimit ? draft.maximumStudents || "—" : "Unlimited"],
    ["Progress", draft.sequentialProgress ? "Sequential" : "Flexible"],
    ["Starts", draft.hasStartDate && draft.startDate ? draft.startDate.replace("T", " ") : "Anytime"],
  ];

  return (
    <div>
      <p className="mb-2 text-[10px] font-bold tracking-widest text-text-subtle uppercase">
        Settings
      </p>
      <dl className="space-y-1.5 rounded-lg border border-border bg-card p-3">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 text-xs">
            <dt className="shrink-0 text-text-subtle">{label}</dt>
            <dd className="min-w-0 truncate text-right font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
