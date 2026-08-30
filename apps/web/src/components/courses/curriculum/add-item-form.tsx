"use client";

import {
  ArrowLeft,
  Check,
  Eye,
  FileStack,
  Link as LinkIcon,
  ListChecks,
  Pencil,
  Search,
  Text,
  TriangleAlert,
} from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPost, queryString } from "@/lib/api-client";
import {
  defaultResultVisibility,
  FACET_LABEL,
  RESULT_VISIBILITY_FACETS,
  RESULT_VISIBILITY_WINDOWS,
  WINDOW_LABEL,
  type AssessmentRow,
  type ResultVisibility,
  type ResultVisibilityFacet,
  type ResultVisibilityWindowKey,
} from "@/lib/assessments";
import { classifyExternalUrl, type ExternalMedia } from "@/lib/external-media";
import { FILE_TYPE_LABEL } from "@/lib/file-types";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import { renderMarkdown } from "@/lib/markdown";
import type { LibraryFileRow } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface AddItemFormProps {
  courseId: string;
  lessonId: string;
  lessonName: string;
  onCancel: () => void;
  onPlaced: () => void;
}

interface LibraryResponse {
  data: LibraryFileRow[];
  meta: { total: number };
}

interface AssessmentListResponse {
  data: AssessmentRow[];
  meta: { total: number };
}

/**
 * Which of the four things this form is adding.
 *
 * It doubles as the wire value for `itemType`, except for `link` — a link is a
 * library entry, so it is created in the library and then placed as a `file`.
 * That is the whole reason a pasted video is reusable across courses.
 */
type Source = "file" | "assessment" | "text" | "link";

/** What the title field says before the thing being placed has a name. */
const TITLE_PLACEHOLDER: Record<Source, string> = {
  file: "Pick a file first",
  assessment: "Pick an assessment first",
  text: "Name this reading",
  link: "Name this link",
};

/**
 * Adds content to a lesson.
 *
 * Two steps in one screen: choose or write the thing, then describe the
 * placement. What is set on the right belongs to the PLACEMENT — a title
 * override, a description, whether it is a free preview, when it unlocks, and
 * for an assessment the mode, the clock and the result-visibility matrix. A
 * file's or assessment's own content belongs to its library and is edited
 * there, which is what lets one assessment be an exam in one course and an
 * assignment in another.
 *
 * A **reading** is the exception: its body is written here and stored on the
 * placement, because a passage belongs to the lesson it was written for.
 *
 * A **link** is not a fourth item type. It creates a library entry and places
 * it as a file, so a video pasted once is reusable, counted and covered by the
 * deletion-impact preview like everything else in the library.
 */
export function AddItemForm({
  courseId,
  lessonId,
  lessonName,
  onCancel,
  onPlaced,
}: AddItemFormProps) {
  const toast = useToast();
  const [source, setSource] = React.useState<Source>("file");
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);
  const [selected, setSelected] = React.useState<LibraryFileRow | null>(null);
  const [selectedAssessment, setSelectedAssessment] = React.useState<AssessmentRow | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [freePreview, setFreePreview] = React.useState(false);
  const [isHidden, setIsHidden] = React.useState(false);
  const [scheduledDate, setScheduledDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Reading-only.
  const [textBody, setTextBody] = React.useState("");
  const [previewing, setPreviewing] = React.useState(false);

  // Link-only.
  const [linkUrl, setLinkUrl] = React.useState("");

  // Assessment-only placement settings.
  const [mode, setMode] = React.useState<"exam" | "assignment">("exam");
  const [timeLimit, setTimeLimit] = React.useState("");
  const [submissionEndsAt, setSubmissionEndsAt] = React.useState("");
  const [allowLate, setAllowLate] = React.useState(false);
  const [shuffle, setShuffle] = React.useState(false);
  const [requiredToAttempt, setRequiredToAttempt] = React.useState(true);
  const [visibility, setVisibility] = React.useState<ResultVisibility>(defaultResultVisibility);

  const params = { search: debouncedSearch, pageSize: 20, sortBy: "updatedAt" };
  const { data, loading } = useAsyncData(
    `library-picker:${JSON.stringify(params)}`,
    () => apiGet<LibraryResponse>(`/api/library-files${queryString(params)}`),
    "Could not load the library.",
  );

  const { data: assessmentData, loading: assessmentsLoading } = useAsyncData(
    `assessment-picker:${debouncedSearch}`,
    () =>
      apiGet<AssessmentListResponse>(
        `/api/assessments${queryString({ search: debouncedSearch })}`,
      ),
    "Could not load the assessment library.",
  );

  const files = data?.data ?? [];
  const assessments = assessmentData?.data ?? [];

  const chosen = source === "file" ? selected : source === "assessment" ? selectedAssessment : null;
  const chosenTitle = chosen?.title ?? null;

  const linkMedia = source === "link" ? classifyExternalUrl(linkUrl) : null;

  /*
   * ⚠️ Per-source, not "did you pick something".
   *
   * This used to be `chosen !== null`, which is a binary fallthrough: a source
   * with no picker resolves to null, so every field stayed disabled and the
   * submit button never enabled. A reading is ready when it has a body; a link
   * when its URL parses.
   */
  const ready =
    source === "file"
      ? selected !== null
      : source === "assessment"
        ? selectedAssessment !== null
        : source === "text"
          ? textBody.trim().length > 0
          : linkMedia !== null;

  /** Whether this source picks from a list rather than authoring in place. */
  const usesPicker = source === "file" || source === "assessment";

  function switchSource(next: Source) {
    setSource(next);
    // Each source holds something different, and a stale selection from another
    // one would be placed by a form that no longer shows it.
    setSelected(null);
    setSelectedAssessment(null);
  }

  async function place() {
    if (!ready) return;
    setSaving(true);
    try {
      /*
       * A link becomes a library entry first, then a normal file placement.
       * That one extra call is what buys reuse: the same video pasted into
       * another lesson is the same row, so it carries a placement count and
       * appears in the deletion-impact preview like every other library entry.
       */
      let libraryFileId = selected?.documentId;
      if (source === "link" && linkMedia) {
        const created = await apiPost<{ data: { documentId: string } }>("/api/library-files", {
          url: linkMedia.url,
          title: title.trim() || undefined,
        });
        libraryFileId = created.data.documentId;
      }

      const minutes = Number(timeLimit);
      await apiPost(`/api/courses/${courseId}/items`, {
        lessonId,
        // A link is stored as a library file, so it is placed as one.
        itemType: source === "link" ? "file" : source,
        libraryFileId: source === "file" || source === "link" ? libraryFileId : undefined,
        assessmentId: source === "assessment" ? selectedAssessment?.documentId : undefined,
        textBody: source === "text" ? textBody.trim() : undefined,
        title: title.trim() || null,
        description: description.trim() || null,
        // A free preview is a teaser to look at, never a graded attempt — so it
        // is offered for everything except an assessment.
        freePreview: source === "assessment" ? false : freePreview,
        isHidden,
        scheduledDate: scheduledDate || null,
        ...(source === "assessment"
          ? {
              assessmentMode: mode,
              submissionEndsAt: submissionEndsAt || null,
              placementConfig: {
                // An assignment has no clock by definition; sending one would
                // store a limit nothing enforces.
                timeLimitMinutes:
                  mode === "exam" && Number.isFinite(minutes) && minutes > 0
                    ? Math.floor(minutes)
                    : null,
                requiredToAttempt,
                allowLate,
                shuffleQuestions: shuffle,
              },
              resultVisibility: visibility,
            }
          : {}),
      });
      toast.add("success", `Added to ${lessonName}.`);
      onPlaced();
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not place that.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-164px)] flex-col overflow-hidden rounded-xl border border-border-strong bg-card shadow-sm">
      <div className="border-b border-border-strong/50 px-4 py-3 sm:px-6">
        <Button variant="ghost" size="sm" className="w-fit gap-1.5" onClick={onCancel}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Button>
        <h2 className="mt-2 text-base font-bold text-foreground">Add content</h2>
        <p className="text-xs text-muted-foreground">In lesson: {lessonName}</p>
      </div>

      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-4 py-5 sm:px-6 lg:grid-cols-2 lg:gap-x-8">
        <div className="space-y-3">
          {/* Four across would crowd this column, so a 2x2 grid rather than a row. */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-border p-1">
            {(
              [
                ["file", "Content library", FileStack],
                ["assessment", "Assessments", ListChecks],
                ["text", "Write a reading", Text],
                ["link", "Paste a link", LinkIcon],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => switchSource(value)}
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  source === value
                    ? "bg-primary text-primary-foreground"
                    : "text-text-subtle hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {source === "text" && (
            <TextEditor
              value={textBody}
              onChange={setTextBody}
              previewing={previewing}
              onTogglePreview={() => setPreviewing((open) => !open)}
            />
          )}

          {source === "link" && (
            <LinkEditor value={linkUrl} onChange={setLinkUrl} media={linkMedia} />
          )}

          {usesPicker && (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={source === "file" ? "Search the library" : "Search assessments"}
              className="h-9 pl-8"
            />
          </div>
          )}

          {usesPicker && (
          <div className="max-h-100 overflow-y-auto rounded-lg border border-border">
            {source === "assessment" ? (
              <AssessmentPicker
                assessments={assessments}
                loading={assessmentsLoading}
                search={debouncedSearch}
                selectedId={selectedAssessment?.documentId ?? null}
                onSelect={setSelectedAssessment}
              />
            ) : loading && files.length === 0 ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 5 }, (_, index) => (
                  <div key={index} className="h-11 animate-pulse rounded bg-skeleton" />
                ))}
              </div>
            ) : files.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <FileStack className="mx-auto h-8 w-8 text-text-subtle/50" />
                <p className="mt-2 text-sm text-muted-foreground">
                  {debouncedSearch ? "Nothing matches that search." : "The library is empty."}
                </p>
                <p className="mt-1 text-xs text-text-subtle">
                  Upload files from the dashboard&rsquo;s Content library.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {files.map((file) => (
                  <li key={file.documentId}>
                    <button
                      type="button"
                      onClick={() => setSelected(file)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors",
                        selected?.documentId === file.documentId
                          ? "bg-primary/10"
                          : "hover:bg-accent/40",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {file.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                          {FILE_TYPE_LABEL[file.fileType ?? "others"]} ·{" "}
                          {formatBytes(file.fileSizeBytes)}
                          {file.placementCount > 0 &&
                            ` · in ${file.placementCount} ${
                              file.placementCount === 1 ? "lesson" : "lessons"
                            }`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          )}
        </div>

        <div className="space-y-4">
          <Field
            label="Title in this lesson"
            hint={
              chosenTitle
                ? `Leave blank to use “${chosenTitle}”.`
                : "An override just for this placement."
            }
          >
            <Input
              value={title}
              disabled={!ready}
              placeholder={chosenTitle ?? TITLE_PLACEHOLDER[source]}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>

          <Field label="Description" hint="Shown under the title, in this lesson only.">
            <Textarea
              value={description}
              disabled={!ready}
              rows={3}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>

          <div className="divide-y divide-border/50 rounded-lg border border-border">
            {/* Everything but an assessment. A preview is something to look at;
                a graded attempt by a stranger is not a preview. */}
            {source !== "assessment" && (
              <ToggleRow
                label="Free preview"
                hint="Anyone can open it, enrolled or not."
                checked={freePreview}
                disabled={!ready || isHidden}
                onChange={setFreePreview}
              />
            )}
            <ToggleRow
              label="Hidden"
              hint="Staff only. Learners never see it."
              checked={isHidden}
              disabled={!ready || freePreview}
              onChange={setIsHidden}
            />
          </div>

          <Field
            label="Unlocks on"
            hint="Leave blank to release it immediately."
          >
            <Input
              type="datetime-local"
              value={scheduledDate}
              disabled={!ready}
              onChange={(event) => setScheduledDate(event.target.value)}
            />
          </Field>

          {source === "assessment" && (
            <AssessmentPlacementFields
              disabled={!ready}
              mode={mode}
              onMode={setMode}
              timeLimit={timeLimit}
              onTimeLimit={setTimeLimit}
              submissionEndsAt={submissionEndsAt}
              onSubmissionEndsAt={setSubmissionEndsAt}
              allowLate={allowLate}
              onAllowLate={setAllowLate}
              shuffle={shuffle}
              onShuffle={setShuffle}
              requiredToAttempt={requiredToAttempt}
              onRequiredToAttempt={setRequiredToAttempt}
              visibility={visibility}
              onVisibility={setVisibility}
            />
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-strong bg-secondary/30 px-4 py-3 sm:px-6">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button size="sm" disabled={!ready || saving} onClick={() => void place()}>
          {saving ? "Adding…" : "Add to lesson"}
        </Button>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex items-center justify-between gap-3 px-3 py-2.5",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-xs text-text-subtle">{hint}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 accent-primary"
      />
    </label>
  );
}

function AssessmentPicker({
  assessments,
  loading,
  search,
  selectedId,
  onSelect,
}: {
  assessments: AssessmentRow[];
  loading: boolean;
  search: string;
  selectedId: string | null;
  onSelect: (assessment: AssessmentRow) => void;
}) {
  if (loading && assessments.length === 0) {
    return (
      <div className="space-y-2 p-2">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-11 animate-pulse rounded bg-skeleton" />
        ))}
      </div>
    );
  }

  if (assessments.length === 0) {
    return (
      <div className="px-4 py-10 text-center">
        <ListChecks className="mx-auto h-8 w-8 text-text-subtle/50" />
        <p className="mt-2 text-sm text-muted-foreground">
          {search ? "Nothing matches that search." : "No assessments yet."}
        </p>
        <p className="mt-1 text-xs text-text-subtle">
          Write one in the dashboard&rsquo;s Assessment library.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {assessments.map((assessment) => {
        // An assessment with no usable questions would place as an empty paper,
        // so it is offered but flagged rather than silently allowed.
        const usable = assessment.questionCount - assessment.incompleteCount;
        return (
          <li key={assessment.documentId}>
            <button
              type="button"
              onClick={() => onSelect(assessment)}
              className={cn(
                "flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors",
                selectedId === assessment.documentId ? "bg-primary/10" : "hover:bg-accent/40",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-foreground">
                    {assessment.title}
                  </span>
                  {usable === 0 && (
                    <span className="flex shrink-0 items-center gap-1 rounded bg-status-warning-soft px-1.5 py-0.5 text-[9px] font-bold text-status-warning uppercase">
                      <TriangleAlert className="h-2.5 w-2.5" />
                      No usable questions
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                  {usable} question{usable === 1 ? "" : "s"} · {assessment.totalPoints} point
                  {assessment.totalPoints === 1 ? "" : "s"}
                  {assessment.placementCount > 0 &&
                    ` · in ${assessment.placementCount} ${
                      assessment.placementCount === 1 ? "lesson" : "lessons"
                    }`}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The assessment-only half of a placement.
 *
 * Exam versus assignment is fixed here and has no edit path afterwards —
 * changing it mid-flight would pull the timer out from under anyone already
 * sitting the paper. The two differ in exactly two ways: an assignment has no
 * clock and no start gate, so opening it IS starting it.
 */
function AssessmentPlacementFields({
  disabled,
  mode,
  onMode,
  timeLimit,
  onTimeLimit,
  submissionEndsAt,
  onSubmissionEndsAt,
  allowLate,
  onAllowLate,
  shuffle,
  onShuffle,
  requiredToAttempt,
  onRequiredToAttempt,
  visibility,
  onVisibility,
}: {
  disabled: boolean;
  mode: "exam" | "assignment";
  onMode: (mode: "exam" | "assignment") => void;
  timeLimit: string;
  onTimeLimit: (value: string) => void;
  submissionEndsAt: string;
  onSubmissionEndsAt: (value: string) => void;
  allowLate: boolean;
  onAllowLate: (value: boolean) => void;
  shuffle: boolean;
  onShuffle: (value: boolean) => void;
  requiredToAttempt: boolean;
  onRequiredToAttempt: (value: boolean) => void;
  visibility: ResultVisibility;
  onVisibility: (value: ResultVisibility) => void;
}) {
  function toggleFacet(window: ResultVisibilityWindowKey, facet: ResultVisibilityFacet) {
    onVisibility({
      ...visibility,
      [window]: { ...visibility[window], [facet]: !visibility[window][facet] },
    });
  }

  return (
    <div className={cn("space-y-4", disabled && "pointer-events-none opacity-50")}>
      <div className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">How it behaves</span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["exam", "Exam", "Timed, and deliberately started."],
              ["assignment", "Assignment", "No timer. Opening it starts it."],
            ] as const
          ).map(([value, label, hint]) => (
            <button
              key={value}
              type="button"
              onClick={() => onMode(value)}
              className={cn(
                "cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors",
                mode === value
                  ? "border-primary bg-primary/10"
                  : "border-border hover:bg-accent/40",
              )}
            >
              <span className="block text-sm font-medium text-foreground">{label}</span>
              <span className="mt-0.5 block text-[11px] text-text-subtle">{hint}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-text-subtle">
          This cannot be changed once the assessment is placed.
        </p>
      </div>

      {mode === "exam" && (
        <Field label="Time limit (minutes)" hint="Leave blank for no limit.">
          <Input
            type="number"
            min={1}
            value={timeLimit}
            onChange={(event) => onTimeLimit(event.target.value)}
            placeholder="No limit"
          />
        </Field>
      )}

      <Field label="Closes on" hint="Leave blank to keep it open indefinitely.">
        <Input
          type="datetime-local"
          value={submissionEndsAt}
          onChange={(event) => onSubmissionEndsAt(event.target.value)}
        />
      </Field>

      <div className="divide-y divide-border/50 rounded-lg border border-border">
        <ToggleRow
          label="Allow late submission"
          hint="Accepts work after the close date, flagged as late."
          checked={allowLate}
          onChange={onAllowLate}
        />
        <ToggleRow
          label="Shuffle questions"
          hint="Each student gets their own order."
          checked={shuffle}
          onChange={onShuffle}
        />
        <ToggleRow
          label="Required"
          hint="In a sequential course, blocks everything after it until attempted."
          checked={requiredToAttempt}
          onChange={onRequiredToAttempt}
        />
      </div>

      <div className="space-y-2">
        <span className="block text-sm font-medium text-foreground">What students see</span>
        <div className="rounded-lg border border-border">
          <ToggleRow
            label="Hold until published"
            hint="Nothing is shown until a marker releases it, whatever the grid says."
            checked={visibility.requirePublish}
            onChange={(value) => onVisibility({ ...visibility, requirePublish: value })}
          />

          <div className="overflow-x-auto border-t border-border/50">
            <table className="w-full min-w-100 text-left text-xs">
              <thead>
                <tr className="border-b border-border/50 text-[10px] tracking-wide text-text-subtle uppercase">
                  <th className="px-3 py-2 font-semibold">Shows</th>
                  {RESULT_VISIBILITY_WINDOWS.map((window) => (
                    <th key={window} className="px-3 py-2 text-center font-semibold">
                      {WINDOW_LABEL[window]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {RESULT_VISIBILITY_FACETS.map((facet) => (
                  <tr key={facet} className="border-b border-border/30 last:border-0">
                    <td className="px-3 py-1.5 text-foreground">{FACET_LABEL[facet]}</td>
                    {RESULT_VISIBILITY_WINDOWS.map((window) => (
                      <td key={window} className="px-3 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={visibility[window][facet]}
                          onChange={() => toggleFacet(window, facet)}
                          aria-label={`${FACET_LABEL[facet]} — ${WINDOW_LABEL[window]}`}
                          className="h-3.5 w-3.5 cursor-pointer accent-primary"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p className="text-[11px] text-text-subtle">
          &ldquo;After the deadline&rdquo; applies once the close date has passed, so you can reveal
          the answer key only after everyone has finished.
        </p>
      </div>
    </div>
  );
}

/**
 * Writing a reading.
 *
 * Markdown, with a preview toggle rather than a side-by-side pane — this column
 * is already narrow, and splitting it again leaves two unusable halves. The
 * preview renders through the same `renderMarkdown` the lesson does, so what an
 * author checks here is exactly what a learner gets.
 */
function TextEditor({
  value,
  onChange,
  previewing,
  onTogglePreview,
}: {
  value: string;
  onChange: (value: string) => void;
  previewing: boolean;
  onTogglePreview: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs text-text-subtle">
          Markdown: <code className="font-mono">**bold**</code>,{" "}
          <code className="font-mono"># heading</code>,{" "}
          <code className="font-mono">- list</code>,{" "}
          <code className="font-mono">[link](url)</code>
        </p>
        <Button variant="ghost" size="sm" onClick={onTogglePreview} disabled={!value.trim()}>
          {previewing ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {previewing ? "Write" : "Preview"}
        </Button>
      </div>

      {previewing ? (
        <div className="max-h-100 min-h-60 overflow-y-auto rounded-lg border border-border px-4 py-3">
          {renderMarkdown(value)}
        </div>
      ) : (
        <Textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={16}
          placeholder={"# Week 1\n\nRead **chapter 3** before the session.\n\n- Vectors\n- Matrices"}
          className="min-h-60 font-mono text-sm"
        />
      )}
    </div>
  );
}

/**
 * Pasting a link.
 *
 * The classification is shown back as soon as the URL parses, because "this
 * will embed as a video" and "this will be a link that opens elsewhere" are
 * very different lessons and the difference is invisible in the URL itself.
 */
function LinkEditor({
  value,
  onChange,
  media,
}: {
  value: string;
  onChange: (value: string) => void;
  media: ExternalMedia | null;
}) {
  const typed = value.trim().length > 0;

  return (
    <div className="space-y-2">
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="https://www.youtube.com/watch?v=…"
        inputMode="url"
      />

      {media ? (
        <p className="flex items-start gap-1.5 text-xs text-status-success-foreground">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {media.kind === "youtube" || media.kind === "vimeo"
              ? `Plays in the lesson, embedded from ${media.host}.`
              : media.kind === "media"
                ? "Plays in the lesson, straight from that address."
                : `Shown as a link that opens ${media.host} in a new tab.`}
          </span>
        </p>
      ) : typed ? (
        <p className="flex items-start gap-1.5 text-xs text-status-warning-foreground">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>That needs to be a full address starting with http:// or https://</span>
        </p>
      ) : (
        <p className="text-xs text-text-subtle">
          A YouTube or Vimeo video, a direct media file, or any page. It joins the content
          library, so you can place the same link in other lessons.
        </p>
      )}
    </div>
  );
}
