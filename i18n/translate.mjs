// Translates what is new or changed in the English docs.
//
//   node i18n/translate.mjs ja                     all pages
//   node i18n/translate.mjs ja --pages ai/,index   the pages in ai/, and the home page
//   node i18n/translate.mjs ja --status            only count
//
// Codex gets the texts, never the files. Each answer is checked. One with a
// problem is asked for again once, and then left in English and reported.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { menuLabels } from "../.vitepress/menu.js";
import { buildLanguage } from "./build.mjs";
import { problemsOf } from "./check.mjs";
import { languages, MENU } from "./languages.mjs";
import { blocksOf, buildPage, isTranslatable } from "./page.mjs";
import { englishPages, isShared, Translations } from "./store.mjs";

const MODEL = "gpt-6-luna";
const EFFORT = "xhigh";
const CALL_TIMEOUT_MS = 15 * 60 * 1000;
const PAUSE_AFTER_ERROR_MS = 30 * 1000;
// Each call costs about 15,000 tokens before any text, so texts go together.
const MAX_TEXTS = 100;
const MAX_CHARS = 9000;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pages: { type: "string", default: "" },
    minutes: { type: "string", default: "60" },
    jobs: { type: "string", default: "4" },
    status: { type: "boolean", default: false },
  },
});
const code = positionals[0];
const language = languages[code];
if (!language) {
  console.error(`Usage: node i18n/translate.mjs <${Object.keys(languages).join("|")}> [--pages a,b] [--minutes 60] [--jobs 4] [--status]`);
  process.exit(2);
}

const { menu } = await import("../.vitepress/config.js");
const wanted = options.pages.split(",").filter(Boolean);
const translations = new Translations(code);
const pages = [
  { name: MENU, title: "Labels of the menu", texts: menuLabels(menu).map((text) => ({ text, kind: "menu" })) },
  ...englishPages().map((page) => ({
    ...page,
    title: page.texts.find((text) => text.kind === "heading")?.text ?? page.name,
  })),
].filter(({ name }) => name === MENU || !wanted.length || wanted.some((page) => (page.endsWith("/") ? name.startsWith(page) : name === page)));

const deadline = Date.now() + Number(options.minutes) * 60 * 1000;
const translated = [];
const failed = [];
let total = 0;
let errorsInARow = 0;
let stopped = "";

// The menu comes first, because headings take their translation from it.
for (const group of [pages.slice(0, 1), pages.slice(1)]) {
  const missing = findMissing(group);
  const queue = makeBatches(missing);
  total += missing.length;
  console.log(
    `${language.name}, ${group[0]?.name === MENU ? "menu" : "pages"}: ${missing.length} texts to translate in ${queue.length} calls`
  );
  if (!options.status) {
    await Promise.all(Array.from({ length: Number(options.jobs) }, () => work(queue)));
  }
}
if (options.status) process.exit(0);

// An answer that changes the structure of its page is not kept.
const broken = pages.filter((page) => page.source && !sameBlocks(page));
for (const page of broken) {
  translations.drop(page.name, translated.filter(({ item }) => item.page === page).map(({ item }) => item.text));
}
if (!wanted.length) translations.prune(new Set(pages.map(({ name }) => name)));
if (language.live) buildLanguage(code);

console.log(`Translated ${translated.length}, left in English ${failed.length}, not reached ${total - translated.length - failed.length}`);
for (const { item, problems } of failed) {
  console.log(`- ${item.page.name}: ${item.text.slice(0, 100)}\n    ${problems.join(" ")}`);
}
for (const page of broken) console.log(`- ${page.name}: its new translations changed the structure of the page and were dropped`);
if (stopped) console.error(stopped);
process.exit(stopped || broken.length ? 1 : 0);

function findMissing(group) {
  const seen = new Set();
  const items = [];
  for (const page of group) {
    const current = new Set(page.texts.map(({ text }) => text));
    const old = Object.entries(translations.entries(page.name)).filter(([english]) => !current.has(english));
    for (const { text, kind } of page.texts) {
      const key = isShared(text) ? text : `${page.name}\n${text}`;
      if (!isTranslatable(text) || seen.has(key) || translations.get(page.name, text, kind) !== undefined) continue;
      seen.add(key);
      items.push({ page, text, kind, before: mostSimilar(text, old) });
    }
  }
  return items;
}

// A changed text keeps the wording of its earlier translation where it can.
function mostSimilar(text, old) {
  const words = new Set(text.toLowerCase().split(/\W+/));
  let best;
  let bestScore = 0.5;
  for (const [english, translation] of old) {
    const others = new Set(english.toLowerCase().split(/\W+/));
    const shared = [...words].filter((word) => others.has(word)).length;
    const score = shared / (words.size + others.size - shared);
    if (score > bestScore) [best, bestScore] = [{ english, translation }, score];
  }
  return best;
}

function makeBatches(items) {
  const batches = [];
  let chars = 0;
  for (const item of items) {
    const batch = batches.at(-1);
    if (!batch || batch.length >= MAX_TEXTS || chars + item.text.length > MAX_CHARS) {
      batches.push([item]);
      chars = item.text.length;
    } else {
      batch.push(item);
      chars += item.text.length;
    }
  }
  return batches;
}

async function work(queue) {
  while (queue.length && !stopped && Date.now() < deadline) {
    const batch = queue.shift();
    try {
      let rest = accept(batch, await ask(batch));
      if (rest.length) {
        rest = accept(rest.map(({ item }) => item), await ask(rest.map(({ item }) => item), rest));
      }
      failed.push(...rest);
      errorsInARow = 0;
    } catch (error) {
      // A short outage passes. A usage limit does not, so this gives up.
      const done = new Set(translated.map(({ item }) => item));
      queue.push(batch.filter((item) => !done.has(item)));
      if (++errorsInARow >= 2 * Number(options.jobs)) stopped = `Stopped: ${error.message}`;
      else await new Promise((resolve) => setTimeout(resolve, PAUSE_AFTER_ERROR_MS));
    }
    for (const page of new Set(batch.map((item) => item.page))) {
      const added = translated.filter(({ item }) => item.page === page).map(({ item, answer }) => [item.text, answer]);
      if (added.length) translations.save(page.name, page.texts.map(({ text }) => text), new Map(added));
    }
    console.log(`${translated.length} of ${total} translated`);
  }
}

// accept keeps the good answers and returns the others with their problems.
function accept(batch, answers) {
  const bad = [];
  batch.forEach((item, index) => {
    const given = answers.get(index + 1);
    let text = given?.text.replace(/\s*\n\s*/g, " ").trim() ?? "";
    // In a list of links, the model can mix up the brackets: (L5]) for (L5).
    text = text.replace(/\((L\d+)\]\)/g, "($1)");
    // A search description shows a backtick as it is.
    if (!item.text.includes("`")) text = text.replaceAll("`", "");
    const answer = language.tidy?.(text) ?? text;
    const problems = problemsOf(code, item.text, answer);
    // The model can skip a text and give the answers after it the wrong ids.
    if (!given || !letters(item.text).startsWith(letters(given.english_start)) || !given.english_start) {
      problems.push("This answer is for the text of another id. Translate the text of this id.");
    }
    if (item.kind === "cell" && /(^|[^\\])\|/.test(answer)) problems.push("Write | as \\| in a table.");
    if (problems.length) bad.push({ item, answer, problems });
    else translated.push({ item, answer });
  });
  return bad;
}

function letters(text) {
  return text.replace(/[^\p{L}\p{N}]/gu, "");
}

function sameBlocks(page) {
  const built = buildPage(page.source, page.texts, (text, kind) =>
    isTranslatable(text) ? translations.get(page.name, text, kind) : undefined
  );
  return blocksOf(built).join() === blocksOf(page.source).join();
}

function makePrompt(batch, rejected) {
  const rules = fs.readFileSync(path.join("i18n", code, "rules.md"), "utf8");
  const texts = batch.map((item, index) => ({
    id: index + 1,
    page: item.page.title,
    kind: item.kind,
    text: item.text,
    ...(item.before && { earlier_english: item.before.english, earlier_translation: item.before.translation }),
    ...(rejected && { rejected_answer: rejected[index].answer, problems: rejected[index].problems }),
  }));
  return `Translate texts of the documentation of Dagu, a workflow engine, from English to ${language.name}.
Do not run commands or open files. Answer with the translation of every id. In "english_start", copy the first 20 characters of the English text of that id, so that no answer gets the id of another text.

# Rules for every language

- Say exactly what the English says. Leave nothing out, and add no explanation.
- Copy these exactly: code in backticks, links such as (L3), HTML tags and {{ }}, numbers, file names, commands, and product names.
- Translate the words inside [ ] of a link, and the words of an image description.
- Keep **bold** and *italic* around the same words.
- Names of buttons, tabs, menus, pages, and fields of the Dagu UI stay in English. They are usually bold, as in "Click **Retry**".
- The texts are in the order of the page, so use the texts around one to understand it. "kind" says where it is: heading, text, cell of a table, meta (title or search description), box (title of a note), or menu. A "menu" is a label in the side menu of this documentation, not of the Dagu UI: translate it like a short page title, and keep only product names in English.
- With "earlier_english" and "earlier_translation", the English has changed a little. Keep the earlier wording for what did not change.
- With "rejected_answer" and "problems", fix those problems.

${rules}
# Texts

${JSON.stringify(texts, null, 1)}
`;
}

async function ask(batch, rejected) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dagu-docs-"));
  try {
    const schema = path.join(dir, "schema.json");
    const answer = path.join(dir, "answer.json");
    const text = { type: "object", additionalProperties: false, required: ["id", "english_start", "text"], properties: { id: { type: "integer" }, english_start: { type: "string" }, text: { type: "string" } } };
    fs.writeFileSync(schema, JSON.stringify({ type: "object", additionalProperties: false, required: ["texts"], properties: { texts: { type: "array", items: text } } }));
    const args = ["exec", "--model", MODEL, "-c", `model_reasoning_effort="${EFFORT}"`, "--sandbox", "read-only", "--cd", dir, "--skip-git-repo-check", "--ephemeral", "--ignore-user-config", "--output-schema", schema, "--output-last-message", answer, "-"];
    const child = spawn("codex", args, { stdio: ["pipe", "ignore", "pipe"], timeout: CALL_TIMEOUT_MS });
    let errors = "";
    child.stderr.on("data", (data) => (errors += data));
    child.stdin.end(makePrompt(batch, rejected));
    const status = await new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
    });
    if (status !== 0) throw new Error(`codex failed: ${errors.trim().split("\n").slice(-3).join(" ")}`);
    const { texts } = JSON.parse(fs.readFileSync(answer, "utf8"));
    return new Map(texts.map((answer) => [answer.id, answer]));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
