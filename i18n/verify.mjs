// Compiles pages with the settings of the site, as its build does. A page that
// does not compile would stop the build of the whole site.
//
//   node i18n/verify.mjs ja
import fs from "node:fs";
import path from "node:path";
import { createMarkdownRenderer } from "vitepress";
import { compileTemplate, parse } from "vue/compiler-sfc";
import site from "../.vitepress/config.js";

const code = process.argv[2];
const markdown = await createMarkdownRenderer(process.cwd(), site.markdown, "/");
const files = fs.readdirSync(code, { recursive: true }).filter((file) => file.endsWith(".md"));

const broken = [];
for (const file of files) {
  const relativePath = path.posix.join(code, file.replaceAll(path.sep, "/"));
  const source = fs.readFileSync(relativePath, "utf8");
  const html = markdown.render(source, { path: path.resolve(relativePath), relativePath, cleanUrls: true });
  const { descriptor, errors } = parse(`<template><div>${html}</div></template>`, { filename: relativePath });
  const problems = errors.length
    ? errors
    : compileTemplate({ source: descriptor.template.content, filename: relativePath, id: "page" }).errors;
  if (problems.length) broken.push(`${relativePath}: ${problems[0].message ?? problems[0]}`);
}
console.log(`${files.length} pages checked, ${broken.length} do not compile`);
for (const line of broken) console.log(`- ${line}`);
process.exit(broken.length ? 1 : 0);
