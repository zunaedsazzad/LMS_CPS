import { Star } from "lucide-react";

import { Reveal } from "@/components/ui/reveal";

interface Testimonial {
  id: string;
  name: string;
  role: string;
  rating: number;
  body: string;
}

/**
 * Placeholder copy until reviews are built — the reviews subsystem is out of
 * scope for this pass, and an empty band reads as a broken page rather than an
 * unbuilt feature. Replace the array with the live query when reviews land;
 * nothing else in this file has to change.
 */
const TESTIMONIALS: Testimonial[] = [
  {
    id: "1",
    name: "Ayesha Siddiqua",
    role: "Data Structures & Algorithms student",
    rating: 5,
    body: "The sequential lessons stopped me skipping ahead and then getting lost. By the time the complexity quiz arrived I could actually derive the recurrences instead of recognising them.",
  },
  {
    id: "2",
    name: "Tanvir Ahmed Khan",
    role: "ICPC coach and instructor",
    rating: 5,
    body: "I can see exactly who has opened which lesson. Two of my bootcamp students were quietly stuck on the same DP item — I'd never have spotted that from a scoreboard.",
  },
  {
    id: "3",
    name: "Nusrat Jahan",
    role: "Curriculum Lead",
    rating: 4,
    body: "Uploading an editorial once and placing it into four courses saved a genuinely absurd amount of duplicated work.",
  },
  {
    id: "4",
    name: "Farhan Kabir",
    role: "Competitive Programming student",
    rating: 5,
    body: "Everything for a lesson sits in one place — the lecture, the notes, the problem set. No hunting through three Google Drive folders and a Discord pin.",
  },
  {
    id: "5",
    name: "Mehedi Hasan",
    role: "Full-Stack Web Development batch",
    rating: 5,
    body: "The assignments are marked where the learning happens, with a comment on the actual line I got wrong. That's worth more than a grade in a spreadsheet.",
  },
];

export function TestimonialsSection() {
  const average = TESTIMONIALS.reduce((sum, item) => sum + item.rating, 0) / TESTIMONIALS.length;

  return (
    <section id="reviews" className="relative py-16 text-foreground lg:py-24">
      <div className="curstom-container mx-auto px-4 lg:px-8">
        <Reveal className="mb-10 flex flex-col justify-between gap-8 lg:mb-[60px] lg:flex-row lg:items-center">
          <div className="flex max-w-[713px] flex-col items-start gap-3 lg:gap-4">
            <p className="text-[14px] font-normal tracking-wider text-text-subtle uppercase">
              User reviews
            </p>
            <h2 className="text-3xl leading-tight font-medium tracking-[-1.44px] text-foreground sm:text-4xl lg:text-[48px] lg:leading-[58px]">
              Hear what our learners say
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {/* Two overlapping circles — the rating mark. */}
            <div aria-hidden="true" className="relative h-10 w-[61px] shrink-0">
              <div className="absolute top-0 left-0 h-10 w-10 rounded-full bg-foreground" />
              <div className="absolute top-0 right-0 z-10 h-10 w-10 rounded-full bg-primary" />
            </div>
            <div>
              <p className="text-2xl leading-none font-medium tracking-[-0.6px] text-foreground lg:text-[20px]">
                {average.toFixed(1)}
              </p>
              <p className="mt-1 text-sm leading-none whitespace-nowrap text-text-subtle lg:text-[14px]">
                Rated out of <b className="text-foreground">5.0</b>
              </p>
            </div>
          </div>
        </Reveal>

        {/* A 3-then-2 layout: the second row centres itself rather than leaving a hole. */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {TESTIMONIALS.slice(0, 3).map((item, index) => (
            <Reveal key={item.id} delay={index * 90}>
              <ReviewCard testimonial={item} />
            </Reveal>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
          {TESTIMONIALS.slice(3).map((item, index) => (
            <Reveal key={item.id} delay={index * 90}>
              <ReviewCard testimonial={item} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function ReviewCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <figure className="flex h-full flex-col gap-4 rounded-[14px] border border-border bg-card p-6 shadow-sm lg:p-7">
      <div className="flex items-center gap-0.5">
        {Array.from({ length: 5 }, (_, index) => (
          <Star
            key={index}
            className={
              index < testimonial.rating
                ? "h-4.5 w-4.5 fill-star text-star"
                : "h-4.5 w-4.5 text-muted-foreground"
            }
          />
        ))}
      </div>

      <blockquote className="flex-1 text-[15px] leading-relaxed text-text-subtle">
        {testimonial.body}
      </blockquote>

      <figcaption className="flex items-center gap-3 border-t border-border pt-4">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary"
        >
          {testimonial.name
            .split(" ")
            .slice(0, 2)
            .map((part) => part[0])
            .join("")}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-foreground">
            {testimonial.name}
          </span>
          <span className="block truncate text-xs text-text-subtle">{testimonial.role}</span>
        </span>
      </figcaption>
    </figure>
  );
}
