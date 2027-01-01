// What .vitepress/config.js needs for the languages. It must not import
// page.mjs: VitePress keeps one Markdown renderer per process, so the one that
// splits the pages would also render the site.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { languages, MENU } from "./languages.mjs";

// writeLanguages writes the pages of every live language.
export function writeLanguages() {
  execFileSync(process.execPath, ["i18n/build.mjs"], { stdio: ["ignore", "ignore", "inherit"] });
}

// savedLabels returns the translations of the labels of the menu, in order.
export function savedLabels(code, labels) {
  const file = path.join("i18n", code, "texts", `${MENU}.json`);
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  return labels.map((label) => saved[label] ?? null);
}

// Writes the languages again when a page or a translation changes while the
// dev server runs.
export const languageWatcher = {
  name: "dagu-languages",
  configureServer(server) {
    server.watcher.on("change", (file) => {
      const changed = path.relative(process.cwd(), file).replaceAll(path.sep, "/");
      const generated = Object.keys(languages).some((code) => changed.startsWith(`${code}/`));
      const saved = /^i18n\/[a-z-]+\/(texts|pages)\//.test(changed);
      if (!generated && (saved || (changed.endsWith(".md") && !changed.startsWith("i18n/")))) {
        writeLanguages();
      }
    });
  },
};
