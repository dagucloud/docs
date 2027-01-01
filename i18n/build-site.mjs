// Builds the site of one language for buildSites in site.mjs.
//
//   DOCS_LANGUAGE=ja node i18n/build-site.mjs <output directory> <temporary directory>
import path from "node:path";
import { build } from "vitepress";

const [outDir, tempDir] = process.argv.slice(2);
await build(".", {
  outDir,
  onAfterConfigResolve(config) {
    // Builds that run at the same time must not share this directory.
    config.tempDir = path.resolve(tempDir);
    config.pages = config.pages.filter((page) => page.startsWith(`${process.env.DOCS_LANGUAGE}/`));
  },
});
