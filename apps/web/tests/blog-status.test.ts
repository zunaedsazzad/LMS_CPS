import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  BLOG_STATUSES,
  isBlogSort,
  isBlogStatus,
  isLive,
  normalizeTags,
  readingMinutesFor,
} from "../src/lib/blog-status";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-06-01T12:00:00.000Z");
const PAST = new Date(NOW - HOUR).toISOString();
const FUTURE = new Date(NOW + HOUR).toISOString();

describe("isLive — what the editor LABELS a row", () => {
  it("calls a past-dated scheduled post live", () => {
    // ⚠️ The status column alone is not the answer. A `scheduled` post whose
    // moment has passed IS out, and labelling it "Scheduled" would have an
    // author chasing a publish that already happened.
    assert.equal(isLive({ status: "scheduled", liveAt: PAST }, NOW), true);
  });

  it("does not call a future-dated scheduled post live", () => {
    assert.equal(isLive({ status: "scheduled", liveAt: FUTURE }, NOW), false);
  });

  it("never calls a draft live, whatever date it carries", () => {
    assert.equal(isLive({ status: "draft", liveAt: PAST }, NOW), false);
  });

  it("does not call an undated published post live", () => {
    assert.equal(isLive({ status: "published", liveAt: null }, NOW), false);
  });

  it("does not call an archived post live", () => {
    assert.equal(
      isLive({ status: "published", liveAt: PAST, archivedAt: PAST }, NOW),
      false,
    );
  });

  it("does not call an unparseable date live", () => {
    assert.equal(isLive({ status: "published", liveAt: "soon" }, NOW), false);
  });
});

describe("mirrors of the CMS helpers", () => {
  it("agrees with the CMS on reading time", () => {
    assert.equal(readingMinutesFor(null), 1);
    assert.equal(readingMinutesFor(""), 1);
    assert.equal(readingMinutesFor(Array(600).fill("word").join(" ")), 3);
  });

  it("agrees with the CMS on tag normalisation", () => {
    // A tag the form accepted and the server then dropped is a tag the author
    // will keep re-adding, so these two must not drift.
    assert.deepEqual(normalizeTags([" React ", "react", "", 9, "next"]), ["React", "next"]);
    assert.equal(normalizeTags(Array.from({ length: 50 }, (_, i) => `t${i}`)).length, 20);
    assert.deepEqual(normalizeTags("react"), []);
  });
});

describe("whitelists", () => {
  it("recognises exactly the three statuses", () => {
    assert.deepEqual([...BLOG_STATUSES], ["draft", "scheduled", "published"]);
    for (const status of BLOG_STATUSES) assert.equal(isBlogStatus(status), true);
    assert.equal(isBlogStatus("live"), false);
    assert.equal(isBlogStatus(null), false);
  });

  it("refuses an unrecognised sort rather than passing it through", () => {
    // The value reaches a sort-field lookup, so it is whitelisted, never cast.
    assert.equal(isBlogSort("newest"), true);
    assert.equal(isBlogSort("liveAt:desc; drop table"), false);
    assert.equal(isBlogSort(undefined), false);
  });
});
