// Reads the English pages and the saved translations. The translations of a
// page are in <language>/texts/<page>.json, as { English: translation }.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { languages, MENU } from "./languages.mjs";
import { splitPage } from "./page.mjs";

// The home page is also served at /overview/.
const HOME = "[page].md";
const HOME_PATHS = ["index.md", "overview/index.md"];

// englishPages returns the pages in git, so local notes are never translated.
export function englishPages() {
  const others = ["i18n", ...Object.keys(languages)];
  return execFileSync("git", ["ls-files", "-z", "*.md"], { encoding: "utf8" })
    .split("\0")
    .filter((file) => file && file !== "README.md" && !others.includes(file.split("/")[0]) && fs.existsSync(file))
    .map((file) => {
      const source = fs.readFileSync(file, "utf8");
      return {
        name: file === HOME ? "index" : file.replace(/\.md$/, ""),
        paths: file === HOME ? HOME_PATHS : [file],
        source,
        texts: splitPage(source),
      };
    });
}

const textsDir = (code) => path.join("i18n", code, "texts");
const textsFile = (code, name) => path.join(textsDir(code), `${name}.json`);

// A long text means the same on every page, so its translation is shared. A
// short one, such as "Overview" or "Open", depends on where it is.
export const isShared = (text) => text.length >= 30;

export class Translations {
  #code;
  #pages = new Map();
  #anywhere = new Map();

  constructor(code) {
    this.#code = code;
    const dir = textsDir(code);
    if (!fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir, { recursive: true }).sort()) {
      if (!file.endsWith(".json")) continue;
      const entries = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      this.#set(file.replace(/\.json$/, "").replaceAll(path.sep, "/"), entries);
    }
  }

  #set(name, entries) {
    this.#pages.set(name, entries);
    for (const [english, translation] of Object.entries(entries)) {
      if (isShared(english) && !this.#anywhere.has(english)) this.#anywhere.set(english, translation);
    }
  }

  // get returns the translation of a text on a page, which can be saved with
  // another page. A heading that is also a label of the menu reads the same.
  get(name, english, kind) {
    return (
      this.#pages.get(name)?.[english] ??
      (kind === "heading" ? this.#pages.get(MENU)?.[english] : undefined) ??
      this.#anywhere.get(english)
    );
  }

  // entries returns what is saved for a page, which can be from before the
  // page changed.
  entries(name) {
    return this.#pages.get(name) ?? {};
  }

  // save stores the translations of a page in its order, and drops those that
  // the page no longer has.
  save(name, englishTexts, added = new Map()) {
    const entries = {};
    for (const english of englishTexts) {
      const translation = added.get(english) ?? this.get(name, english);
      if (translation !== undefined) entries[english] = translation;
    }
    this.#write(name, entries);
  }

  // drop forgets the translations of some texts of a page.
  drop(name, englishTexts) {
    const entries = { ...this.entries(name) };
    for (const english of englishTexts) delete entries[english];
    this.#write(name, entries);
  }

  // prune deletes what is saved for pages that no longer exist.
  prune(names) {
    for (const name of this.#pages.keys()) {
      if (!names.has(name)) fs.rmSync(textsFile(this.#code, name));
    }
  }

  // The file is replaced in one step, because a build can read it meanwhile.
  #write(name, entries) {
    this.#set(name, entries);
    const file = textsFile(this.#code, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(entries, null, 2)}\n`);
    fs.renameSync(`${file}.tmp`, file);
  }
}
