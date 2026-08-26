import { GraduationCap, MoveRight } from "lucide-react";
import Link from "next/link";

import { Reveal } from "@/components/ui/reveal";
import { formatCount } from "@/lib/utils";

/**
 * The sloped-photo composition: a dashed SVG frame behind-left, a masked
 * colour block over it, and the photo on top. All three share one path whose
 * top edge rises to the right — that slope is the whole motif.
 */
const SLOPE_PATH =
  "M 40 6 Q 0 0 0 40 L 0 608 Q 0 648 40 648 L 480 648 Q 520 648 520 608 L 520 120 Q 520 80 480 74 L 40 6 Z";

const BLOCK_MASK =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 467 585' preserveAspectRatio='none'%3E%3Cpath d='M 36 5 Q 0 0 0 36 L 0 549 Q 0 585 36 585 L 431 585 Q 467 585 467 549 L 467 108 Q 467 72 431 67 L 36 5 Z' fill='black'/%3E%3C/svg%3E\")";

interface HeroSectionProps {
  studentCount: number;
  courseCount: number;
}

export function HeroSection({ studentCount, courseCount }: HeroSectionProps) {
  const joined = studentCount + courseCount;

  return (
    <section id="hero" className="relative overflow-hidden bg-secondary py-16 lg:py-24">
      <div className="curstom-container relative z-10 mx-auto px-4 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          <Reveal
            animation="fade-right"
            className="order-2 flex flex-col items-start space-y-8 lg:order-1 lg:col-span-7 lg:max-w-155"
          >
            <p className="text-xs font-normal tracking-wider text-text-subtle uppercase lg:text-[14px]">
              Learning management system
            </p>

            <h1 className="text-4xl leading-[1.1] font-medium tracking-[-3%] text-foreground sm:text-5xl lg:text-[64px] lg:leading-18.5 lg:tracking-[-1.92px]">
              Unlock the world of online{" "}
              <span className="text-primary underline decoration-solid underline-offset-10">
                learning
              </span>
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover lg:px-7 lg:py-4 lg:text-base"
              >
                <MoveRight className="h-4 w-4" />
                View courses
              </Link>
              <Link
                href="/about"
                className="inline-flex items-center gap-2 rounded-full border border-border-strong bg-card px-6 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-panel lg:px-7 lg:py-4 lg:text-base"
              >
                About us
              </Link>
            </div>

            {joined > 0 && (
              <div className="flex items-center gap-4 pt-4 lg:pt-6">
                <p className="text-sm tracking-[0.48px] text-text-subtle lg:text-base lg:leading-[1.6]">
                  Joined <b className="text-foreground">{formatCount(joined)}</b> people already
                </p>
              </div>
            )}
          </Reveal>

          <div className="order-1 lg:order-2 lg:col-span-5">
            <div className="relative h-95 w-65 sm:h-125 sm:w-87.5 lg:h-170 lg:w-120">
              {/* Dashed frame, behind and to the left. */}
              <svg
                aria-hidden="true"
                viewBox="0 0 520 648"
                preserveAspectRatio="none"
                className="absolute bottom-0 -left-6 z-0 h-90 w-70 text-foreground opacity-20 sm:-left-8 sm:h-120 sm:w-95 lg:-left-10 lg:h-162 lg:w-130"
              >
                <path
                  d={SLOPE_PATH}
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray="8 8"
                  strokeWidth="1.5"
                />
              </svg>

              {/* Colour block, masked to the same slope. */}
              <div
                aria-hidden="true"
                className="absolute bottom-0 left-5 z-0 h-80 w-62.5 bg-primary opacity-40 sm:left-6.25 sm:h-107.5 sm:w-85 lg:left-8.75 lg:h-146.25 lg:w-116.75"
                style={{
                  maskImage: BLOCK_MASK,
                  WebkitMaskImage: BLOCK_MASK,
                  maskSize: "100% 100%",
                  WebkitMaskSize: "100% 100%",
                  maskRepeat: "no-repeat",
                  WebkitMaskRepeat: "no-repeat",
                }}
              />

              <div className="absolute bottom-0 left-0 z-10 flex h-95 w-65 items-center justify-center overflow-hidden rounded-[20px] bg-linear-to-br from-primary/20 to-primary/5 sm:h-125 sm:w-87.5 sm:rounded-[30px] lg:h-170 lg:w-120 lg:rounded-[40px]">
                <GraduationCap className="h-24 w-24 text-primary/40 lg:h-36 lg:w-36" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
