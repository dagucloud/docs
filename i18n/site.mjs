// What .vitepress/config.js needs for the languages. It must not import
// page.mjs: VitePress keeps one Markdown renderer per process, so the one that
// splits the pages would also render the site.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { languages, MENU } from "./languages.mjs";

// writeLanguages writes the pages of every language.
export function writeLanguages() {
  execFileSync(process.execPath, ["i18n/build.mjs"], { stdio: ["ignore", "ignore", "inherit"] });
}

// localMenu returns the tabs and side menus of the English site in a language.
export function localMenu(code, { nav, sidebar }) {
  const file = path.join("i18n", code, "texts", `${MENU}.json`);
  const labels = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const local = (item) => ({
    ...item,
    text: labels[item.text] ?? item.text,
    ...(item.link?.startsWith("/") && { link: `/${code}${item.link}` }),
    ...(item.items && { items: item.items.map(local) }),
  });
  const { ownTab } = languages[code];
  return {
    nav: [
      ...nav.map((tab) => ({
        ...local(tab),
        // The pages of the own tab are in no other tab.
        activeMatch: `^(?!${ownTab?.link ?? " "})(?:${tab.activeMatch.replaceAll("^/", `^/${code}/`)})`,
      })),
      ...(ownTab ? [{ text: ownTab.text, link: ownTab.link, activeMatch: `^${ownTab.link}` }] : []),
    ],
    sidebar: {
      ...(ownTab && { [ownTab.link]: [{ text: ownTab.text, items: ownTab.items }] }),
      ...Object.fromEntries(
        Object.entries(sidebar).map(([key, menu]) => [`/${code}${key}`, menu.map(local)])
      ),
    },
  };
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
