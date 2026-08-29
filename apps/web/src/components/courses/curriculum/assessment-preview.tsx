"use client";

import { ArrowLeft, Circle, Clock, Eye, Paperclip, PencilLine, Square } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-client";
import type { AssessmentPreview as PreviewData, TakerQuestion } from "@/lib/assessments";
import { useAsyncData } from "@/lib/hooks";
import { formatBytes, formatDate, formatDuration } from "@/lib/utils";

/**
 * The paper, read by the staff who wrote it or have to mark it.
 *
 * ⚠️ **Nothing here is an attempt.** No row is written, no timer runs, no answer
 * is saved and no place is taken in anyone's marking queue — which is the whole
 * point. Staff passing the item-access ladder used to reach the taker and could
 * start a real graded attempt, putting the person who set the paper into the
 * cohort they were measuring.
 *
 * The answers are not shown either, and that is not an oversight: `scoringKey`
 * never leaves the CMS on this route. Staff read the key through the assessment
 * builder or the grading screens, both of which say so in their own names.
 * Everything below is the projection a student receives, rendered read-only —
 * which is exactly what makes it a useful check.
 */
export function AssessmentPreview({
  itemId,
  courseId,
  title,
  onBack,
}: {
  itemId: string;
  courseId: string;
  title: string;
  onBack: () => void;
}) {
  const { data, error, loading } = useAsyncData(
    `assessment-preview:${itemId}`,
    () =>
      apiGet<{ data: PreviewData }>(`/api/courses/${courseId}/items/${itemId}/preview`),
    "Could not load this paper.",
  );

  const preview = data?.data ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 border-b border-border bg-surface-panel px-4 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-text-subtle transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Placement settings
        </button>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            {title}
          </h3>
          <Badge variant="info">
            <Eye className="h-3 w-3" />
            Preview
          </Badge>
        </div>

        <p className="mt-1 text-[11px] text-muted-foreground">
          Exactly what a student is served, minus the answer boxes. Nothing you do here is
          recorded, and no attempt is created.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {loading && !preview ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-28 animate-pulse rounded-lg bg-skeleton" />
            ))}
          </div>
        ) : error ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{error}</p>
        ) : !preview || preview.questions.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            This assessment has no complete questions yet, so a student would be served an
            empty paper.
          </p>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary">
                {preview.totalQuestions} question{preview.totalQuestions === 1 ? "" : "s"}
              </Badge>
              <Badge variant="secondary">{preview.maxPoints} points</Badge>
              {preview.timeLimitMinutes && (
                <Badge variant="secondary">
                  <Clock className="h-3 w-3" />
                  {formatDuration(preview.timeLimitMinutes * 60)}
                </Badge>
              )}
              {preview.submissionEndsAt && (
                <Badge variant="info">Closes {formatDate(preview.submissionEndsAt)}</Badge>
              )}
            </div>

            <ul className="space-y-4">
              {/*
               * Authored order, always — the server never shuffles a preview,
               * because a paper that reads differently each time cannot be
               * checked against itself.
               */}
              {preview.questions.map((question, index) => (
                <PreviewQuestion key={question.questionId} index={index} question={question} />
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

function PreviewQuestion({ index, question }: { index: number; question: TakerQuestion }) {
  return (
    <li className="rounded-lg border border-border bg-card">
      <div className="flex items-start gap-2.5 border-b border-border px-4 py-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm whitespace-pre-wrap text-foreground">{question.prompt}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {question.graded
              ? `${question.points} point${question.points === 1 ? "" : "s"}`
              : "Not marked"}
            {question.required ? " · Required" : " · Optional"}
            {question.type === "mcq" && question.answerMode === "multiple"
              ? " · Choose all that apply"
              : ""}
          </p>
        </div>
      </div>

      <div className="px-4 py-3">
        {question.type === "mcq" ? (
          <ul className="space-y-1.5">
            {question.options.map((option) => {
              // Radio for single, checkbox for multiple — the same affordance
              // the taker draws, so a preview shows the shape of the answer as
              // well as its text.
              const Marker = question.answerMode === "multiple" ? Square : Circle;
              return (
                <li
                  key={option.id}
                  className="flex items-start gap-2 rounded-md border border-border px-3 py-2"
                >
                  <Marker className="mt-0.5 h-3.5 w-3.5 shrink-0 text-text-subtle" />
                  <span className="text-sm whitespace-pre-wrap text-foreground">
                    {option.text}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : question.type === "written" ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <PencilLine className="h-3.5 w-3.5" />
            Written answer
            {question.settings.type === "written" && question.settings.written.maxWords
              ? ` · up to ${question.settings.written.maxWords} words`
              : " · no word limit"}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Paperclip className="h-3.5 w-3.5" />
            File upload
            {question.settings.type === "file_upload"
              ? ` · up to ${question.settings.file.maxFiles} file${question.settings.file.maxFiles === 1 ? "" : "s"}, ${formatBytes(question.settings.file.maxTotalBytes)}`
              : ""}
          </p>
        )}
      </div>
    </li>
  );
}

/** The button that opens the preview, for use beside a placement summary. */
export function PreviewPaperButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="secondary" onClick={onClick}>
      <Eye className="h-4 w-4" />
      Preview the paper
    </Button>
  );
}
