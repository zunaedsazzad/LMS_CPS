import * as React from "react";

/**
 * A small Markdown subset, compiled to React elements.
 *
 * ⚠️ **This never produces an HTML string, and `dangerouslySetInnerHTML` is
 * never used.** Markup in the source is escaped by React on the way out, so a
 * `<script>` an author types is text on the page and nothing else. That is the
 * whole reason this exists rather than a `dangerouslySetInnerHTML` of some
 * markdown-to-HTML library: the codebase's standing rule (see
 * `components/courses/tabs/about-tab.tsx`) is that author-supplied strings are
 * never rendered as markup, and lesson bodies are written by Content Managers
 * and Instructors, not by us.
 *
 * The grammar is deliberately small — headings, emphasis, code, links, lists,
 * quotes, rules. Anything it does not recognise falls through as plain text, so
 * the failure mode is prose that looks a bit literal, never markup and never a
 * blank screen.
 *
 * Supported:
 *   # H1 … ###### H6      **bold**  *italic*  _italic_  `code`
 *   [label](https://…)    - item / * item / 1. item
 *   > quote               ```fenced code```        --- rule
 */

/**
 * Where a link may point.
 *
 * `javascript:` and `data:` are the ones that matter — an author who could
 * write either would have a script-execution primitive in a field every
 * instructor can edit. Root-relative paths are allowed so a lesson can link to
 * another page on this site; a bare `//host` is not, because it is
 * protocol-relative and leaves the site.
 */
const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (!href) return null;
  if (href.startsWith("//")) return null;
  if (href.startsWith("/")) return href;

  try {
    // The base only matters for the relative case, which is already handled
    // above — anything reaching here must carry its own protocol.
    const parsed = new URL(href);
    return SAFE_PROTOCOLS.has(parsed.protocol) ? href : null;
  } catch {
    return null;
  }
}

/**
 * One pass over a line of text, in precedence order.
 *
 * Code first, so backticks win over the emphasis markers inside them; then
 * links; then bold before italic, because `**` would otherwise match as two
 * italic runs.
 */
const INLINE = /`([^`]+)`|\[([^\]]*)\]\(([^)\s]+)\)|(\*\*|__)(.+?)\4|(\*|_)(.+?)\6/;

function renderInline(text: string, key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let rest = text;
  let index = 0;

  while (rest) {
    const match = INLINE.exec(rest);
    if (!match || match.index === undefined) break;

    if (match.index > 0) out.push(rest.slice(0, match.index));
    const id = `${key}-${index}`;
    index += 1;

    const [, code, linkLabel, linkHref, , strong, , emphasis] = match;

    if (code !== undefined) {
      out.push(
        <code key={id} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">
          {code}
        </code>,
      );
    } else if (linkHref !== undefined) {
      const href = safeHref(linkHref);
      const label = linkLabel || linkHref;
      out.push(
        href ? (
          <a
            key={id}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2 hover:no-underline"
          >
            {label}
          </a>
        ) : (
          // A refused protocol is shown as the text the author typed rather
          // than silently dropped — they can see what happened and fix it.
          <span key={id}>{label}</span>
        ),
      );
    } else if (strong !== undefined) {
      out.push(
        <strong key={id} className="font-semibold">
          {renderInline(strong, id)}
        </strong>,
      );
    } else if (emphasis !== undefined) {
      out.push(<em key={id}>{renderInline(emphasis, id)}</em>);
    }

    rest = rest.slice(match.index + match[0].length);
  }

  if (rest) out.push(rest);
  return out;
}

/**
 * Paragraph text, with single newlines kept as line breaks.
 *
 * Standard Markdown collapses them, but this field replaces what was a plain
 * textarea: most authors will type prose and press Enter, and having those
 * breaks silently vanish reads as the editor eating their work.
 */
function renderParagraphText(text: string, key: string): React.ReactNode[] {
  return text.split("\n").flatMap((line, index) => {
    const rendered = renderInline(line, `${key}-l${index}`);
    return index === 0 ? rendered : [<br key={`${key}-br${index}`} />, ...rendered];
  });
}

const HEADING_CLASS: Record<number, string> = {
  1: "mt-6 mb-3 text-2xl font-semibold tracking-tight first:mt-0",
  2: "mt-6 mb-2.5 text-xl font-semibold tracking-tight first:mt-0",
  3: "mt-5 mb-2 text-lg font-semibold first:mt-0",
  4: "mt-4 mb-2 text-base font-semibold first:mt-0",
  5: "mt-4 mb-1.5 text-sm font-semibold first:mt-0",
  6: "mt-4 mb-1.5 text-sm font-semibold text-text-subtle first:mt-0",
};

const BULLET = /^\s{0,3}[-*+]\s+(.*)$/;
const ORDERED = /^\s{0,3}\d+[.)]\s+(.*)$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s{0,3}```/;

export function renderMarkdown(source: string | null | undefined): React.ReactNode {
  if (!source?.trim()) return null;

  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let cursor = 0;

  const key = () => `b${blocks.length}`;

  while (cursor < lines.length) {
    const line = lines[cursor] ?? "";

    if (!line.trim()) {
      cursor += 1;
      continue;
    }

    // Fenced code. Everything inside is verbatim — no inline pass, which is
    // the point of a fence.
    if (FENCE.test(line)) {
      const body: string[] = [];
      cursor += 1;
      while (cursor < lines.length && !FENCE.test(lines[cursor] ?? "")) {
        body.push(lines[cursor] ?? "");
        cursor += 1;
      }
      // An unterminated fence runs to the end of the document rather than
      // discarding what follows.
      cursor += 1;
      blocks.push(
        <pre
          key={key()}
          className="my-4 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-sm"
        >
          <code className="font-mono">{body.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    if (RULE.test(line)) {
      blocks.push(<hr key={key()} className="my-6 border-border" />);
      cursor += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const level = (heading[1] ?? "#").length;
      const Tag = `h${level}` as "h1";
      blocks.push(
        <Tag key={key()} className={HEADING_CLASS[level]}>
          {renderInline(heading[2] ?? "", key())}
        </Tag>,
      );
      cursor += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (cursor < lines.length && QUOTE.test(lines[cursor] ?? "")) {
        body.push(QUOTE.exec(lines[cursor] ?? "")?.[1] ?? "");
        cursor += 1;
      }
      blocks.push(
        <blockquote
          key={key()}
          className="my-4 border-l-2 border-primary/40 pl-4 text-text-subtle italic"
        >
          {renderParagraphText(body.join("\n"), key())}
        </blockquote>,
      );
      continue;
    }

    const isBullet = BULLET.test(line);
    const isOrdered = !isBullet && ORDERED.test(line);
    if (isBullet || isOrdered) {
      const pattern = isBullet ? BULLET : ORDERED;
      const items: string[] = [];
      while (cursor < lines.length && pattern.test(lines[cursor] ?? "")) {
        items.push(pattern.exec(lines[cursor] ?? "")?.[1] ?? "");
        cursor += 1;
      }
      const Tag = isBullet ? "ul" : "ol";
      blocks.push(
        <Tag
          key={key()}
          className={
            isBullet
              ? "my-3 list-disc space-y-1 pl-5 marker:text-text-subtle"
              : "my-3 list-decimal space-y-1 pl-5 marker:text-text-subtle"
          }
        >
          {items.map((item, index) => (
            <li key={index}>{renderInline(item, `${key()}-i${index}`)}</li>
          ))}
        </Tag>,
      );
      continue;
    }

    // A paragraph runs until a blank line or the start of another block.
    const body: string[] = [];
    while (cursor < lines.length) {
      const next = lines[cursor] ?? "";
      if (
        !next.trim() ||
        FENCE.test(next) ||
        RULE.test(next) ||
        HEADING.test(next) ||
        QUOTE.test(next) ||
        BULLET.test(next) ||
        ORDERED.test(next)
      ) {
        break;
      }
      body.push(next);
      cursor += 1;
    }
    blocks.push(
      <p key={key()} className="my-3 leading-relaxed first:mt-0 last:mb-0">
        {renderParagraphText(body.join("\n"), key())}
      </p>,
    );
  }

  return blocks;
}
