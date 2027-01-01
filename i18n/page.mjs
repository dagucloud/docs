// Splits an English page into the texts to translate, and builds a page from
// their translations. Code, tables, links, and anchors are always copied from
// the English page, so a translation cannot change them.
import { createMarkdownRenderer } from "vitepress";

const markdown = await createMarkdownRenderer(process.cwd(), {
  highlight: (code) => code,
});

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;
const BOX_TITLE = /^(\s*:{3,}\s*(?:tip|info|warning|danger|details)\s+)(\S.*)$/;
const HTML_TEXT =
  /<(p|h[1-6]|li|summary|figcaption|a|span)\b[^>]*>((?:(?!<\/?(?:p|div|h[1-6]|ul|li)\b)[\s\S])*?)<\/\1>/g;

// A text is what a translator sees: links are numbered, as in [name](L1), and
// everything else is the Markdown of the page.
function makeText(kind, start, source, extra = {}) {
  const links = [];
  const text = source
    .split("\n")
    .map((line) => line.trim())
    .join(" ")
    .replace(/\]\(([^)]*)\)/g, (_, link) => `](L${links.push(link)})`);
  return { kind, start, end: start + source.length, text, links, ...extra };
}

// splitPage returns the texts of a page in order, with their positions.
export function splitPage(source) {
  const texts = [];
  const add = (...args) => {
    const text = makeText(...args);
    if (isTranslatable(text.text) || text.kind === "heading") texts.push(text);
  };

  const meta = source.match(FRONTMATTER)?.[0] ?? "";
  for (const line of meta.matchAll(/^(?:title|description): *(\S.*)$/gm)) {
    add("meta", line.index + line[0].length - line[1].length, line[1]);
  }

  const body = source.slice(meta.length);
  const lineStarts = [0];
  for (const newline of body.matchAll(/\n/g)) lineStarts.push(newline.index + 1);
  lineStarts.push(body.length);

  let searchFrom = 0;
  let lines = [0, 0];
  let headingId = null;
  let inTable = false;
  for (const token of parse(body)) {
    if (token.map) lines = token.map;
    const blockStart = lineStarts[lines[0]];

    if (token.type === "table_open") inTable = true;
    if (token.type === "table_close") inTable = false;
    if (token.type === "heading_open") headingId = token.attrGet("id");

    if (/^container_\w+_open$/.test(token.type)) {
      const line = body.slice(blockStart, lineStarts[lines[0] + 1] - 1);
      const title = line.match(BOX_TITLE);
      if (title) {
        add("box", meta.length + blockStart + title[1].length, title[2]);
      }
    }

    if (token.type === "html_block") {
      const html = body.slice(blockStart, lineStarts[lines[1]]);
      for (const match of html.matchAll(HTML_TEXT)) {
        const at = match.index + match[0].lastIndexOf(`${match[2]}</${match[1]}>`);
        add("html", meta.length + blockStart + at, match[2]);
      }
    }

    if (token.type !== "inline" || !token.content.trim()) continue;
    const range = locate(body, token.content, Math.max(blockStart, searchFrom));
    if (!range || range.end > lineStarts[lines[1]]) {
      throw new Error(`Cannot find this text in the page: ${token.content}`);
    }
    searchFrom = range.end;
    let text = body.slice(range.start, range.end);
    if (headingId !== null) {
      text = text.replace(/\s*\{#[^}]*\}$/, "");
      add("heading", meta.length + range.start, text, {
        id: headingId,
        end: meta.length + range.end,
      });
      headingId = null;
    } else {
      add(inTable ? "cell" : "text", meta.length + range.start, text);
    }
  }
  return texts;
}

// The parser joins the lines of a paragraph and removes their indentation, so
// the lines are found one by one. In a table it also unescapes "\|".
function locate(body, content, from) {
  let start = -1;
  let end = from;
  for (const line of content.split("\n")) {
    const wanted = line.trim();
    const found = [wanted, wanted.replaceAll("|", "\\|")]
      .map((text) => ({ at: body.indexOf(text, end), length: text.length }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => a.at - b.at)[0];
    if (!found) return null;
    if (start < 0) start = found.at;
    end = found.at + found.length;
  }
  return { start, end };
}

// isTranslatable reports whether a text has words outside code and links.
export function isTranslatable(text) {
  const words = text
    .replace(/`[^`]*`/g, "")
    .replace(/\]\(L\d+\)/g, "]")
    .replace(/<[^>]+>/g, "");
  return /\p{L}{2,}/u.test(words);
}

// buildPage puts the translations into the page. translate gets a text and its
// kind, and returns the translation, or undefined to keep the English. Headings keep the
// anchors of the English page.
export function buildPage(source, texts, translate) {
  let page = "";
  let at = 0;
  for (const text of texts) {
    const translation = translate(text.text, text.kind);
    page += source.slice(at, text.start);
    if (translation === undefined) {
      page += source.slice(text.start, text.start + sourceLength(source, text));
    } else {
      const full = translation.replace(/\]\(L(\d+)\)/g, (_, n) => `](${text.links[n - 1]})`);
      page += text.kind === "meta" ? JSON.stringify(full) : full;
    }
    if (text.kind === "heading") page += ` {#${text.id}}`;
    at = text.end;
  }
  return page + source.slice(at);
}

function sourceLength(source, text) {
  const original = source.slice(text.start, text.end);
  return text.kind === "heading"
    ? original.replace(/\s*\{#[^}]*\}$/, "").length
    : original.length;
}

// blocksOf returns the block tags of a page in order. A page and its
// translation have the same ones.
export function blocksOf(source) {
  const html = markdown.render(source.replace(FRONTMATTER, ""), environment());
  const inline = /^<\/?(a|strong|em|code|img|br|span|kbd|sub|sup|s|del)\b/;
  return (html.match(/<[^>]+>/g) ?? [])
    .map((tag) => tag.replace(/ (id|for|name)="(tab|group)-[^"]*"/g, ""))
    .filter((tag) => !inline.test(tag));
}

// inlineOf returns the inline tags and the code of a text, sorted, because a
// translation can change their order.
export function inlineOf(text) {
  const html = markdown.renderInline(text, environment());
  const code = html.match(/<code[^>]*>[\s\S]*?<\/code>/g) ?? [];
  const tags = html.match(/<[a-z][^>]*>/g) ?? [];
  const values = text.match(/\{\{[^}]*\}\}/g) ?? [];
  return [...code, ...tags.map((tag) => tag.replace(/ (alt|title)="[^"]*"/g, "")), ...values].sort();
}

// plainOf returns the words that a reader sees, without code.
export function plainOf(text) {
  return markdown
    .renderInline(text, environment())
    .replace(/<code[^>]*>[\s\S]*?<\/code>/g, " ")
    .replace(/<[^>]+>/g, "");
}

function parse(body) {
  return markdown.parse(body, environment());
}

function environment() {
  return { path: `${process.cwd()}/page.md`, relativePath: "page.md", cleanUrls: true };
}
