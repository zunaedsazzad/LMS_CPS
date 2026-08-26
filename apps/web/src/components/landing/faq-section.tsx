"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import * as React from "react";

import { Reveal } from "@/components/ui/reveal";
import { cn } from "@/lib/utils";

interface Faq {
  id: string;
  question: string;
  answer: string;
}

const FAQS: Faq[] = [
  {
    id: "roles",
    question: "Who can do what on the platform?",
    answer:
      "There are four roles. An Admin has full control and is the only one who assigns roles. A Content Manager builds courses, lessons and the shared content library, but never touches user accounts. An Instructor runs the courses they are assigned to — their lessons, their quizzes, their students' progress — and nothing else. A Student enrols, studies, takes quizzes and tracks their own progress.",
  },
  {
    id: "enrol",
    question: "How do I enrol in a course?",
    answer:
      "Open the course and choose Enrol. Public courses are open to any signed-in learner while there are seats and the enrolment window is open. Private courses are off the catalogue entirely — you reach them only if an admin enrols you.",
  },
  {
    id: "sequential",
    question: "Why is the next lesson locked?",
    answer:
      "Courses can run in sequential mode, which holds each item until the one before it is complete. Other locks have other causes: the course has not started, the item is scheduled for a later date, or you are not enrolled. The lesson list always says which one applies rather than just greying the row out.",
  },
  {
    id: "library",
    question: "What is the content library?",
    answer:
      "A shared pool of files owned by the platform rather than by any one course. You upload a file once and place it into as many lessons as you like. Renaming it or replacing its contents updates every placement at once, and each placement can still carry its own title, description and thumbnail.",
  },
  {
    id: "quizzes",
    question: "What is the difference between an exam and an assignment?",
    answer:
      "The same authored assessment can be placed either way. An exam is timed and deliberately started — you begin it when you are ready and the clock runs. An assignment opens straight into the questions with no timer and no start gate, and only submitting completes it. Grading, results and submission windows work identically for both.",
  },
  {
    id: "progress",
    question: "Can instructors see my progress?",
    answer:
      "Instructors assigned to a course can see how the students enrolled in that course are getting on — which items are done and how quizzes were graded. They cannot see your activity in courses they do not teach.",
  },
];

export function FaqSection() {
  const [expanded, setExpanded] = React.useState<string | null>(null);

  return (
    <section id="faq" className="relative py-16 text-foreground lg:py-24">
      <div className="curstom-container mx-auto px-4 lg:px-8">
        <Reveal className="mb-10 flex flex-col items-center gap-3 text-center lg:mb-[70px]">
          <p className="text-xs font-normal tracking-widest text-foreground/60 uppercase lg:text-[14px]">
            FAQ
          </p>
          <h2 className="text-3xl leading-tight font-medium tracking-[-1.44px] text-foreground lg:text-[48px] lg:leading-[58px]">
            Frequently asked questions
          </h2>
        </Reveal>

        <div className="mx-auto max-w-[1000px] space-y-4">
          {FAQS.map((faq, index) => {
            const open = expanded === faq.id;
            return (
              <Reveal key={faq.id} delay={index * 90}>
                <div
                  className={cn(
                    "group relative overflow-hidden rounded-[14px] border bg-secondary transition-all duration-300",
                    open
                      ? "border-primary/40 ring-1 ring-primary/10"
                      : "border-border hover:border-border-strong",
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`faq-body-${faq.id}`}
                    // Single-open, and clicking the open one shuts it — there is
                    // no state where the reader cannot close what they opened.
                    onClick={() => setExpanded(open ? null : faq.id)}
                    className="flex w-full cursor-pointer items-start justify-between p-6 text-left focus:outline-none lg:p-8"
                  >
                    <span className="pr-8 text-lg leading-snug font-medium transition-colors group-hover:text-primary lg:text-[20px]">
                      {faq.question}
                    </span>
                    <span className="mt-1 shrink-0">
                      {open ? (
                        <ChevronUp className="size-5 text-foreground/60 lg:size-6" />
                      ) : (
                        <ChevronDown className="size-5 text-foreground/60 lg:size-6" />
                      )}
                    </span>
                  </button>

                  {/*
                   * Grid-rows rather than max-height: an animated max-height has
                   * to guess a ceiling, and a long answer either clips or
                   * animates against a number far larger than its own height.
                   */}
                  <div
                    id={`faq-body-${faq.id}`}
                    className={cn(
                      "grid transition-[grid-template-rows] duration-250 ease-out",
                      open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                    )}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="px-6 pb-8 lg:px-8">
                        <p className="text-base leading-relaxed whitespace-pre-wrap text-foreground/70 lg:text-[18px]">
                          {faq.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
