import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isPubliclyVisible,
  publicPostFilter,
  readingMinutesFor,
  sanitizeTags,
} from '../src/lib/blog';

const HOUR = 3_600_000;

describe('blog visibility', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');
  const past = new Date(now - HOUR).toISOString();
  const future = new Date(now + HOUR).toISOString();

  it('serves a published post whose date has passed', () => {
    assert.equal(isPubliclyVisible({ status: 'published', liveAt: past }, now), true);
  });

  it('serves a SCHEDULED post whose date has passed', () => {
    // The whole point of scheduling: nobody presses anything at the moment it
    // becomes public, so the status stays `scheduled` for ever afterwards.
    assert.equal(isPubliclyVisible({ status: 'scheduled', liveAt: past }, now), true);
  });

  it('withholds a scheduled post whose date is still ahead', () => {
    assert.equal(isPubliclyVisible({ status: 'scheduled', liveAt: future }, now), false);
  });

  it('withholds a draft even when it carries a past date', () => {
    assert.equal(isPubliclyVisible({ status: 'draft', liveAt: past }, now), false);
  });

  it('withholds a published post with NO date', () => {
    // A row marked published with no date is a half-saved edit. Serving it
    // would also put it at an unpredictable place in every date-ordered list.
    assert.equal(isPubliclyVisible({ status: 'published', liveAt: null }, now), false);
  });

  it('withholds an archived post however it is marked', () => {
    assert.equal(
      isPubliclyVisible({ status: 'published', liveAt: past, archivedAt: past }, now),
      false,
    );
  });

  it('withholds a post whose date is unparseable rather than admitting it', () => {
    assert.equal(isPubliclyVisible({ status: 'published', liveAt: 'not-a-date' }, now), false);
  });

  it('accepts a Date as well as an ISO string', () => {
    assert.equal(
      isPubliclyVisible({ status: 'published', liveAt: new Date(now - HOUR) }, now),
      true,
    );
  });

  it('filters on liveAt, never on status alone', () => {
    const filter = publicPostFilter(new Date(now)) as {
      $or: { status: string; liveAt: unknown }[];
    };
    // Regression guard: a filter that matched on status alone would publish
    // every scheduled post the moment it was saved.
    assert.equal(filter.$or.length, 2);
    for (const branch of filter.$or) assert.ok(branch.liveAt, 'each branch must bound liveAt');
    assert.deepEqual(
      filter.$or.map((branch) => branch.status).sort(),
      ['published', 'scheduled'],
    );
  });
});

describe('readingMinutesFor', () => {
  it('never returns zero for a post that exists', () => {
    assert.equal(readingMinutesFor('one'), 1);
    assert.equal(readingMinutesFor(''), 1);
    assert.equal(readingMinutesFor(null), 1);
  });

  it('rounds at 200 words a minute', () => {
    assert.equal(readingMinutesFor(Array(600).fill('word').join(' ')), 3);
  });

  it('ignores runs of whitespace rather than counting them as words', () => {
    assert.equal(readingMinutesFor('  a \n\n  b  \t c  '), 1);
  });
});

describe('sanitizeTags', () => {
  it('trims, and drops blanks and non-strings', () => {
    assert.deepEqual(sanitizeTags(['  react ', '', '   ', 7, null, 'next']), ['react', 'next']);
  });

  it('de-duplicates case-insensitively but keeps the author capitalisation', () => {
    assert.deepEqual(sanitizeTags(['React', 'react', 'REACT']), ['React']);
  });

  it('caps the list', () => {
    assert.equal(sanitizeTags(Array.from({ length: 50 }, (_, i) => `t${i}`)).length, 20);
  });

  it('returns an empty list for anything that is not an array', () => {
    assert.deepEqual(sanitizeTags('react'), []);
    assert.deepEqual(sanitizeTags(undefined), []);
  });
});
