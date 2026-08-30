import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  classifyExternalUrl,
  externalFileType,
  isPlayable,
  isSafeExternalUrl,
} from "../src/lib/external-media";

describe("external URLs — what we refuse", () => {
  it("refuses javascript: and data:", () => {
    // These are the ones that matter: an author who could store either would
    // have a script-execution primitive in a field every instructor can edit.
    assert.equal(classifyExternalUrl("javascript:alert(1)"), null);
    assert.equal(classifyExternalUrl("data:text/html,<script>alert(1)</script>"), null);
    assert.equal(isSafeExternalUrl("javascript:alert(1)"), false);
  });

  it("refuses file: and other schemes", () => {
    assert.equal(classifyExternalUrl("file:///etc/passwd"), null);
    assert.equal(classifyExternalUrl("ftp://example.com/x"), null);
  });

  it("refuses a relative path — an external URL must carry its own origin", () => {
    assert.equal(classifyExternalUrl("/uploads/x.mp4"), null);
    assert.equal(classifyExternalUrl("example.com/video"), null);
  });

  it("refuses blanks and nonsense", () => {
    assert.equal(classifyExternalUrl(""), null);
    assert.equal(classifyExternalUrl("   "), null);
    assert.equal(classifyExternalUrl("not a url at all"), null);
  });
});

describe("YouTube", () => {
  const ID = "dQw4w9WgXcQ";

  it("recognises every shape people actually paste", () => {
    for (const url of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s`,
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?t=42`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://m.youtube.com/watch?v=${ID}`,
    ]) {
      const media = classifyExternalUrl(url);
      assert.equal(media?.kind, "youtube", `failed on ${url}`);
      assert.equal(media?.embedUrl, `https://www.youtube-nocookie.com/embed/${ID}`);
    }
  });

  it("embeds through youtube-nocookie", () => {
    // A lesson embedding a video should not set advertising cookies on a
    // learner who never visited YouTube.
    const media = classifyExternalUrl(`https://www.youtube.com/watch?v=${ID}`);
    assert.ok(media?.embedUrl?.startsWith("https://www.youtube-nocookie.com/"));
  });

  it("treats a YouTube page that is not a video as a plain page", () => {
    // A wrong id renders a player that silently plays nothing, so a
    // non-matching path is left as a link rather than guessed at.
    assert.equal(classifyExternalUrl("https://www.youtube.com/@someone")?.kind, "page");
    assert.equal(classifyExternalUrl("https://www.youtube.com/watch?v=short")?.kind, "page");
  });
});

describe("Vimeo", () => {
  it("recognises the plain and player forms", () => {
    assert.equal(classifyExternalUrl("https://vimeo.com/123456789")?.kind, "vimeo");
    assert.equal(classifyExternalUrl("https://player.vimeo.com/video/123456789")?.kind, "vimeo");
    assert.equal(
      classifyExternalUrl("https://vimeo.com/123456789")?.embedUrl,
      "https://player.vimeo.com/video/123456789",
    );
  });

  it("carries the unlisted hash through to the embed", () => {
    // Without it an unlisted video embeds as "private".
    assert.equal(
      classifyExternalUrl("https://vimeo.com/123456789/abcdef123")?.embedUrl,
      "https://player.vimeo.com/video/123456789?h=abcdef123",
    );
  });
});

describe("direct media and plain pages", () => {
  it("recognises a direct video or audio file", () => {
    assert.equal(classifyExternalUrl("https://cdn.example.com/a/lecture.mp4")?.kind, "media");
    assert.equal(classifyExternalUrl("https://cdn.example.com/a/talk.webm")?.kind, "media");
    assert.equal(classifyExternalUrl("https://cdn.example.com/a/audio.mp3")?.kind, "media");
  });

  it("ignores a query string when reading the extension", () => {
    assert.equal(
      classifyExternalUrl("https://cdn.example.com/a/lecture.mp4?token=abc")?.kind,
      "media",
    );
  });

  it("falls back to a plain page for anything else", () => {
    assert.equal(classifyExternalUrl("https://example.com/an-article")?.kind, "page");
    assert.equal(classifyExternalUrl("https://docs.google.com/document/d/xyz")?.kind, "page");
  });

  it("reports the host for the link card", () => {
    assert.equal(classifyExternalUrl("https://www.example.com/x")?.host, "example.com");
  });
});

describe("derived answers", () => {
  it("says which kinds play in place", () => {
    const playable = ["https://youtu.be/dQw4w9WgXcQ", "https://cdn.example.com/x.mp4"];
    for (const url of playable) {
      assert.equal(isPlayable(classifyExternalUrl(url)!), true, url);
    }
    assert.equal(isPlayable(classifyExternalUrl("https://example.com/page")!), false);
  });

  it("files a link under the right library type", () => {
    // The library's eight categories describe files; a web page is not one.
    assert.equal(externalFileType(classifyExternalUrl("https://youtu.be/dQw4w9WgXcQ")!), "video");
    assert.equal(externalFileType(classifyExternalUrl("https://vimeo.com/123456789")!), "video");
    assert.equal(externalFileType(classifyExternalUrl("https://x.example/a.mp4")!), "video");
    assert.equal(externalFileType(classifyExternalUrl("https://x.example/a.mp3")!), "audio");
    assert.equal(externalFileType(classifyExternalUrl("https://example.com/page")!), "others");
  });
});
