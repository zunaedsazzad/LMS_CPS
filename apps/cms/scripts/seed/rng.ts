/**
 * A deterministic pseudo-random source.
 *
 * `Math.random()` would make every seed run produce a different platform, which
 * is exactly wrong for demo data: two people following the same instructions
 * should see the same thing, a bug should be reproducible, and "the numbers
 * changed" should mean the fixtures changed.
 *
 * mulberry32 — thirty-two bits of state, good enough for spreading enrolments
 * and completion dates, and short enough to read. Not for anything
 * cryptographic; nothing here is.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** An integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with probability `p`. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)];
  }

  /** Fisher-Yates on a copy — the input is never mutated. */
  shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = this.int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** `count` distinct items, or all of them when there are fewer. */
  sample<T>(items: readonly T[], count: number): T[] {
    return this.shuffle(items).slice(0, Math.max(0, Math.min(count, items.length)));
  }
}

/** Days from now as an ISO instant, with a plausible time of day. */
export function dayOffset(days: number, rng?: Rng): string {
  const at = new Date();
  at.setUTCDate(at.getUTCDate() + days);
  if (rng) {
    at.setUTCHours(rng.int(6, 22), rng.int(0, 59), rng.int(0, 59), 0);
  } else {
    at.setUTCHours(9, 0, 0, 0);
  }
  return at.toISOString();
}
