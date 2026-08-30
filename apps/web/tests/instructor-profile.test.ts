import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  parseInstructorProfile,
  parseQualifications,
  parseSkills,
  parseSocialLinks,
  safeSocialUrl,
  serializeInstructorProfile,
  socialLabel,
} from "../src/lib/instructor-profile";

describe("social URLs — the security boundary", () => {
  it("refuses javascript: and data:", () => {
    // These end up in an `href` on a page anyone can open, authored by anyone
    // with the Instructor role.
    assert.equal(safeSocialUrl("javascript:alert(1)"), null);
    assert.equal(safeSocialUrl("data:text/html,<script>x</script>"), null);
  });

  it("refuses other schemes and junk", () => {
    assert.equal(safeSocialUrl("file:///etc/passwd"), null);
    assert.equal(safeSocialUrl("/relative"), null);
    assert.equal(safeSocialUrl("not a url"), null);
    assert.equal(safeSocialUrl(""), null);
    assert.equal(safeSocialUrl(null), null);
    assert.equal(safeSocialUrl(42), null);
  });

  it("admits http and https", () => {
    assert.ok(safeSocialUrl("https://linkedin.com/in/someone"));
    assert.ok(safeSocialUrl("http://example.com"));
  });

  it("drops an unsafe link rather than the whole list", () => {
    const links = parseSocialLinks([
      { platform: "LinkedIn", url: "https://linkedin.com/in/a" },
      { platform: "Bad", url: "javascript:alert(1)" },
      { platform: "GitHub", url: "https://github.com/a" },
    ]);
    assert.equal(links.length, 2);
    assert.ok(!links.some((link) => link.url.startsWith("javascript:")));
  });
});

describe("parsing what the column holds", () => {
  it("reads JSON text, an array, or nothing", () => {
    assert.deepEqual(parseQualifications('["MSc","BSc"]'), ["MSc", "BSc"]);
    assert.deepEqual(parseQualifications(["MSc"]), ["MSc"]);
    assert.deepEqual(parseQualifications(null), []);
    assert.deepEqual(parseQualifications(undefined), []);
  });

  it("treats non-JSON text as empty rather than throwing", () => {
    // A column holding something this app did not write is a column to ignore,
    // not a reason to 500 a public page.
    assert.deepEqual(parseQualifications("{not json"), []);
    assert.deepEqual(parseSkills("garbage"), []);
    assert.deepEqual(parseSocialLinks("<html>"), []);
  });

  it("ignores a JSON value that is not an array", () => {
    assert.deepEqual(parseQualifications('{"a":1}'), []);
    assert.deepEqual(parseSkills('"a string"'), []);
  });

  it("trims, collapses whitespace and de-duplicates", () => {
    assert.deepEqual(parseQualifications(["  MSc   Maths ", "MSc Maths", "BSc"]), [
      "MSc Maths",
      "BSc",
    ]);
  });

  it("caps each list so one profile cannot flood a page", () => {
    assert.equal(parseQualifications(Array.from({ length: 60 }, (_, i) => `q${i}`)).length, 20);
    assert.equal(
      parseSkills(Array.from({ length: 60 }, (_, i) => ({ name: `s${i}`, proficiency: "expert" })))
        .length,
      20,
    );
    assert.equal(
      parseSocialLinks(
        Array.from({ length: 30 }, (_, i) => ({ platform: "x", url: `https://e.com/${i}` })),
      ).length,
      8,
    );
  });
});

describe("skills", () => {
  it("keeps a recognised proficiency, case-insensitively", () => {
    assert.deepEqual(parseSkills([{ name: "Python", proficiency: "EXPERT" }]), [
      { name: "Python", proficiency: "expert" },
    ]);
  });

  it("defaults an unrecognised level rather than dropping the skill", () => {
    // The skill is the fact; the bar is decoration.
    assert.deepEqual(parseSkills([{ name: "Python", proficiency: "wizard" }]), [
      { name: "Python", proficiency: "moderate" },
    ]);
    assert.deepEqual(parseSkills([{ name: "Python" }]), [
      { name: "Python", proficiency: "moderate" },
    ]);
  });

  it("drops an entry with no name", () => {
    assert.deepEqual(parseSkills([{ proficiency: "expert" }, { name: "   " }]), []);
  });
});

describe("round trip", () => {
  it("serialises through the same sanitiser it parses with", () => {
    // A value that could never be read back must never be written.
    const out = serializeInstructorProfile({
      qualifications: ["  MSc  ", "MSc"],
      skills: [{ name: "Go", proficiency: "strong" }],
      socialLinks: [
        { platform: "x", url: "javascript:alert(1)" },
        { platform: "GitHub", url: "https://github.com/a" },
      ],
    });

    assert.deepEqual(JSON.parse(out.qualifications!), ["MSc"]);
    assert.deepEqual(JSON.parse(out.skills!), [{ name: "Go", proficiency: "strong" }]);
    assert.deepEqual(JSON.parse(out.socialLinks!), [
      { platform: "GitHub", url: "https://github.com/a" },
    ]);
  });

  it("only touches the fields it was given", () => {
    const out = serializeInstructorProfile({ qualifications: ["A"] });
    assert.ok("qualifications" in out);
    assert.ok(!("skills" in out));
    assert.ok(!("socialLinks" in out));
  });

  it("parses a whole row", () => {
    const profile = parseInstructorProfile({
      qualifications: '["MSc"]',
      skills: '[{"name":"Go","proficiency":"expert"}]',
      socialLinks: '[{"platform":"GitHub","url":"https://github.com/a"}]',
    });
    assert.equal(profile.qualifications.length, 1);
    assert.equal(profile.skills[0]?.proficiency, "expert");
    assert.equal(profile.socialLinks[0]?.platform, "GitHub");
  });
});

describe("socialLabel", () => {
  it("recognises the common platforms however they were typed", () => {
    assert.equal(socialLabel({ platform: "linkedin", url: "https://a.com" }), "LinkedIn");
    assert.equal(socialLabel({ platform: "My Twitter", url: "https://a.com" }), "X");
    assert.equal(socialLabel({ platform: "GitHub profile", url: "https://a.com" }), "GitHub");
  });

  it("falls back to the host so an unknown link still says where it goes", () => {
    assert.equal(socialLabel({ platform: "", url: "https://www.example.com/x" }), "example.com");
  });
});
