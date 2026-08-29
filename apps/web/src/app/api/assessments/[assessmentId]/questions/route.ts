import type { NextRequest } from "next/server";

import { badRequest, respond } from "@/lib/api";
import { QUESTION_TYPES, type QuestionType } from "@/lib/assessments";
import { requireAssessmentAccess } from "@/lib/queries/assessments";
import { strapiFetch, type StrapiResponse } from "@/lib/strapi";

/**
 * Appends a question.
 *
 * The body is passed through rather than validated here — the CMS normalises
 * every write into canonical shape, and a second, looser copy of those rules on
 * this side would be one that could drift out of step with the one that counts.
 * Only `questionType` is checked, because it is fixed at creation and a bad one
 * would create a row nothing can edit.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ assessmentId: string }> },
) {
  return respond(async () => {
    await requireAssessmentAccess();
    const { assessmentId } = await params;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const questionType = body?.questionType;
    if (!(QUESTION_TYPES as readonly unknown[]).includes(questionType)) {
      throw badRequest("Choose a question type.");
    }

    const created = await strapiFetch<StrapiResponse<{ documentId: string }>>(
      "/assessment-questions",
      {
        method: "POST",
        body: {
          data: {
            assessment: assessmentId,
            questionType: questionType as QuestionType,
            prompt: body?.prompt ?? "",
            options: body?.options ?? [],
            answerMode: body?.answerMode ?? "single",
            settings: body?.settings ?? null,
            scoringKey: body?.scoringKey ?? null,
            feedback: body?.feedback ?? null,
            required: body?.required,
            graded: body?.graded,
            points: body?.points,
          },
        },
      },
    );

    return { data: created.data };
  });
}
