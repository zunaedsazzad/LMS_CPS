"use client";

import {
  ArrowLeft,
  CircleCheck,
  CircleX,
  Eye,
  EyeOff,
  Paperclip,
  Sparkles,
} from "lucide-react";
import * as React from "react";

import { PanelErrorState } from "@/components/dashboard/panel-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPost, apiPut } from "@/lib/api-client";
import { QUESTION_TYPE_LABEL, scorePercent, type McqOption } from "@/lib/assessments";
import { useAsyncData } from "@/lib/hooks";
import type { GraderAttempt, GraderResponse } from "@/lib/queries/grading";
import { cn, formatBytes, formatDate } from "@/lib/utils";

/** The snapshot question as the grader receives it — answer key included. */
interface GraderQuestion {
  questionId: string;
  type: "mcq" | "written" | "file_upload";
  prompt: string;
  options: McqOption[];
  answerMode: "single" | "multiple";
  required: boolean;
  graded: boolean;
  points: number;
  scoringKey:
    | { type: "mcq"; mcq: { correctOptionIds: string[] } }
    | { type: "written"; written: { modelAnswer: string | null } }
    | { type: "file_upload" }
    | null;
  feedback: string | null;
}

/**
 * Marking one attempt.
 *
 * The running total comes back from the server on every save rather than being
 * accumulated here. A grader changing a mark they already gave would otherwise
 * watch a local tally drift away from the score the student will actually see.
 */
export function GradingAttemptView({
  attemptId,
  onBack,
}: {
  attemptId: string;
  onBack: () => void;
}) {
  const toast = useToast();
  const [reloadKey, setReloadKey] = React.useState(0);
  const [busy, setBusy] = React.useState(false);

  const { data, error, loading } = useAsyncData(
    `grader-attempt:${attemptId}:${reloadKey}`,
    () => apiGet<{ data: GraderAttempt }>(`/api/grading/attempts/${attemptId}`),
    "Could not load this attempt.",
  );

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);
  const attempt = data?.data ?? null;

  async function publish(published: boolean) {
    setBusy(true);
    try {
      await apiPost(`/api/grading/attempts/${attemptId}/publish`, { published });
      reload();
      toast.add("success", published ? "Result published." : "Result withdrawn.");
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not change publication.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  const questions = (attempt?.questions ?? []) as GraderQuestion[];
  const byQuestion = new Map((attempt?.responses ?? []).map((row) => [row.questionId, row]));
  const percent = attempt ? scorePercent(attempt.pointsEarned, attempt.maxPoints) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-20 border-b border-border bg-surface-panel">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2">
          <Button variant="ghost" size="sm" onClick={onBack} className="h-9 shrink-0">
            <ArrowLeft className="h-4 w-4" />
            Roster
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {attempt?.studentName ?? attempt?.studentEmail ?? "Loading…"}
            </p>
            <p className="truncate text-[11px] text-text-subtle">
              {attempt?.title}
              {attempt?.submittedAt ? ` · submitted ${formatDate(attempt.submittedAt)}` : ""}
              {attempt?.isLate ? " · late" : ""}
              {attempt?.status === "expired" ? " · ran out of time" : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <p className="text-sm font-semibold tabular-nums text-foreground">
                {attempt ? `${attempt.pointsEarned} / ${attempt.maxPoints}` : "—"}
              </p>
              <p className="text-[11px] text-text-subtle">
                {percent === null ? "Not scored" : `${percent}%`}
              </p>
            </div>
            {attempt?.resultPublished ? (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void publish(false)}>
                <EyeOff className="h-3.5 w-3.5" />
                Withdraw
              </Button>
            ) : (
              <Button size="sm" disabled={busy} onClick={() => void publish(true)}>
                <Eye className="h-3.5 w-3.5" />
                Publish result
              </Button>
            )}
          </div>
        </div>

        {attempt && attempt.gradeState !== "graded" && (
          <p className="border-t border-border bg-status-warning-soft px-3 py-1.5 text-[11px] text-status-warning-foreground">
            Some answers are still unmarked. The attempt counts as marked once every graded question
            has a mark.
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
        {loading && !attempt ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-32 animate-pulse rounded-lg bg-skeleton" />
            ))}
          </div>
        ) : (
          <ul className="space-y-3">
            {questions.map((question, index) => (
              <QuestionMark
                key={question.questionId}
                index={index}
                question={question}
                response={byQuestion.get(question.questionId) ?? null}
                onGraded={reload}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function QuestionMark({
  index,
  question,
  response,
  onGraded,
}: {
  index: number;
  question: GraderQuestion;
  response: GraderResponse | null;
  onGraded: () => void;
}) {
  const toast = useToast();
  const maxPoints = question.graded ? question.points : 0;

  const [points, setPoints] = React.useState(
    response?.pointsEarned === null || response?.pointsEarned === undefined
      ? ""
      : String(response.pointsEarned),
  );
  const [note, setNote] = React.useState(response?.graderNote ?? "");
  const [busy, setBusy] = React.useState(false);

  const correctIds =
    question.scoringKey?.type === "mcq" ? question.scoringKey.mcq.correctOptionIds : [];
  const selected = new Set(response?.selectedOptionIds ?? []);

  async function save(isCorrect?: boolean | null) {
    if (!response) return;
    setBusy(true);
    try {
      await apiPut(`/api/grading/responses/${response.responseId}`, {
        pointsEarned: points.trim() === "" ? null : Number(points),
        isCorrect: isCorrect === undefined ? undefined : isCorrect,
        graderNote: note,
      });
      onGraded();
      toast.add("success", "Mark saved.");
    } catch (caught) {
      toast.add("error", caught instanceof ApiClientError ? caught.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  /** Ticking right or wrong fills the mark in too — full marks or none. */
  function markAs(isCorrect: boolean) {
    setPoints(isCorrect ? String(maxPoints) : "0");
    void save(isCorrect);
  }

  return (
    <li className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-start gap-2.5 border-b border-border px-3 py-2.5">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium whitespace-pre-wrap text-foreground">{question.prompt}</p>
          <p className="mt-0.5 text-[11px] text-text-subtle">
            {QUESTION_TYPE_LABEL[question.type]} ·{" "}
            {question.graded ? `${maxPoints} point${maxPoints === 1 ? "" : "s"}` : "Not marked"}
            {response?.gradeState === "auto_graded" ? " · marked automatically" : ""}
          </p>
        </div>
      </div>

      <div className="space-y-3 px-3 py-3">
        {!response ? (
          <p className="rounded-md bg-muted/40 px-3 py-2 text-sm text-text-subtle italic">
            No answer given.
          </p>
        ) : question.type === "mcq" ? (
          <ul className="space-y-1.5">
            {question.options.map((option) => {
              const chosen = selected.has(option.id);
              const correct = correctIds.includes(option.id);
              return (
                <li
                  key={option.id}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm",
                    chosen && correct
                      ? "border-status-success bg-status-success-soft text-foreground"
                      : chosen
                        ? "border-status-danger bg-status-danger-soft text-foreground"
                        : correct
                          ? "border-status-success/40 text-foreground"
                          : "border-border text-text-subtle",
                  )}
                >
                  {chosen ? (
                    correct ? (
                      <CircleCheck className="h-3.5 w-3.5 shrink-0 text-status-success" />
                    ) : (
                      <CircleX className="h-3.5 w-3.5 shrink-0 text-status-danger" />
                    )
                  ) : (
                    <span className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1">{option.text}</span>
                  {correct && (
                    <span className="shrink-0 text-[10px] font-bold text-status-success uppercase">
                      Key
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : question.type === "written" ? (
          <>
            <div className="rounded-md border border-border bg-surface-panel px-3 py-2 text-sm whitespace-pre-wrap text-foreground">
              {response.responseText || <span className="text-text-subtle italic">Blank</span>}
            </div>
            {question.scoringKey?.type === "written" && question.scoringKey.written.modelAnswer && (
              <div className="rounded-md border border-status-success/40 bg-status-success-soft/40 px-3 py-2">
                <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-status-success uppercase">
                  <Sparkles className="h-3 w-3" />
                  Model answer
                </p>
                <p className="text-sm whitespace-pre-wrap text-foreground">
                  {question.scoringKey.written.modelAnswer}
                </p>
              </div>
            )}
          </>
        ) : (
          <ul className="space-y-1.5">
            {response.files.length === 0 ? (
              <li className="text-sm text-text-subtle italic">No files attached.</li>
            ) : (
              response.files.map((file) => (
                <li key={file.id}>
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm text-foreground transition-colors hover:bg-accent/40"
                  >
                    <Paperclip className="h-3.5 w-3.5 shrink-0 text-text-subtle" />
                    <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
                    <span className="shrink-0 text-[11px] text-text-subtle">
                      {formatBytes(file.bytes)}
                    </span>
                  </a>
                </li>
              ))
            )}
          </ul>
        )}

        {response && question.graded && (
          <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => markAs(true)}
                className="flex h-9 cursor-pointer items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-status-success transition-colors hover:bg-status-success-soft disabled:opacity-50"
              >
                <CircleCheck className="h-3.5 w-3.5" />
                Correct
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => markAs(false)}
                className="flex h-9 cursor-pointer items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-status-danger transition-colors hover:bg-status-danger-soft disabled:opacity-50"
              >
                <CircleX className="h-3.5 w-3.5" />
                Wrong
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={0}
                max={maxPoints}
                step={0.5}
                value={points}
                onChange={(event) => setPoints(event.target.value)}
                className="h-9 w-20"
                placeholder="—"
              />
              <span className="text-xs text-text-subtle">/ {maxPoints}</span>
            </div>

            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Note for the student (optional)"
              className="h-9 min-w-40 flex-1"
            />

            <Button size="sm" disabled={busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save mark"}
            </Button>
          </div>
        )}

        {response && !question.graded && (
          <p className="border-t border-border pt-3 text-xs text-text-subtle">
            This question does not count towards the score.
          </p>
        )}
      </div>
    </li>
  );
}
