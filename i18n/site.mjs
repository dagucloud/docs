// What .vitepress/config.js needs for the languages. It must not import
// page.mjs: VitePress keeps one Markdown renderer per process, so the one that
// splits the pages would also render the site.
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { languages, liveLanguages, MENU } from "./languages.mjs";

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

// The build machine has 8 GB. The English build still holds about 3 GB, and a
// language needs about 1.8 GB with this limit.
const BUILDS_AT_ONCE = 2;
const BUILD_MEMORY = "--max-old-space-size=1500";

// buildSites builds every live language into the output of the English site.
//
// Each language is a build of its own, because one build of all pages needs
// more memory than the build machine has. So each language is also an app of
// its own, and the theme loads the page anew when the reader changes to
// another one.
export async function buildSites({ outDir }) {
  const hashmap = path.join(outDir, "hashmap.json");
  const sitemap = path.join(outDir, "sitemap.xml");
  const pages = JSON.parse(fs.readFileSync(hashmap, "utf8"));
  const urls = [];

  const buildSite = async (code) => {
    const out = path.join(".vitepress", `.out-${code}`);
    const temp = path.join(".vitepress", `.temp-${code}`);
    await promisify(execFile)(process.execPath, [BUILD_MEMORY, "i18n/build-site.mjs", out, temp], {
      env: { ...process.env, DOCS_LANGUAGE: code },
      maxBuffer: Infinity,
    });
    for (const dir of [code, "assets"]) {
      fs.cpSync(path.join(out, dir), path.join(outDir, dir), { recursive: true });
    }
    Object.assign(pages, JSON.parse(fs.readFileSync(path.join(out, "hashmap.json"), "utf8")));
    urls.push(...fs.readFileSync(path.join(out, "sitemap.xml"), "utf8").match(/<url>.*?<\/url>/gs));
    fs.rmSync(out, { recursive: true });
    console.log(`built ${code}`);
  };

  const queue = Object.keys(liveLanguages);
  await Promise.all(
    Array.from({ length: BUILDS_AT_ONCE }, async () => {
      while (queue.length) await buildSite(queue.shift());
    })
  );

  fs.writeFileSync(hashmap, JSON.stringify(pages));
  fs.writeFileSync(sitemap, fs.readFileSync(sitemap, "utf8").replace("</urlset>", `${urls.join("")}</urlset>`));
}

// withAlternates adds the other languages of each page to the sitemap.
export function withAlternates(items) {
  const codes = Object.keys(liveLanguages);
  const prefix = new RegExp(`^(${codes.join("|")})/`);
  return items.map((item) => {
    const own = liveLanguages[item.url.match(prefix)?.[1]]?.ownTab;
    if (own && `/${item.url}`.startsWith(own.link)) return item;
    const page = item.url.replace(prefix, "");
    return {
      ...item,
      links: [{ lang: "en-US", url: page }, ...codes.map((code) => ({ lang: code, url: `${code}/${page}` }))],
    };
  });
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
