"use client";

import {
  CircleCheck,
  CircleX,
  Clock,
  Hourglass,
  NotebookPen,
  Paperclip,
  Send,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPost, apiPut } from "@/lib/api-client";
import {
  countWords,
  type AnswerFile,
  type TakerAttempt,
  type TakerQuestion,
  type TakerResponse,
} from "@/lib/assessments";
import { useAsyncData } from "@/lib/hooks";
import type { DisplayLessonItem } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDuration } from "@/lib/utils";

/**
 * Sitting an assessment.
 *
 * Answers save as they change — there is no "save" button, and there must not
 * be one. A timed paper that loses an answer because the tab closed before a
 * save was pressed is a paper that punishes the network rather than the work.
 *
 * The countdown is derived from the server's `expiresAt` rather than counted
 * down locally from a duration, so a reload cannot buy extra time and a slow
 * page load cannot cost any.
 */
export function AssessmentTaker({
  item,
  courseId,
  onFinished,
}: {
  item: DisplayLessonItem;
  courseId: string;
  onFinished: () => void;
}) {
  const toast = useToast();
  /*
   * Only what this component itself produced — the attempt it started, or the
   * status it moved to on submit. The fetched attempt is read directly rather
   * than mirrored into state: copying server data into a `useState` via an
   * effect is a second source of truth that goes stale the moment the first one
   * changes.
   */
  const [local, setLocal] = React.useState<TakerAttempt | null>(null);
  const [starting, setStarting] = React.useState(false);

  const { data, error, loading } = useAsyncData(
    `attempt:${item.documentId}`,
    () =>
      apiGet<{ data: TakerAttempt | null }>(
        `/api/courses/${courseId}/items/${item.documentId}/attempt`,
      ),
    "Could not load this assessment.",
  );

  const attempt = local ?? data?.data ?? null;
  const isAssignment = item.assessmentMode === "assignment";

  /*
   * An assignment starts itself the moment it is opened — opening it IS
   * starting it, since there is no clock to begin. An exam waits for a
   * deliberate press, because starting one begins a timer that cannot be
   * paused.
   */
  const shouldAutoStart =
    isAssignment && !loading && !error && data !== null && data.data === null;

  React.useEffect(() => {
    if (!shouldAutoStart || starting) return;
    void start();
    // `start` is stable enough for this one-shot; re-running on every render
    // would fire a second attempt request mid-flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldAutoStart]);

  async function start() {
    setStarting(true);
    try {
      const started = await apiPost<{ data: TakerAttempt }>(
        `/api/courses/${courseId}/items/${item.documentId}/attempt`,
        {},
      );
      setLocal(started.data);
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not start this assessment.",
      );
    } finally {
      setStarting(false);
    }
  }

  if (loading && !attempt) {
    return (
      <div className="space-y-3 p-6">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-lg bg-skeleton" />
        ))}
      </div>
    );
  }

  if (error && !attempt) {
    return (
      <div className="flex h-full min-h-100 items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  if (attempt && attempt.status !== "in_progress") {
    return <AttemptResult attemptId={attempt.attemptId} />;
  }

  if (!attempt) {
    return (
      <StartScreen
        item={item}
        busy={starting || shouldAutoStart}
        onStart={() => void start()}
      />
    );
  }

  return (
    <AttemptRunner
      attempt={attempt}
      onSubmitted={() => {
        onFinished();
        setLocal({ ...attempt, status: "submitted" });
      }}
    />
  );
}

function StartScreen({
  item,
  busy,
  onStart,
}: {
  item: DisplayLessonItem;
  busy: boolean;
  onStart: () => void;
}) {
  const config = item.placementConfig;
  // A minute's resolution is plenty for a deadline, and it keeps this screen
  // from re-rendering once a second for a date that moves once.
  const now = useNow(60_000);
  const closed =
    now > 0 &&
    !!item.submissionEndsAt &&
    now > new Date(item.submissionEndsAt).getTime();

  return (
    <div className="flex h-full min-h-100 flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <NotebookPen className="h-7 w-7" />
      </span>
      <h3 className="text-lg font-semibold text-foreground">{item.displayTitle}</h3>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {config.timeLimitMinutes && (
          <Badge variant="secondary">
            <Clock className="h-3 w-3" />
            {formatDuration(config.timeLimitMinutes * 60)}
          </Badge>
        )}
        {item.submissionEndsAt && (
          <Badge variant={closed ? "warning" : "info"}>
            Closes {formatDate(item.submissionEndsAt)}
          </Badge>
        )}
        {config.allowLate && <Badge variant="secondary">Late submission allowed</Badge>}
      </div>

      <p className="max-w-sm text-sm text-muted-foreground">
        {/* Said before it starts, not after: one attempt is the rule people
            most need to know while they can still act on it. */}
        You get one attempt.{" "}
        {config.timeLimitMinutes
          ? "The timer starts as soon as you begin and cannot be paused."
          : "There is no time limit."}
      </p>

      {closed && !config.allowLate ? (
        <p className="text-sm text-status-warning-foreground">
          The submission window has closed.
        </p>
      ) : (
        <Button className="mt-1" disabled={busy} onClick={onStart}>
          {busy ? "Starting…" : "Start"}
        </Button>
      )}
    </div>
  );
}

function AttemptRunner({
  attempt,
  onSubmitted,
}: {
  attempt: TakerAttempt;
  onSubmitted: () => void;
}) {
  const toast = useToast();
  const [responses, setResponses] = React.useState<Map<string, TakerResponse>>(
    () => new Map(attempt.responses.map((response) => [response.questionId, response])),
  );
  const [answered, setAnswered] = React.useState(attempt.answeredQuestions);
  const [submitting, setSubmitting] = React.useState(false);

  const remaining = useCountdown(attempt.expiresAt);

  const questions = [...attempt.questions].sort((a, b) => a.sortOrder.localeCompare(b.sortOrder));

  const missingRequired = questions.filter((question) => {
    if (!question.required) return false;
    const response = responses.get(question.questionId);
    if (!response) return true;
    if (question.type === "mcq") return response.selectedOptionIds.length === 0;
    if (question.type === "written") return !(response.responseText ?? "").trim();
    return response.files.length === 0;
  });

  const save = React.useCallback(
    async (questionId: string, patch: Partial<TakerResponse>) => {
      const current = responses.get(questionId) ?? {
        questionId,
        responseText: null,
        selectedOptionIds: [],
        files: [],
      };
      const next = { ...current, ...patch };
      setResponses((map) => new Map(map).set(questionId, next));

      try {
        const result = await apiPut<{ answeredQuestions: number }>(
          `/api/attempts/${attempt.attemptId}/responses`,
          {
            questionId,
            selectedOptionIds: next.selectedOptionIds,
            responseText: next.responseText ?? "",
            fileIds: next.files.map((file) => file.id),
          },
        );
        setAnswered(result.answeredQuestions);
      } catch (caught) {
        toast.add(
          "error",
          caught instanceof ApiClientError ? caught.message : "That answer did not save.",
        );
      }
    },
    [attempt.attemptId, responses, toast],
  );

  async function submit() {
    setSubmitting(true);
    try {
      await apiPost(`/api/attempts/${attempt.attemptId}/submit`, {});
      onSubmitted();
      toast.add("success", "Submitted.");
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not submit.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const expiringSoon = remaining !== null && remaining <= 300;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 border-b border-border-strong/50 bg-card px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{attempt.title}</p>
            <p className="text-[11px] text-muted-foreground">
              {answered} of {attempt.totalQuestions} answered
            </p>
          </div>

          {remaining !== null && (
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold tabular-nums",
                expiringSoon
                  ? "bg-status-danger-soft text-status-danger"
                  : "bg-muted text-foreground",
              )}
            >
              <Hourglass className="h-3.5 w-3.5" />
              {formatClock(remaining)}
            </span>
          )}
        </div>

        <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{
              width: `${attempt.totalQuestions ? (answered / attempt.totalQuestions) * 100 : 0}%`,
            }}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <ul className="space-y-4">
          {questions.map((question, index) => (
            <QuestionAnswer
              key={question.questionId}
              index={index}
              question={question}
              attemptId={attempt.attemptId}
              response={responses.get(question.questionId) ?? null}
              onChange={(patch) => void save(question.questionId, patch)}
            />
          ))}
        </ul>

        <div className="mt-6 flex flex-col items-center gap-2 border-t border-border pt-5">
          {missingRequired.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-status-warning-foreground">
              <TriangleAlert className="h-3.5 w-3.5" />
              {missingRequired.length} required question
              {missingRequired.length === 1 ? "" : "s"} still to answer
            </p>
          )}
          <Button
            size="lg"
            disabled={submitting || missingRequired.length > 0}
            onClick={() => void submit()}
          >
            <Send className="h-4 w-4" />
            {submitting ? "Submitting…" : "Submit"}
          </Button>
          <p className="text-[11px] text-muted-foreground">
            You cannot change your answers after submitting.
          </p>
        </div>
      </div>
    </div>
  );
}

function QuestionAnswer({
  index,
  question,
  attemptId,
  response,
  onChange,
}: {
  index: number;
  question: TakerQuestion;
  attemptId: string;
  response: TakerResponse | null;
  onChange: (patch: Partial<TakerResponse>) => void;
}) {
  const selected = new Set(response?.selectedOptionIds ?? []);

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
        {question.type === "mcq" && (
          <ul className="space-y-1.5">
            {question.options.map((option) => {
              const chosen = selected.has(option.id);
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    onClick={() => {
                      const next =
                        question.answerMode === "single"
                          ? chosen
                            ? []
                            : [option.id]
                          : chosen
                            ? [...selected].filter((id) => id !== option.id)
                            : [...selected, option.id];
                      onChange({ selectedOptionIds: next });
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm transition-colors",
                      chosen
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border text-foreground hover:bg-accent/40",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center border",
                        question.answerMode === "single" ? "rounded-full" : "rounded",
                        chosen ? "border-primary bg-primary" : "border-border",
                      )}
                    >
                      {chosen && <CircleCheck className="h-3 w-3 text-primary-foreground" />}
                    </span>
                    {option.text}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {question.type === "written" && (
          <WrittenAnswer question={question} response={response} onChange={onChange} />
        )}

        {question.type === "file_upload" && (
          <FileAnswer
            question={question}
            attemptId={attemptId}
            files={response?.files ?? []}
            onChange={(files) => onChange({ files })}
          />
        )}
      </div>
    </li>
  );
}

function WrittenAnswer({
  question,
  response,
  onChange,
}: {
  question: TakerQuestion;
  response: TakerResponse | null;
  onChange: (patch: Partial<TakerResponse>) => void;
}) {
  const [text, setText] = React.useState(response?.responseText ?? "");
  const maxWords = question.settings.type === "written" ? question.settings.written.maxWords : null;
  const words = countWords(text);
  const over = maxWords !== null && words > maxWords;

  /*
   * Saved on blur, not on every keystroke. A written answer is typed
   * continuously, and a request per character would be thousands of writes for
   * one paragraph; leaving the field is the natural commit point.
   */
  return (
    <div className="space-y-1.5">
      <Textarea
        rows={5}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => onChange({ responseText: text })}
        placeholder="Type your answer"
        aria-invalid={over}
      />
      <div className="flex items-center justify-between text-[11px]">
        <span className={cn(over ? "text-status-danger" : "text-muted-foreground")}>
          {words} word{words === 1 ? "" : "s"}
          {maxWords !== null ? ` of ${maxWords} allowed` : ""}
        </span>
        <span className="text-muted-foreground">Saves when you click away</span>
      </div>
    </div>
  );
}

function FileAnswer({
  question,
  attemptId,
  files,
  onChange,
}: {
  question: TakerQuestion;
  attemptId: string;
  files: AnswerFile[];
  onChange: (files: AnswerFile[]) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const limits =
    question.settings.type === "file_upload"
      ? question.settings.file
      : { maxFiles: 0, maxTotalBytes: 0, allowedExtensions: [] };

  const full = limits.maxFiles > 0 && files.length >= limits.maxFiles;

  async function upload(file: File) {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await apiPost<{ data: AnswerFile }>(
        `/api/attempts/${attemptId}/files`,
        form,
      );
      onChange([...files, uploaded.data]);
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "That file did not upload.",
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-foreground">{file.fileName}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {formatBytes(file.bytes)}
              </span>
              <button
                type="button"
                aria-label={`Remove ${file.fileName}`}
                onClick={() => onChange(files.filter((entry) => entry.id !== file.id))}
                className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-status-danger-soft hover:text-status-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={inputRef}
        type="file"
        hidden
        accept={
          limits.allowedExtensions.length > 0
            ? limits.allowedExtensions.map((extension) => `.${extension}`).join(",")
            : undefined
        }
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />

      <Button
        variant="outline"
        size="sm"
        disabled={busy || full}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-3.5 w-3.5" />
        {busy ? "Uploading…" : "Attach a file"}
      </Button>

      <p className="text-[11px] text-muted-foreground">
        {limits.maxFiles > 0 ? `Up to ${limits.maxFiles} file${limits.maxFiles === 1 ? "" : "s"}` : "Any number of files"}
        {" · "}
        {formatBytes(limits.maxTotalBytes)} total
        {limits.allowedExtensions.length > 0
          ? ` · ${limits.allowedExtensions.join(", ")}`
          : ""}
      </p>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Result
// ──────────────────────────────────────────────────────────────────────────

interface ResultResponse {
  questionId: string;
  gradeState: string;
  maxPoints: number;
  selectedOptionIds: string[] | null;
  responseText: string | null;
  files: AnswerFile[] | null;
  isCorrect: boolean | null;
  pointsEarned: number | null;
  graderNote: string | null;
  correct?: { type: "mcq"; optionIds: string[] } | { type: "written"; modelAnswer: string | null };
  feedback?: string | null;
}

interface AttemptResultData {
  released: boolean;
  status: string;
  gradeState: string;
  isLate: boolean;
  submittedAt: string | null;
  visibility: {
    responses: boolean;
    correctness: boolean;
    score: boolean;
    correctAnswers: boolean;
    feedback: boolean;
  };
  pointsEarned: number;
  maxPoints: number;
  title: string;
  questions?: TakerQuestion[];
  responses?: ResultResponse[];
}

/**
 * A finished attempt, as much of it as the placement allows.
 *
 * Every field is decided server-side. Nothing is hidden with CSS here — what
 * the student may not see never arrives, so there is nothing in the page to
 * find.
 */
function AttemptResult({ attemptId }: { attemptId: string }) {
  const { data, error, loading } = useAsyncData(
    `attempt-result:${attemptId}`,
    () => apiGet<{ data: AttemptResultData }>(`/api/attempts/${attemptId}/result`),
    "Could not load your result.",
  );

  if (loading) {
    return (
      <div className="space-y-3 p-6">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-lg bg-skeleton" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-full min-h-100 items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">{error ?? "No result."}</p>
      </div>
    );
  }

  const result = data.data;

  if (!result.released) {
    return (
      <div className="flex h-full min-h-100 flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <CircleCheck className="h-7 w-7" />
        </span>
        <h3 className="text-lg font-semibold text-foreground">Submitted</h3>
        <p className="max-w-sm text-sm text-muted-foreground">
          {result.submittedAt ? `Handed in ${formatDate(result.submittedAt)}. ` : ""}
          Your result will appear here once it is released.
        </p>
        {result.isLate && <Badge variant="warning">Submitted late</Badge>}
      </div>
    );
  }

  const percent =
    result.maxPoints > 0 ? Math.round((result.pointsEarned / result.maxPoints) * 100) : null;
  const byQuestion = new Map((result.responses ?? []).map((row) => [row.questionId, row]));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border-strong/50 px-4 py-4 sm:px-6">
        <h3 className="text-lg font-semibold text-foreground">{result.title}</h3>
        {result.visibility.score ? (
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-foreground">
              {result.pointsEarned}
              <span className="text-base font-normal text-muted-foreground">
                {" / "}
                {result.maxPoints}
              </span>
            </span>
            {percent !== null && (
              <span className="text-sm font-medium text-muted-foreground">{percent}%</span>
            )}
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">
            Your score is not being shown for this assessment.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {result.gradeState !== "graded" && <Badge variant="warning">Marking in progress</Badge>}
          {result.isLate && <Badge variant="warning">Submitted late</Badge>}
          {result.status === "expired" && <Badge variant="secondary">Ran out of time</Badge>}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {!result.questions ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            The breakdown is not being shown for this assessment.
          </p>
        ) : (
          <ul className="space-y-3">
            {result.questions.map((question, index) => (
              <ResultQuestion
                key={question.questionId}
                index={index}
                question={question}
                response={byQuestion.get(question.questionId) ?? null}
                visibility={result.visibility}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ResultQuestion({
  index,
  question,
  response,
  visibility,
}: {
  index: number;
  question: TakerQuestion;
  response: ResultResponse | null;
  visibility: AttemptResultData["visibility"];
}) {
  const selected = new Set(response?.selectedOptionIds ?? []);
  const correctIds =
    response?.correct?.type === "mcq" ? new Set(response.correct.optionIds) : null;

  return (
    <li className="rounded-lg border border-border bg-card">
      <div className="flex items-start gap-2.5 border-b border-border px-4 py-3">
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
            response?.isCorrect === true
              ? "bg-status-success-soft text-status-success"
              : response?.isCorrect === false
                ? "bg-status-danger-soft text-status-danger"
                : "bg-primary/10 text-primary",
          )}
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm whitespace-pre-wrap text-foreground">{question.prompt}</p>
          {visibility.correctness && response && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {response.pointsEarned === null
                ? "Not marked yet"
                : `${response.pointsEarned} of ${response.maxPoints}`}
            </p>
          )}
        </div>
        {visibility.correctness && response?.isCorrect !== null && response?.isCorrect !== undefined && (
          <span className="shrink-0">
            {response.isCorrect ? (
              <CircleCheck className="h-5 w-5 text-status-success" />
            ) : (
              <CircleX className="h-5 w-5 text-status-danger" />
            )}
          </span>
        )}
      </div>

      <div className="space-y-2.5 px-4 py-3">
        {question.type === "mcq" && (
          <ul className="space-y-1.5">
            {question.options.map((option) => {
              const chosen = selected.has(option.id);
              const isKey = correctIds?.has(option.id) ?? false;
              return (
                <li
                  key={option.id}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm",
                    isKey
                      ? "border-status-success bg-status-success-soft text-foreground"
                      : chosen
                        ? "border-status-danger bg-status-danger-soft text-foreground"
                        : "border-border text-muted-foreground",
                  )}
                >
                  <span className="min-w-0 flex-1">{option.text}</span>
                  {chosen && (
                    <span className="shrink-0 text-[10px] font-bold uppercase">Your answer</span>
                  )}
                  {isKey && (
                    <span className="shrink-0 text-[10px] font-bold text-status-success uppercase">
                      Correct
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {question.type === "written" && visibility.responses && (
          <div className="rounded-md border border-border bg-surface-panel px-3 py-2 text-sm whitespace-pre-wrap text-foreground">
            {response?.responseText || (
              <span className="text-muted-foreground italic">You left this blank</span>
            )}
          </div>
        )}

        {question.type === "file_upload" && visibility.responses && (
          <ul className="space-y-1.5">
            {(response?.files ?? []).map((file) => (
              <li key={file.id}>
                <a
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm text-foreground transition-colors hover:bg-accent/40"
                >
                  <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
                </a>
              </li>
            ))}
          </ul>
        )}

        {response?.correct?.type === "written" && response.correct.modelAnswer && (
          <div className="rounded-md border border-status-success/40 bg-status-success-soft/40 px-3 py-2">
            <p className="mb-1 text-[10px] font-bold text-status-success uppercase">Model answer</p>
            <p className="text-sm whitespace-pre-wrap text-foreground">
              {response.correct.modelAnswer}
            </p>
          </div>
        )}

        {response?.graderNote && (
          <div className="rounded-md border border-border bg-accent/40 px-3 py-2">
            <p className="mb-1 text-[10px] font-bold text-muted-foreground uppercase">
              Marker&rsquo;s note
            </p>
            <p className="text-sm whitespace-pre-wrap text-foreground">{response.graderNote}</p>
          </div>
        )}

        {response?.feedback && (
          <div className="rounded-md border border-border bg-surface-panel px-3 py-2">
            <p className="mb-1 text-[10px] font-bold text-muted-foreground uppercase">Explanation</p>
            <p className="text-sm whitespace-pre-wrap text-foreground">{response.feedback}</p>
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * The wall clock, as an external store.
 *
 * `Date.now()` cannot be read during render — it is impure, and a component
 * that reads it produces a different tree every time React happens to re-render
 * it. Subscribing instead makes the clock what it actually is: an outside
 * system that changes on its own and tells React when it has.
 *
 * The snapshot is quantised to the tick so it stays equal between ticks;
 * returning a raw timestamp would report a change on every single read. The
 * server snapshot is 0, which callers read as "no clock yet".
 */
function useNow(intervalMs = 1000): number {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const timer = setInterval(onChange, intervalMs);
      return () => clearInterval(timer);
    },
    [intervalMs],
  );

  return React.useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => 0,
  );
}

/** Seconds left until `expiresAt`, or null when the attempt is untimed. */
function useCountdown(expiresAt: string | null): number | null {
  const now = useNow(1000);
  if (!expiresAt || now === 0) return null;
  return Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
}

function formatClock(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}
