import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

/**
 * Ordering for lessons, lesson items and questions.
 *
 * `sortOrder` is a **fractional index** — a lexicographically sortable string,
 * not an integer. Appending generates a key after the current last one;
 * reordering generates one *between* two neighbours.
 *
 * That is the whole point: moving one row rewrites **one row**. An integer
 * column would have to renumber everything after the insertion point on every
 * drag, which is an O(n) write storm and a race between two people reordering
 * the same list at once.
 */

export interface Sortable {
  documentId: string;
  sortOrder: string;
}

/** Lexicographic, with a documentId tiebreaker so equal keys cannot swap. */
export function bySortOrder<T extends Sortable>(a: T, b: T): number {
  if (a.sortOrder === b.sortOrder) return a.documentId.localeCompare(b.documentId);
  return a.sortOrder < b.sortOrder ? -1 : 1;
}

export function sortByOrder<T extends Sortable>(rows: T[]): T[] {
  return [...rows].sort(bySortOrder);
}

/** A key that sorts after every existing one. */
export function appendKey(existing: Sortable[]): string {
  const sorted = sortByOrder(existing);
  const last = sorted.at(-1)?.sortOrder ?? null;
  return generateKeyBetween(last, null);
}

export function appendKeys(existing: Sortable[], count: number): string[] {
  const sorted = sortByOrder(existing);
  const last = sorted.at(-1)?.sortOrder ?? null;
  return generateNKeysBetween(last, null, count);
}

/**
 * The key for moving `movingId` to `toIndex` within `rows`.
 *
 * The moving row is removed from the list *before* the neighbours are read.
 * Without that, dragging an item one place down computes a key between itself
 * and its new follower — which is where it already sits, so the row appears not
 * to move at all.
 *
 * Returns null when the row is not in the list, which the caller should treat
 * as a 404 rather than writing a key for a row that does not exist.
 */
export function keyForMove(
  rows: Sortable[],
  movingId: string,
  toIndex: number
): string | null {
  const sorted = sortByOrder(rows);
  if (!sorted.some((row) => row.documentId === movingId)) return null;

  const without = sorted.filter((row) => row.documentId !== movingId);
  const clamped = Math.max(0, Math.min(toIndex, without.length));

  const before = without[clamped - 1]?.sortOrder ?? null;
  const after = without[clamped]?.sortOrder ?? null;

  return generateKeyBetween(before, after);
}
