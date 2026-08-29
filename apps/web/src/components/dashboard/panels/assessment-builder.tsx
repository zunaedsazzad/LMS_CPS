"use client";

import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  FileUp,
  ListChecks,
  Plus,
  PenLine,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import * as React from "react";

import { PanelErrorState } from "@/components/dashboard/panel-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, Label, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api-client";
import {
  collectQuestionIssues,
  newOptionId,
  QUESTION_TYPE_HINT,
  QUESTION_TYPE_LABEL,
  QUESTION_TYPES,
  type BuilderQuestion,
  type McqOption,
  type QuestionScoringKey,
  type QuestionSettings,
  type QuestionType,
} from "@/lib/assessments";
import { useAsyncData } from "@/lib/hooks";
import type { BuilderView } from "@/lib/queries/assessments";
import { cn } from "@/lib/utils";

const TYPE_ICON: Record<QuestionType, typeof ListChecks> = {
  mcq: ListChecks,
  written: PenLine,
  file_upload: FileUp,
};

/**
 * The question editor.
 *
 * Every question is its own form that saves on demand — there is no single
 * "save the assessment" button. A paper is built over sittings, and a global
 * save would mean either losing half-written work on a refresh or blocking the
 * author until every question is complete.
 *
 * Completeness is judged by `collectQuestionIssues`, the same rule the server
 * enforces on save and applies again when it builds a snapshot. An author never
 * sees a green form the server would reject.
 */
export function AssessmentBuilder({
  assessmentId,
  onBack,
}: {
  assessmentId: string;
  onBack: () => void;
}) {
  const toast = useToast();
  const [reloadKey, setReloadKey] = React.useState(0);
  const [openId, setOpenId] = React.useState<string | null>(null);

  const { data, error, loading } = useAsyncData(
    `builder:${assessmentId}:${reloadKey}`,
    () => apiGet<{ data: BuilderView }>(`/api/assessments/${assessmentId}`),
    "Could not load this assessment.",
  );

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);
  const view = data?.data ?? null;
  const questions = view?.questions ?? [];

  const readyCount = questions.filter((question) => question.issues.length === 0).length;
  const totalPoints = questions
    .filter((question) => question.graded)
    .reduce((sum, question) => sum + question.points, 0);

  async function addQuestion(questionType: QuestionType) {
    try {
      const created = await apiPost<{ data: { documentId: string } }>(
        `/api/assessments/${assessmentId}/questions`,
        { questionType, prompt: "", options: questionType === "mcq" ? blankOptions() : [] },
      );
      reload();
      // Opened immediately — an empty question added below the fold reads as
      // nothing having happened.
      setOpenId(created.data.documentId);
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not add the question.",
      );
    }
  }

  async function move(question: BuilderQuestion, direction: -1 | 1) {
    const index = questions.findIndex((row) => row.documentId === question.documentId);
    const toIndex = index + direction;
    if (toIndex < 0 || toIndex >= questions.length) return;
    try {
      await apiPut(`/api/assessment-questions/${question.documentId}/move`, { toIndex });
      reload();
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not reorder.",
      );
    }
  }

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-20 border-b border-border bg-surface-panel">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <Button variant="ghost" size="sm" onClick={onBack} className="h-9 shrink-0">
            <ArrowLeft className="h-4 w-4" />
            Library
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {view?.title ?? "Loading…"}
            </p>
            <p className="truncate text-[11px] text-text-subtle">
              {questions.length} question{questions.length === 1 ? "" : "s"} · {totalPoints} point
              {totalPoints === 1 ? "" : "s"}
              {questions.length > readyCount
                ? ` · ${questions.length - readyCount} incomplete`
                : ""}
              {view && view.placementCount > 0
                ? ` · placed in ${view.placementCount} lesson${view.placementCount === 1 ? "" : "s"}`
                : ""}
            </p>
          </div>
        </div>

        {/* A live warning, not a save-time error: placing a paper with an
            unfinished question would drop it silently from every attempt. */}
        {questions.length > readyCount && (
          <div className="flex items-start gap-2 border-t border-border bg-status-warning-soft px-3 py-2 text-xs text-status-warning-foreground">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              {questions.length - readyCount} question
              {questions.length - readyCount === 1 ? " is" : "s are"} incomplete. Incomplete
              questions are left out of every attempt, so nobody will be asked them.
            </p>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {loading && questions.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-lg bg-skeleton" />
            ))}
          </div>
        ) : questions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ListChecks className="h-6 w-6" />
            </span>
            <h3 className="text-base font-semibold text-foreground">No questions yet</h3>
            <p className="max-w-sm text-sm text-text-subtle">
              Add the first one below. Multiple choice marks itself; written and file answers go to
              a marker.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {questions.map((question, index) => (
              <QuestionCard
                key={question.documentId}
                question={question}
                index={index}
                total={questions.length}
                open={openId === question.documentId}
                onToggle={() =>
                  setOpenId(openId === question.documentId ? null : question.documentId)
                }
                onSaved={reload}
                onMove={(direction) => void move(question, direction)}
              />
            ))}
          </ul>
        )}

        <div className="mt-4 rounded-lg border border-dashed border-border p-3">
          <p className="mb-2 text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
            Add a question
          </p>
          <div className="flex flex-wrap gap-2">
            {QUESTION_TYPES.map((type) => {
              const Icon = TYPE_ICON[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => void addQuestion(type)}
                  className="flex flex-1 cursor-pointer items-start gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary hover:bg-accent/40"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">
                      {QUESTION_TYPE_LABEL[type]}
                    </span>
                    <span className="block text-[11px] text-text-subtle">
                      {QUESTION_TYPE_HINT[type]}
                    </span>
                  </span>
                  <Plus className="ml-auto mt-1 h-3.5 w-3.5 shrink-0 text-text-subtle" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function blankOptions(): McqOption[] {
  return [
    { id: newOptionId(), text: "" },
    { id: newOptionId(), text: "" },
  ];
}

function QuestionCard({
  question,
  index,
  total,
  open,
  onToggle,
  onSaved,
  onMove,
}: {
  question: BuilderQuestion;
  index: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  onSaved: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const Icon = TYPE_ICON[question.questionType];
  const incomplete = question.issues.length > 0;

  return (
    <li className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
            incomplete
              ? "bg-status-warning-soft text-status-warning"
              : "bg-primary/10 text-primary",
          )}
        >
          {index + 1}
        </span>

        <button type="button" onClick={onToggle} className="min-w-0 flex-1 cursor-pointer text-left">
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon className="h-3.5 w-3.5 shrink-0 text-text-subtle" />
            <span
              className={cn(
                "truncate text-sm",
                question.prompt.trim()
                  ? "font-medium text-foreground"
                  : "text-text-subtle italic",
              )}
            >
              {question.prompt.trim() || "Untitled question"}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
            {QUESTION_TYPE_LABEL[question.questionType]} ·{" "}
            {question.graded ? `${question.points} point${question.points === 1 ? "" : "s"}` : "Not marked"}
            {question.required ? " · Required" : " · Optional"}
            {incomplete ? ` · ${question.issues[0]}` : ""}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="Move up"
            aria-label="Move up"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Move down"
            aria-label="Move down"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggle}
            aria-label={open ? "Collapse" : "Edit"}
            className="flex h-7 shrink-0 cursor-pointer items-center rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-accent"
          >
            {open ? "Close" : "Edit"}
          </button>
        </div>
      </div>

      {open && <QuestionForm question={question} onSaved={onSaved} />}
    </li>
  );
}

/** The editable state of one question, seeded from the row and saved on demand. */
interface Draft {
  prompt: string;
  options: McqOption[];
  answerMode: "single" | "multiple";
  correctOptionIds: string[];
  maxWords: string;
  maxFiles: string;
  maxTotalMb: string;
  allowedExtensions: string;
  modelAnswer: string;
  feedback: string;
  required: boolean;
  graded: boolean;
  points: string;
}

function toDraft(question: BuilderQuestion): Draft {
  const written = question.settings.type === "written" ? question.settings.written : null;
  const file = question.settings.type === "file_upload" ? question.settings.file : null;
  return {
    prompt: question.prompt,
    options: question.options.length > 0 ? question.options : blankOptions(),
    answerMode: question.answerMode,
    correctOptionIds:
      question.scoringKey?.type === "mcq" ? question.scoringKey.mcq.correctOptionIds : [],
    maxWords: written?.maxWords ? String(written.maxWords) : "",
    maxFiles: file ? String(file.maxFiles) : "1",
    maxTotalMb: file ? String(Math.round(file.maxTotalBytes / 1024 / 1024)) : "10",
    allowedExtensions: file ? file.allowedExtensions.join(", ") : "",
    modelAnswer:
      question.scoringKey?.type === "written" ? (question.scoringKey.written.modelAnswer ?? "") : "",
    feedback: question.feedback ?? "",
    required: question.required,
    graded: question.graded,
    points: String(question.points),
  };
}

function QuestionForm({
  question,
  onSaved,
}: {
  question: BuilderQuestion;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [draft, setDraft] = React.useState<Draft>(() => toDraft(question));
  const [busy, setBusy] = React.useState(false);

  function patch(changes: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...changes }));
  }

  const scoringKey = React.useMemo<QuestionScoringKey | null>(() => {
    if (question.questionType === "mcq") {
      return { type: "mcq", mcq: { correctOptionIds: draft.correctOptionIds } };
    }
    if (question.questionType === "written") {
      return { type: "written", written: { modelAnswer: draft.modelAnswer.trim() || null } };
    }
    return { type: "file_upload" };
  }, [question.questionType, draft.correctOptionIds, draft.modelAnswer]);

  // Recomputed as the author types, by the same function the server uses.
  const issues = collectQuestionIssues({
    questionType: question.questionType,
    prompt: draft.prompt,
    options: draft.options,
    answerMode: draft.answerMode,
    scoringKey,
  });

  function settings(): QuestionSettings {
    if (question.questionType === "written") {
      const maxWords = Number(draft.maxWords);
      return {
        type: "written",
        written: { maxWords: Number.isFinite(maxWords) && maxWords > 0 ? Math.floor(maxWords) : null },
      };
    }
    if (question.questionType === "file_upload") {
      const maxFiles = Number(draft.maxFiles);
      const maxMb = Number(draft.maxTotalMb);
      return {
        type: "file_upload",
        file: {
          maxFiles: Number.isFinite(maxFiles) && maxFiles >= 0 ? Math.floor(maxFiles) : 1,
          maxTotalBytes:
            (Number.isFinite(maxMb) && maxMb > 0 ? Math.floor(maxMb) : 10) * 1024 * 1024,
          allowedExtensions: draft.allowedExtensions
            .split(/[,\s]+/)
            .map((entry) => entry.trim().replace(/^\./, "").toLowerCase())
            .filter(Boolean),
        },
      };
    }
    return { type: "mcq" };
  }

  async function save() {
    setBusy(true);
    try {
      await apiPatch(`/api/assessment-questions/${question.documentId}`, {
        prompt: draft.prompt,
        options: question.questionType === "mcq" ? draft.options : [],
        answerMode: draft.answerMode,
        settings: settings(),
        scoringKey,
        feedback: draft.feedback,
        required: draft.required,
        graded: draft.graded,
        points: Number(draft.points) || 0,
      });
      onSaved();
      toast.add("success", "Question saved.");
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not save the question.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await apiDelete(`/api/assessment-questions/${question.documentId}`);
      onSaved();
      toast.add("success", "Question deleted.");
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not delete the question.",
      );
    } finally {
      setBusy(false);
    }
  }

  function toggleCorrect(optionId: string) {
    setDraft((current) => {
      if (current.answerMode === "single") {
        // Single-answer replaces rather than adds — otherwise the author builds
        // the exact contradiction the issue list would then complain about.
        return {
          ...current,
          correctOptionIds: current.correctOptionIds.includes(optionId) ? [] : [optionId],
        };
      }
      const next = current.correctOptionIds.includes(optionId)
        ? current.correctOptionIds.filter((id) => id !== optionId)
        : [...current.correctOptionIds, optionId];
      return { ...current, correctOptionIds: next };
    });
  }

  return (
    <div className="space-y-4 border-t border-border bg-surface-panel px-3 py-3">
      <Field label="Question">
        <Textarea
          rows={2}
          value={draft.prompt}
          onChange={(event) => patch({ prompt: event.target.value })}
          placeholder="What do you want to ask?"
        />
      </Field>

      {question.questionType === "mcq" && (
        <McqEditor draft={draft} patch={patch} onToggleCorrect={toggleCorrect} />
      )}

      {question.questionType === "written" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Word limit" hint="Leave blank for no limit.">
            <Input
              type="number"
              min={1}
              value={draft.maxWords}
              onChange={(event) => patch({ maxWords: event.target.value })}
              placeholder="No limit"
            />
          </Field>
          <Field
            label="Model answer"
            hint="Shown to the marker, and to students only if the answer key is revealed."
          >
            <Textarea
              rows={2}
              value={draft.modelAnswer}
              onChange={(event) => patch({ modelAnswer: event.target.value })}
            />
          </Field>
        </div>
      )}

      {question.questionType === "file_upload" && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Max files" hint="0 means no limit.">
            <Input
              type="number"
              min={0}
              value={draft.maxFiles}
              onChange={(event) => patch({ maxFiles: event.target.value })}
            />
          </Field>
          <Field label="Total size (MB)">
            <Input
              type="number"
              min={1}
              value={draft.maxTotalMb}
              onChange={(event) => patch({ maxTotalMb: event.target.value })}
            />
          </Field>
          <Field label="Allowed types" hint="e.g. pdf, docx. Blank allows any.">
            <Input
              value={draft.allowedExtensions}
              onChange={(event) => patch({ allowedExtensions: event.target.value })}
              placeholder="Any"
            />
          </Field>
        </div>
      )}

      <Field
        label="Explanation"
        hint="Revealed with results when the placement allows feedback. Never shown during the attempt."
      >
        <Textarea
          rows={2}
          value={draft.feedback}
          onChange={(event) => patch({ feedback: event.target.value })}
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Points">
          <Input
            type="number"
            min={0}
            step={0.5}
            disabled={!draft.graded}
            value={draft.points}
            onChange={(event) => patch({ points: event.target.value })}
          />
        </Field>
        <div className="flex items-end pb-1">
          <Toggle
            checked={draft.graded}
            onChange={(graded) => patch({ graded })}
            label="Counts towards the score"
          />
        </div>
        <div className="flex items-end pb-1">
          <Toggle
            checked={draft.required}
            onChange={(required) => patch({ required })}
            label="Must be answered"
          />
        </div>
      </div>

      {issues.length > 0 && (
        <ul className="space-y-1 rounded-md bg-status-warning-soft px-3 py-2 text-xs text-status-warning-foreground">
          {issues.map((issue) => (
            <li key={issue} className="flex items-center gap-1.5">
              <TriangleAlert className="h-3 w-3 shrink-0" />
              {issue}
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove()}>
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </Button>
        <div className="flex items-center gap-2">
          {issues.length === 0 && (
            <span className="flex items-center gap-1 text-xs text-status-success">
              <CircleCheck className="h-3.5 w-3.5" />
              Ready
            </span>
          )}
          {/* Saving an incomplete question is allowed on purpose: a draft is a
              legitimate state, and the warning above already says it will be
              left out of attempts until it is finished. */}
          <Button size="sm" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save question"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function McqEditor({
  draft,
  patch,
  onToggleCorrect,
}: {
  draft: Draft;
  patch: (changes: Partial<Draft>) => void;
  onToggleCorrect: (optionId: string) => void;
}) {
  function setOption(id: string, text: string) {
    patch({ options: draft.options.map((option) => (option.id === id ? { ...option, text } : option)) });
  }

  function addOption() {
    patch({ options: [...draft.options, { id: newOptionId(), text: "" }] });
  }

  function removeOption(id: string) {
    patch({
      options: draft.options.filter((option) => option.id !== id),
      // The key is pruned with the option. A key naming a deleted choice would
      // make every answer wrong, silently.
      correctOptionIds: draft.correctOptionIds.filter((correctId) => correctId !== id),
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label>Answer choices</Label>
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
          {(["single", "multiple"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() =>
                patch({
                  answerMode: mode,
                  // Narrowing to single cannot keep two right answers.
                  correctOptionIds:
                    mode === "single" ? draft.correctOptionIds.slice(0, 1) : draft.correctOptionIds,
                })
              }
              className={cn(
                "cursor-pointer rounded px-2 py-1 text-xs font-medium transition-colors",
                draft.answerMode === mode
                  ? "bg-primary text-primary-foreground"
                  : "text-text-subtle hover:text-foreground",
              )}
            >
              {mode === "single" ? "One answer" : "Several answers"}
            </button>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-text-subtle">
        Tick the correct answer to mark this question automatically. Leave every box unticked and it
        goes to a marker instead.
      </p>

      <ul className="space-y-1.5">
        {draft.options.map((option, index) => {
          const correct = draft.correctOptionIds.includes(option.id);
          return (
            <li key={option.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleCorrect(option.id)}
                aria-label={correct ? "Correct answer" : "Mark as correct"}
                className={cn(
                  "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border transition-colors",
                  draft.answerMode === "single" ? "rounded-full" : "rounded-md",
                  correct
                    ? "border-status-success bg-status-success text-white"
                    : "border-border text-transparent hover:border-status-success",
                )}
              >
                <CircleCheck className="h-3.5 w-3.5" />
              </button>
              <Input
                value={option.text}
                onChange={(event) => setOption(option.id, event.target.value)}
                placeholder={`Choice ${index + 1}`}
                className="h-9"
              />
              <button
                type="button"
                onClick={() => removeOption(option.id)}
                disabled={draft.options.length <= 2}
                aria-label="Remove choice"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-status-danger-soft hover:text-status-danger disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-subtle"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>

      <Button variant="outline" size="sm" onClick={addOption}>
        <Plus className="h-3.5 w-3.5" />
        Add choice
      </Button>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 cursor-pointer accent-primary"
      />
      {label}
    </label>
  );
}
