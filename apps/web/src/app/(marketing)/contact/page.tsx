import { Clock, Mail, MapPin, MessageSquare, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Reveal } from "@/components/ui/reveal";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `How to reach ${SITE.name} about enrolment, batches and teaching.`,
};

/**
 * Deliberately not a form.
 *
 * The app has no mail transport, and a contact form that silently discards what
 * someone typed is worse than no contact page at all — it looks like it worked.
 * When a transport exists this becomes a form; until then it publishes the two
 * addresses that actually reach a person.
 */
const CHANNELS = [
  {
    icon: Mail,
    label: "Email",
    value: SITE.email,
    href: `mailto:${SITE.email}`,
    note: "The fastest route. We answer enrolment questions within a working day.",
  },
  {
    icon: Phone,
    label: "Phone",
    value: SITE.telephone,
    href: `tel:${SITE.telephone.replace(/[^+\d]/g, "")}`,
    note: "Sunday to Thursday, 10:00 – 18:00.",
  },
];

const ENQUIRIES = [
  {
    icon: MessageSquare,
    title: "Which course should I take?",
    body: "Tell us what you have already written code in and what you are aiming at — a job, a contest, a university course — and we will point you at a starting track. If you are unsure between two, say so; that is a useful thing to be unsure about.",
  },
  {
    icon: Clock,
    title: "Batch places and dates",
    body: "Batches have hard place limits and an enrolment window that closes. If a batch you want is full, ask to be told when the next one opens rather than waiting for it to appear.",
  },
  {
    icon: MapPin,
    title: "Teaching with us",
    body: "We take on instructors who still compete or still ship. Send a note about what you would teach and one thing you have built or solved that you are proud of.",
  },
];

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden bg-secondary py-14 lg:py-20">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex max-w-2xl flex-col items-start gap-4">
            <p className="text-xs font-normal tracking-wider text-text-subtle uppercase lg:text-[14px]">
              Contact
            </p>
            <h1 className="text-4xl leading-[1.1] font-medium tracking-[-3%] text-foreground sm:text-5xl lg:text-[56px] lg:tracking-[-1.92px]">
              Talk to{" "}
              <span className="text-primary underline decoration-solid underline-offset-10">
                a person
              </span>
            </h1>
            <p className="text-base leading-relaxed text-text-subtle lg:text-lg">
              Questions about a course, a batch place, or teaching here. Everything below
              reaches somebody who can actually answer.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
            {CHANNELS.map((channel, index) => (
              <Reveal key={channel.label} delay={index * 90}>
                <div className="flex h-full flex-col gap-3 rounded-[14px] border border-border bg-card p-6 shadow-sm lg:p-7">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <channel.icon className="h-5 w-5" />
                  </span>
                  <span className="text-[14px] tracking-wider text-text-subtle uppercase">
                    {channel.label}
                  </span>
                  <a
                    href={channel.href}
                    className="text-xl font-medium break-words text-foreground transition-colors hover:text-primary lg:text-2xl"
                  >
                    {channel.value}
                  </a>
                  <p className="text-sm leading-relaxed text-text-subtle">{channel.note}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 lg:py-14">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="mb-8 flex max-w-2xl flex-col gap-3 lg:mb-12">
            <p className="text-[14px] font-normal tracking-wider text-text-subtle uppercase">
              What to write
            </p>
            <h2 className="text-3xl leading-tight font-medium tracking-[-1.2px] text-foreground lg:text-[42px]">
              The three things people ask
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 lg:gap-6">
            {ENQUIRIES.map((enquiry, index) => (
              <Reveal key={enquiry.title} delay={index * 80}>
                <div className="flex h-full flex-col gap-3 rounded-[14px] border border-border bg-card p-6 shadow-sm lg:p-7">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-primary/30 text-primary">
                    <enquiry.icon className="h-4 w-4" />
                  </span>
                  <h3 className="text-lg font-semibold text-foreground">{enquiry.title}</h3>
                  <p className="text-[15px] leading-relaxed text-text-subtle">{enquiry.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-16 lg:pb-24">
        <div className="curstom-container mx-auto px-4 lg:px-8">
          <Reveal className="flex flex-col items-start gap-4 rounded-[20px] border border-border bg-surface-panel/60 p-8 lg:flex-row lg:items-center lg:justify-between lg:p-12">
            <div className="flex max-w-2xl flex-col gap-2">
              <h2 className="text-2xl leading-tight font-medium tracking-[-0.8px] text-foreground lg:text-[32px]">
                Already know what you want?
              </h2>
              <p className="text-[16px] leading-relaxed text-text-subtle">
                The catalogue lists every course and batch open to enrolment, with its
                prerequisites and remaining places.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Browse courses
            </Link>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
