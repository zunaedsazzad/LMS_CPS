import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { renderToStaticMarkup } from "react-dom/server";

import { renderMarkdown, safeHref } from "../src/lib/markdown";

/** The rendered output as HTML, so escaping is visible in the assertion. */
function html(source: string): string {
  return renderToStaticMarkup(renderMarkdown(source) as never);
}

describe("markdown — escaping is the point", () => {
  it("renders a script tag as visible text, never as markup", () => {
    // ⚠️ The regression this whole module exists to prevent. Lesson bodies are
    // written by Content Managers and Instructors; if this ever fails, every
    // one of them has a stored-XSS primitive.
    const out = html("<script>alert(1)</script>");
    assert.ok(!out.includes("<script>"), "a raw <script> tag reached the output");
    assert.ok(out.includes("&lt;script&gt;"), "the tag should be escaped and shown");
  });

  it("escapes an img with an onerror handler", () => {
    const out = html('Look: <img src=x onerror="alert(1)">');
    assert.ok(!out.includes("<img"), "a raw <img> tag reached the output");
    assert.ok(out.includes("&lt;img"));
  });

  it("refuses a javascript: link and shows the label instead", () => {
    const out = html("[click me](javascript:alert(1))");
    assert.ok(!out.includes("<a"), "a refused protocol must not become a link");
    assert.ok(out.includes("click me"));
  });

  it("refuses a data: link", () => {
    const out = html("[x](data:text/html;base64,PHNjcmlwdD4=)");
    assert.ok(!out.includes("<a"));
  });

  it("refuses a protocol-relative link, which leaves the site", () => {
    assert.equal(safeHref("//evil.example/x"), null);
  });

  it("allows http, https, mailto and root-relative", () => {
    assert.equal(safeHref("https://example.com/a"), "https://example.com/a");
    assert.equal(safeHref("http://example.com"), "http://example.com");
    assert.equal(safeHref("mailto:a@b.c"), "mailto:a@b.c");
    assert.equal(safeHref("/courses"), "/courses");
  });

  it("refuses nonsense rather than passing it through", () => {
    assert.equal(safeHref("not a url"), null);
    assert.equal(safeHref(""), null);
    assert.equal(safeHref("   "), null);
  });
});

describe("markdown — blocks", () => {
  it("renders headings at the right level", () => {
    assert.ok(html("# One").includes("<h1"));
    assert.ok(html("### Three").includes("<h3"));
    assert.ok(html("###### Six").includes("<h6"));
  });

  it("does not treat a hash without a space as a heading", () => {
    const out = html("#nothashtag");
    assert.ok(!out.includes("<h1"));
    assert.ok(out.includes("#nothashtag"));
  });

  it("renders bullet and ordered lists", () => {
    const bullets = html("- a\n- b");
    assert.ok(bullets.includes("<ul"));
    assert.equal((bullets.match(/<li/g) ?? []).length, 2);

    const ordered = html("1. a\n2. b\n3. c");
    assert.ok(ordered.includes("<ol"));
    assert.equal((ordered.match(/<li/g) ?? []).length, 3);
  });

  it("renders a fenced block verbatim, with no inline pass", () => {
    // The emphasis markers inside a fence must survive as characters.
    const out = html("```\n**not bold**\n```");
    assert.ok(out.includes("<pre"));
    assert.ok(out.includes("**not bold**"));
    assert.ok(!out.includes("<strong"));
  });

  it("runs an unterminated fence to the end rather than dropping the rest", () => {
    const out = html("```\nstill here");
    assert.ok(out.includes("still here"));
  });

  it("renders blockquotes and rules", () => {
    assert.ok(html("> quoted").includes("<blockquote"));
    assert.ok(html("---").includes("<hr"));
    assert.ok(html("***").includes("<hr"));
  });

  it("keeps single newlines inside a paragraph as line breaks", () => {
    // Most authors will type prose and press Enter. Collapsing those the way
    // strict Markdown does reads as the editor eating their work.
    const out = html("line one\nline two");
    assert.ok(out.includes("<br"));
  });

  it("separates paragraphs on a blank line", () => {
    assert.equal((html("one\n\ntwo").match(/<p/g) ?? []).length, 2);
  });

  it("returns null for empty input", () => {
    assert.equal(renderMarkdown(""), null);
    assert.equal(renderMarkdown("   \n  "), null);
    assert.equal(renderMarkdown(null), null);
    assert.equal(renderMarkdown(undefined), null);
  });
});

describe("markdown — inline", () => {
  it("renders bold, italic and code", () => {
    assert.ok(html("**bold**").includes("<strong"));
    assert.ok(html("__bold__").includes("<strong"));
    assert.ok(html("*italic*").includes("<em"));
    assert.ok(html("_italic_").includes("<em"));
    assert.ok(html("`code`").includes("<code"));
  });

  it("prefers bold over two italics for a double marker", () => {
    const out = html("**x**");
    assert.ok(out.includes("<strong"));
    assert.ok(!out.includes("<em"));
  });

  it("lets code win over emphasis inside it", () => {
    const out = html("`a * b * c`");
    assert.ok(out.includes("<code"));
    assert.ok(!out.includes("<em"));
  });

  it("renders a safe link with noopener", () => {
    const out = html("[docs](https://example.com)");
    assert.ok(out.includes('href="https://example.com"'));
    assert.ok(out.includes("noopener"));
  });

  it("leaves a lone asterisk alone", () => {
    const out = html("2 * 3 = 6");
    assert.ok(!out.includes("<em"));
    assert.ok(out.includes("2 * 3 = 6"));
  });

  it("terminates on adversarial input rather than hanging", () => {
    // A guard against the classic slice-loop bug: every branch must consume at
    // least one character.
    for (const source of ["*".repeat(200), "`".repeat(200), "[".repeat(200), "**a*b**c*"]) {
      assert.ok(typeof html(source) === "string");
    }
  });
});
