/**
 * Enrolments, progress and attempts — the rows that make a dashboard non-empty.
 *
 * All of it is generated rather than authored: forty-three learners against ten
 * courses is a few thousand rows, and a hand-written fixture that size would be
 * unmaintainable and wrong.
 *
 * **Planned first, written second.** Every random decision is made in a
 * synchronous pass before a single row is issued, so the writes can then fan
 * out concurrently without the result depending on the order they finish in.
 * Determinism is the point (see `rng.ts`): the same seed must produce the same
 * platform, and concurrent code that consumes a shared RNG cannot promise that.
 *
 * Three database constraints shape everything here, and none can be worked
 * around — they are unique indexes created in `bootstrap()`:
 *
 *   · one live enrolment per (user, course)
 *   · one attempt per (user, placement)
 *   · one progress row per (user, item)
 *
 * The planner therefore draws from pools without replacement rather than
 * sampling, so a duplicate is impossible rather than merely unlikely.
 */
import type { Core } from '@strapi/strapi';

import { autoGradeResponse, type ResponseInput } from '../../src/lib/assessment-content';
import type { AttemptSnapshot, SnapshotQuestion } from '../../src/lib/assessment-types';
import { buildSnapshot, maxPointsOf, recomputeAttempt } from '../../src/lib/attempts';
import { inBatches, resilient } from './db';
import { dayOffset, Rng } from './rng';
import { requireUser, type Roster, type SeedUser } from './users';
import type { WrittenCourse, WrittenItem } from './write-content';

/** Statuses that occupy a seat — the same set `syncEnrolledCount` counts. */
const LIVE_STATUSES = ['pending', 'active', 'paused'] as const;

/** Of the learners who reach an assessment, roughly this share actually sit it. */
const ATTEMPT_RATE = 0.7;

export interface ActivityCounts {
  progress: number;
  attempts: number;
  responses: number;
}

/**
 * Written answers, so a grader has something to read.
 *
 * Deliberately of mixed quality: a marking queue where every answer is correct
 * teaches nobody what the screen is for.
 */
const WRITTEN_ANSWERS = [
  'The state has to carry everything the rest of the decision depends on. I started with dp[i] = best up to day i, which was not enough because it does not say whether we are currently holding, so I added that as a third index.',
  'Because both operands are integers the division truncates. I checked this with a small example before answering.',
  'I think the invariant is that the answer, if it exists, is always inside [lo, hi). Each step halves that range so it has to terminate.',
  'Prefix sums: O(n) to build and O(1) per query. A loop per query would be O(nq) which is about 4e10 operations on these limits.',
  'Ownership passes to the caller — they have to free it. C has no way to express that in the type, so it can only be a comment, which is why it has to be written at every boundary.',
  'Not entirely sure about this one. I would use an index on the column in the WHERE clause, but I think if it matches most of the table the planner will ignore it and do a sequential scan anyway.',
  'localStorage is readable by any script on the page so one XSS gives up the token. HttpOnly cookies are not visible to JavaScript, which limits the damage to what the page itself can do.',
  'Two-colour it with BFS. If you ever find an edge between two vertices of the same colour there is an odd cycle and it is not bipartite. O(V + E).',
  'I ran out of time on this one, sorry. My approach was going to be a segment tree with lazy propagation but I could not get the push-down right.',
  'Round robin with a small quantum spends most of its time context switching. The overhead is not the register save, it is the cache and TLB going cold afterwards.',
] as const;

const GRADER_NOTES = [
  'Correct, and the reasoning about the constraint is exactly right.',
  'Right answer, but say *why* the range shrinks — the termination argument is the part being marked.',
  'Good. Half marks off for not mentioning the memory cost of the second array.',
  'This is the intended solution. Well explained.',
  'Partially right. The complexity is correct; the invariant as stated does not quite hold at the boundary.',
  'You have the idea. Next time state the base case explicitly, even when it looks obvious.',
  'Not quite — reread the section on sargable predicates and try this one again.',
  'Clear and correct. Nothing to add.',
] as const;

// ───────────────────────────────────────────────────────────── enrolments

export interface Enrolment {
  course: WrittenCourse;
  user: SeedUser;
  status: (typeof LIVE_STATUSES)[number] | 'removed';
  source: 'self_serve' | 'manual' | 'invitation';
  enrolledAt: string;
}

/**
 * Who is on which roster.
 *
 * The three named students are pushed to the front of every draw so their
 * dashboards are always populated — they are the demo logins, and a demo login
 * with an empty course list is worse than no demo at all.
 *
 * Staff are excluded from their own courses: an instructor is not a learner,
 * and the enrolment controller refuses the pair for a reason — a stale row
 * would route them down the student path on a course they run.
 */
function planEnrolments(courses: WrittenCourse[], roster: Roster, rng: Rng): Enrolment[] {
  const named = ['student_1@gmail.com', 'student_2@gmail.com', 'student_3@gmail.com'].map(
    (email) => requireUser(roster, email)
  );
  const namedIds = new Set(named.map((user) => user.id));
  const others = roster.students.filter((student) => !namedIds.has(student.id));

  const plan: Enrolment[] = [];

  for (const course of courses) {
    if (course.fillRatio <= 0) continue;

    const target = Math.min(
      Math.round(course.fillRatio * course.maximumStudents),
      roster.students.length
    );
    if (target <= 0) continue;

    const staff = new Set(course.staffUserIds);
    // Drawn without replacement, which is what makes a second live enrolment
    // for the same person on the same course impossible rather than unlikely.
    const pool = [...named, ...rng.shuffle(others)].filter((user) => !staff.has(user.id));

    for (const [index, user] of pool.slice(0, target).entries()) {
      // A few paused and removed rows, so those states are not theoretical.
      // The named students are always active — they are the demo logins.
      const roll = rng.next();
      const status =
        index < named.length ? 'active' : roll < 0.06 ? 'paused' : roll < 0.09 ? 'removed' : 'active';

      plan.push({
        course,
        user,
        status,
        source: rng.chance(0.7) ? 'self_serve' : rng.chance(0.6) ? 'manual' : 'invitation',
        // Spread back from the course start, so a roster sorted by join date
        // has a shape rather than one timestamp repeated.
        enrolledAt: dayOffset(course.startsInDays - rng.int(0, 25), rng),
      });
    }
  }

  return plan;
}

export async function writeEnrolments(
  strapi: Core.Strapi,
  courses: WrittenCourse[],
  roster: Roster,
  rng: Rng
): Promise<Enrolment[]> {
  const plan = planEnrolments(courses, roster, rng);

  await inBatches(plan, (entry) =>
    resilient(`enrolment on "${entry.course.name}"`, async () => {
      await strapi.documents('api::course-enrollment.course-enrollment').create({
        data: {
          userId: entry.user.id,
          course: entry.course.documentId,
          /*
           * Denormalised beside the relation because the partial unique index
           * constrains this column — Strapi keeps relations in a link table,
           * which an index cannot reach. `syncEnrolledCount` filters on it too.
           */
          courseDocumentId: entry.course.documentId,
          status: entry.status,
          source: entry.source,
          enrolledAt: entry.enrolledAt,
          startedAt: entry.status === 'pending' ? null : entry.enrolledAt,
        } as never,
      });
    })
  );

  return plan;
}

/**
 * Recomputes the denormalised seat count from the rows that actually hold one.
 *
 * The same COUNT the enrolment controller runs after every roster change — a
 * figure that is only ever incremented drifts permanently on a missed
 * decrement, and there is no constraint behind it to catch that.
 */
export async function syncEnrolledCounts(
  strapi: Core.Strapi,
  courses: WrittenCourse[]
): Promise<void> {
  await inBatches(
    courses,
    (course) =>
      resilient(`seat count for "${course.name}"`, async () => {
        const count = await strapi.documents('api::course-enrollment.course-enrollment').count({
          filters: {
            courseDocumentId: course.documentId,
            status: { $in: [...LIVE_STATUSES] },
          },
        });

        await strapi.documents('api::course.course').update({
          documentId: course.documentId,
          data: { enrolledStudentsCount: count } as never,
        });
      }),
    // A course update re-reads every relation it owns — lessons, items, staff
    // and the whole roster. Two at a time keeps that off the connection pool's
    // limit; there are only twelve of them, so nothing is lost.
    2
  );
}

// ─────────────────────────────────────────────────────── the activity plan

interface ProgressPlan {
  userId: string;
  item: WrittenItem;
  course: WrittenCourse;
  completedAt: string;
  daysAgo: number;
}

interface ResponsePlan {
  question: SnapshotQuestion;
  responseText: string | null;
  selectedOptionIds: string[];
  input: ResponseInput;
  /** Marked by a human, rather than auto-graded or left in the queue. */
  humanMarked: boolean;
  humanPoints: number | null;
  graderId: string;
  graderNote: string;
  gradedAt: string;
}

interface AttemptPlan {
  userId: string;
  item: WrittenItem;
  course: WrittenCourse;
  assessmentId: string;
  inProgress: boolean;
  startedAt: string;
  submittedAt: string | null;
  isLate: boolean;
  resultPublished: boolean;
  /** Filled in once the snapshot is known; the paper is the same for everyone. */
  ability: number;
  rolls: number[];
  daysAgo: number;
  graderId: string;
  graderNote: string;
}

/** A learner's engagement, so the same person reads as consistent everywhere. */
function engagementOf(rng: Rng): number {
  const roll = rng.next();
  if (roll < 0.15) return rng.next() * 0.2; // signed up, barely started
  if (roll < 0.35) return 0.2 + rng.next() * 0.3;
  if (roll < 0.8) return 0.5 + rng.next() * 0.35;
  return 0.85 + rng.next() * 0.15; // nearly finished
}

function planActivity(
  enrolments: Enrolment[],
  graders: SeedUser[],
  rng: Rng
): { progress: ProgressPlan[]; attempts: AttemptPlan[] } {
  const progress: ProgressPlan[] = [];
  const attempts: AttemptPlan[] = [];

  for (const entry of enrolments) {
    /*
     * A removed learner has given their seat back and a pending one has not
     * taken it up; seeding either one's progress would put a stranger in every
     * roster and every completion figure.
     */
    if (entry.status === 'removed' || entry.status === 'pending') continue;

    const reachable = entry.course.items.filter((item) => item.reachable);
    if (reachable.length === 0) continue;

    const completedCount = Math.floor(reachable.length * engagementOf(rng));
    if (completedCount === 0) continue;

    /*
     * Completion runs forward through the curriculum rather than at random. A
     * `sequential` course would not permit anything else, and on a flexible one
     * a learner who has done items 2, 7 and 14 and nothing between is not a
     * pattern any real cohort produces.
     */
    const daysSinceStart = Math.max(1, -Math.min(entry.course.startsInDays, -1));

    for (const [index, item] of reachable.slice(0, completedCount).entries()) {
      // Spread over the days since they joined, so the heatmap has texture and
      // a real longest streak rather than one very busy afternoon.
      const fraction = (index + 1) / (completedCount + 1);
      const daysAgo = Math.max(
        0,
        Math.round(daysSinceStart * (1 - fraction)) - rng.int(0, 3)
      );

      progress.push({
        userId: entry.user.id,
        item,
        course: entry.course,
        completedAt: dayOffset(-daysAgo, rng),
        daysAgo,
      });

      if (item.itemType === 'assessment' && item.assessmentDocumentId && rng.chance(ATTEMPT_RATE)) {
        attempts.push(
          planAttempt({ entry, item, assessmentId: item.assessmentDocumentId, daysAgo, graders, rng })
        );
      }
    }

    /*
     * A few learners are left mid-assessment on the item they have not finished,
     * so the grading panel's "in progress" column is not always zero and the
     * resume path has something to resume.
     */
    const next = reachable[completedCount];
    if (next?.itemType === 'assessment' && next.assessmentDocumentId && rng.chance(0.12)) {
      attempts.push(
        planAttempt({
          entry,
          item: next,
          assessmentId: next.assessmentDocumentId,
          daysAgo: 0,
          graders,
          rng,
          inProgress: true,
        })
      );
    }
  }

  return { progress, attempts };
}

function planAttempt(args: {
  entry: Enrolment;
  item: WrittenItem;
  assessmentId: string;
  daysAgo: number;
  graders: SeedUser[];
  rng: Rng;
  inProgress?: boolean;
}): AttemptPlan {
  const { entry, item, assessmentId, daysAgo, graders, rng } = args;
  const inProgress = args.inProgress === true;

  const startedAt = dayOffset(-daysAgo, rng);
  const submittedAtMs = Date.parse(startedAt) + rng.int(6, 40) * 60_000;
  const submissionEnds = item.submissionEndsAt ? Date.parse(item.submissionEndsAt) : null;

  return {
    userId: entry.user.id,
    item,
    course: entry.course,
    assessmentId,
    inProgress,
    startedAt,
    submittedAt: inProgress ? null : new Date(submittedAtMs).toISOString(),
    isLate: !inProgress && submissionEnds !== null && submittedAtMs > submissionEnds,
    // Some cohorts have had their results released and some have not, so the
    // "awaiting publication" state on the grading screen is reachable.
    resultPublished: !inProgress && rng.chance(0.6),
    // How well this person did on this paper, applied per question — so one
    // attempt does not have every answer right and the next every answer wrong.
    ability: 0.35 + rng.next() * 0.6,
    // Drawn now, consumed once the snapshot is known. Twenty is more rolls than
    // any paper here has questions; the surplus costs nothing.
    rolls: Array.from({ length: 20 }, () => rng.next()),
    daysAgo,
    graderId: rng.pick(graders).id,
    graderNote: rng.pick(GRADER_NOTES),
  };
}

// ────────────────────────────────────────────────────────── writing it out

export async function writeActivity(
  strapi: Core.Strapi,
  enrolments: Enrolment[],
  roster: Roster,
  rng: Rng
): Promise<ActivityCounts> {
  const graders = [
    'teacher_1@gmail.com',
    'teacher_2@gmail.com',
    'teacher_3@gmail.com',
    'teacher_4@gmail.com',
  ].map((email) => requireUser(roster, email));

  const plan = planActivity(enrolments, graders, rng);

  await inBatches(plan.progress, (entry) =>
    resilient(`progress on "${entry.item.title}"`, async () => {
      await strapi.documents('api::lesson-item-progress.lesson-item-progress').create({
        data: {
          userId: entry.userId,
          lessonItem: entry.item.documentId,
          // The unique index is on the column; the relation lives in a link table.
          lessonItemDocumentId: entry.item.documentId,
          course: entry.course.documentId,
          courseDocumentId: entry.course.documentId,
          completedAt: entry.completedAt,
        } as never,
      });
    })
  );

  /*
   * Snapshots are per assessment, not per attempt: building one is several
   * queries and a course's whole cohort sits the same paper. Fetched up front,
   * sequentially, so the concurrent attempt writes never race to build the same
   * one twice.
   *
   * `false` — never shuffle in a seed. A deterministic platform means the same
   * paper in the same order on every run.
   */
  const assessmentIds = [...new Set(plan.attempts.map((attempt) => attempt.assessmentId))];
  const snapshots = new Map<string, AttemptSnapshot | null>();
  for (const assessmentId of assessmentIds) {
    snapshots.set(
      assessmentId,
      await resilient(`snapshot ${assessmentId}`, () => buildSnapshot(strapi, assessmentId, false))
    );
  }

  let responses = 0;
  let attempts = 0;

  await inBatches(plan.attempts, async (attempt) => {
    const snapshot = snapshots.get(attempt.assessmentId) ?? null;
    if (!snapshot || snapshot.questions.length === 0) return;

    const responsePlans = planResponses(attempt, snapshot);

    const created = await resilient(`attempt on "${attempt.item.title}"`, async () => {
      const row = (await strapi.documents('api::assessment-attempt.assessment-attempt').create({
        data: {
          userId: attempt.userId,
          lessonItem: attempt.item.documentId,
          lessonItemDocumentId: attempt.item.documentId,
          course: attempt.course.documentId,
          assessment: attempt.assessmentId,
          status: attempt.inProgress ? 'in_progress' : 'submitted',
          // Recomputed below from the responses actually written.
          gradeState: 'pending',
          snapshot,
          startedAt: attempt.startedAt,
          expiresAt:
            attempt.item.timeLimitMinutes === null
              ? null
              : new Date(
                  Date.parse(attempt.startedAt) + attempt.item.timeLimitMinutes * 60_000
                ).toISOString(),
          submittedAt: attempt.submittedAt,
          isLate: attempt.isLate,
          totalQuestions: snapshot.questions.length,
          answeredQuestions: 0,
          pointsEarned: 0,
          maxPoints: maxPointsOf(snapshot),
          resultPublished: attempt.resultPublished,
        } as never,
      })) as unknown as { documentId: string };
      return row.documentId;
    });

    attempts += 1;

    for (const response of responsePlans) {
      const auto = autoGradeResponse(response.question, response.input);
      // An MCQ with a key is marked by the machine. Everything else is either
      // marked by a person or left `ungraded` — and leaving some ungraded is
      // what puts an attempt in a grader's queue, since `recomputeAttempt`
      // reads exactly that to decide pending / partial / graded.
      const markNow = !attempt.inProgress && auto !== null;
      const humanMarked = !attempt.inProgress && auto === null && response.humanMarked;

      await resilient(`response on "${attempt.item.title}"`, async () => {
        await strapi.documents('api::assessment-response.assessment-response').create({
          data: {
            attempt: created,
            questionId: response.question.questionId,
            questionType: response.question.type,
            responseText: response.responseText,
            selectedOptionIds: response.selectedOptionIds,
            gradeState: markNow ? 'auto_graded' : humanMarked ? 'manually_graded' : 'ungraded',
            isCorrect: markNow
              ? auto.isCorrect
              : humanMarked
                ? (response.humanPoints ?? 0) >= response.question.points * 0.6
                : null,
            pointsEarned: markNow ? auto.pointsEarned : humanMarked ? response.humanPoints : null,
            maxPoints: response.question.points,
            graderNote: humanMarked ? response.graderNote : null,
            gradedByUserId: humanMarked ? response.graderId : null,
            gradedAt: humanMarked ? response.gradedAt : null,
            answeredAt: attempt.startedAt,
          } as never,
        });
      });
      responses += 1;
    }

    // Derives answeredQuestions, pointsEarned and gradeState from what was
    // actually written, rather than trusting the generator's own arithmetic.
    await resilient(`recompute attempt ${created}`, () => recomputeAttempt(strapi, created));
  });

  return { progress: plan.progress.length, attempts, responses };
}

function planResponses(attempt: AttemptPlan, snapshot: AttemptSnapshot): ResponsePlan[] {
  const out: ResponsePlan[] = [];

  for (const [index, question] of snapshot.questions.entries()) {
    const roll = attempt.rolls[index % attempt.rolls.length];

    // An in-progress attempt has answered only part of the paper; a couple of
    // submitted ones have a skipped question, which is what `required` is for.
    if (attempt.inProgress ? roll < 0.55 : roll < 0.05) continue;

    const answer = buildAnswer(question, attempt, index);
    if (!answer) continue;

    out.push({
      question,
      ...answer,
      humanMarked: roll > 0.45,
      humanPoints: Math.round(question.points * (0.4 + attempt.ability * 0.6) * 2) / 2,
      graderId: attempt.graderId,
      graderNote: attempt.graderNote,
      gradedAt: dayOffset(-Math.max(0, attempt.daysAgo - 1)),
    });
  }

  return out;
}

function buildAnswer(
  question: SnapshotQuestion,
  attempt: AttemptPlan,
  index: number
): Pick<ResponsePlan, 'responseText' | 'selectedOptionIds' | 'input'> | null {
  if (question.type === 'mcq') {
    const correct =
      question.scoringKey?.type === 'mcq' ? question.scoringKey.mcq.correctOptionIds : [];
    const roll = attempt.rolls[(index + 7) % attempt.rolls.length];
    const answerRight = correct.length > 0 && roll < attempt.ability;

    const selected = answerRight
      ? [...correct]
      : question.options.length > 0
        ? [question.options[Math.floor(roll * question.options.length) % question.options.length].id]
        : [];

    if (selected.length === 0) return null;
    return {
      responseText: null,
      selectedOptionIds: selected,
      input: { type: 'mcq', selectedOptionIds: selected },
    };
  }

  if (question.type === 'written') {
    const text = WRITTEN_ANSWERS[(index + attempt.userId.length) % WRITTEN_ANSWERS.length];
    return {
      responseText: text,
      selectedOptionIds: [],
      input: { type: 'written', responseText: text },
    };
  }

  /*
   * File uploads are skipped: a response's `files` are real media rows and this
   * seed ships no bytes. The question still appears on the paper and still
   * counts toward `maxPoints`, so a grader sees an unanswered upload — an
   * honest state rather than a broken one.
   */
  return null;
}
