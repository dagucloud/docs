// Writes the pages of a language to /<language>/. That directory is generated:
// it is the English pages with the saved translations in them, plus the pages
// of <language>/pages, which exist only in that language. A text without a
// translation stays in English.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { replaceLinks } from "../.vitepress/markdownPages.js";
import { liveLanguages } from "./languages.mjs";
import { buildPage, isTranslatable } from "./page.mjs";
import { englishPages, Translations } from "./store.mjs";

export function buildLanguage(code) {
  const pages = englishPages();
  const translations = new Translations(code);
  const known = new Set(pages.flatMap((page) => page.paths));
  const files = new Map();

  for (const page of pages) {
    const built = buildPage(page.source, page.texts, (text, kind) =>
      isTranslatable(text) ? translations.get(page.name, text, kind) : undefined
    );
    const content = replaceLinks(built, (link) => localLink(code, known, link));
    for (const file of page.paths) files.set(file, content);
  }

  const own = path.join("i18n", code, "pages");
  for (const file of filesIn(own)) {
    files.set(file, fs.readFileSync(path.join(own, file), "utf8"));
  }

  for (const file of filesIn(code)) {
    if (!files.has(file)) fs.rmSync(path.join(code, file));
  }
  for (const [file, content] of files) {
    const target = path.join(code, file);
    if (fs.existsSync(target) && fs.readFileSync(target, "utf8") === content) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

function filesIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true })
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.replaceAll(path.sep, "/"));
}

// A link to an English page becomes a link to the same page in the language.
function localLink(code, known, link) {
  const [, route, rest] = link.match(/^\/([^?#]*)(.*)$/) ?? [];
  if (route === undefined) return link;
  const name = route.replace(/\/$/, "");
  const page = [`${name}.md`, path.posix.join(name, "index.md")].some((file) => known.has(file));
  return page ? `/${code}/${route}${rest}` : link;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  Object.keys(liveLanguages).forEach(buildLanguage);
}
