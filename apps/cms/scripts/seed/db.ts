/**
 * Making thousands of writes over a remote database survivable.
 *
 * The seed writes roughly six thousand rows, and the database is Supabase over
 * the public internet. Two things follow from that, and both were found the
 * hard way:
 *
 * 1. **One round trip at a time is unusably slow.** At a couple of hundred
 *    milliseconds each, sequential writes put the seed into the tens of
 *    minutes. `inBatches` runs a few at once.
 *
 * 2. **A dropped connection does not fail — it hangs.** A network blip mid
 *    transaction leaves the server side `idle in transaction` and the client
 *    waiting on a socket that will never answer, with no timeout underneath it.
 *    A seed that stops dead and prints nothing is much worse than one that
 *    fails. `resilient` puts a deadline on every write and retries.
 *
 * Concurrency is capped well below the pool on purpose: a
 * document-service write holds a transaction on one connection and may take a
 * second for its relations, so saturating the pool risks a deadlock where every
 * connection is held by something waiting for a connection.
 */

/**
 * Comfortably under the pool, leaving room for each write's own relation reads.
 *
 * `seed-content.ts` caps the Strapi pool at six because Supabase's session
 * pooler allows fifteen client connections for the entire project. A
 * document-service write holds a transaction on one connection and may take a
 * second for its relations, so three concurrent writes is the most that can be
 * guaranteed not to deadlock against that cap — every connection held by
 * something that is itself waiting for a connection.
 */
export const WRITE_CONCURRENCY = 3;

const DEFAULT_TIMEOUT_MS = 45_000;
const DEFAULT_ATTEMPTS = 3;

class TimeoutError extends Error {}

function withDeadline<T>(run: () => Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new TimeoutError(`${label} did not answer within ${ms / 1000}s`)),
      ms
    );
    run().then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/**
 * One write, with a deadline and a couple of retries.
 *
 * ⚠️ Retrying a write is only safe because the seed wipes first and every row
 * it creates is new. A timed-out write that actually landed would leave a
 * duplicate — which the three unique indexes would then refuse on the retry,
 * loudly, rather than silently double-counting anything.
 */
export async function resilient<T>(
  label: string,
  run: () => Promise<T>,
  options: { timeoutMs?: number; attempts?: number } = {}
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const attempts = options.attempts ?? DEFAULT_ATTEMPTS;

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await withDeadline(run, timeoutMs, label);
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      console.warn(
        `    ${label} failed (attempt ${attempt}/${attempts}): ${(error as Error).message} — retrying`
      );
      // Back off a little; a blip that just dropped one connection is usually
      // over in seconds, and hammering it immediately achieves nothing.
      await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  throw lastError;
}

/**
 * Runs `task` over every item, `limit` at a time, preserving input order in the
 * result. Rejects on the first failure — a seed that carries on past a failed
 * write produces a platform whose state nobody can reason about.
 */
export async function inBatches<T, R>(
  items: readonly T[],
  task: (item: T, index: number) => Promise<R>,
  limit = WRITE_CONCURRENCY
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await task(items[index], index);
    }
  });

  await Promise.all(workers);
  return results;
}
