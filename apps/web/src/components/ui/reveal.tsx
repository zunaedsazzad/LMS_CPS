"use client";

import * as React from "react";

import { useInView } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export type RevealAnimation = "fade-up" | "fade-left" | "fade-right";

const ANIMATION_CLASS: Record<RevealAnimation, string> = {
  "fade-up": "anim-fade-up",
  "fade-left": "anim-fade-left",
  "fade-right": "anim-fade-right",
};

interface RevealProps extends React.HTMLAttributes<HTMLDivElement> {
  animation?: RevealAnimation;
  /** Milliseconds to wait after intersecting, for staggering siblings. */
  delay?: number;
  threshold?: number;
  as?: React.ElementType;
}

/**
 * Holds its children at `opacity: 0` until they scroll into view, then adds the
 * matching `anim-*` class from globals.css.
 *
 * The inline `opacity: 0` is dropped the moment the class lands — the keyframes
 * own opacity from then on, and leaving both in place would have them fight
 * over it.
 */
export function Reveal({
  animation = "fade-up",
  delay = 0,
  threshold = 0.15,
  as: Tag = "div",
  className,
  children,
  style,
  ...props
}: RevealProps) {
  const { ref, inView } = useInView<HTMLDivElement>(threshold);
  const [delayElapsed, setDelayElapsed] = React.useState(delay === 0);

  React.useEffect(() => {
    if (!inView || delay === 0) return;
    const id = window.setTimeout(() => setDelayElapsed(true), delay);
    return () => window.clearTimeout(id);
  }, [inView, delay]);

  const shown = inView && delayElapsed;

  return (
    <Tag
      ref={ref}
      className={cn(shown && ANIMATION_CLASS[animation], className)}
      style={shown ? style : { ...style, opacity: 0 }}
      {...props}
    >
      {children}
    </Tag>
  );
}
