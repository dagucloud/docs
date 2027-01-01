// Publishes every page as Markdown at `<page URL>.md`, and an index of the
// pages at /llms.txt, for AI tools that read the docs.
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

// markdownUrl returns the address of the Markdown copy of a page.
export function markdownUrl(siteUrl, pageUrl) {
  const { pathname } = new URL(pageUrl, siteUrl);
  return new URL(
    pathname.endsWith("/") ? `${pathname}index.md` : `${pathname}.md`,
    siteUrl
  ).href;
}

// replaceLinks changes the links of a Markdown page, and leaves its code blocks
// as they are.
export function replaceLinks(body, replace) {
  let fence = "";
  return body
    .split("\n")
    .map((line) => {
      const mark = line.match(/^\s*(?:>\s*)?(`{3,}|~{3,})/)?.[1];
      if (mark && (!fence || mark.startsWith(fence))) {
        fence = fence ? "" : mark;
        return line;
      }
      if (fence) return line;
      return line
        .replace(/\]\(([^)\s]+)/g, (_, link) => `](${replace(link)}`)
        .replace(/\b(href|src)="([^"]+)"/g, (_, name, link) => `${name}="${replace(link)}"`);
    })
    .join("\n");
}

// groups is the content of llms.txt: [{ title, links }], with the links in
// the order of the menu.
export function markdownPages({ siteUrl, title, description, groups }) {
  async function readPage(config, page) {
    const route = config.dynamicRoutes.routes.find((r) => r.path === page);
    const file = path.join(config.srcDir, route?.route ?? page);
    const source = await fs.readFile(file, "utf8");
    const [, meta = "", body] = source.match(
      /^(?:---\r?\n([\s\S]*?)\r?\n---\r?\n)?([\s\S]*)$/
    );
    return { meta, body: body.trim() };
  }

  async function renderPage(config, page) {
    const { meta, body } = await readPage(config, page);
    const url = new URL(
      page.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, ""),
      `${siteUrl}/`
    ).href;
    const header = [meta, `url: ${url}`].filter(Boolean).join("\n");
    return `---\n${header}\n---\n\n${absoluteLinks(config, url, body)}\n`;
  }

  // Links point to the Markdown copies, so a tool can follow them.
  function absoluteLinks(config, url, body) {
    const pages = new Set(config.pages);
    const absolute = (link) => {
      if (/^(#|[a-z][a-z0-9+.-]*:)/i.test(link)) return link;
      const target = new URL(link, url);
      const name = decodeURI(target.pathname).slice(1).replace(/\/$/, "");
      const page = [`${name}.md`, path.posix.join(name, "index.md")].find((p) =>
        pages.has(p)
      );
      if (page) target.pathname = `/${page}`;
      return target.href;
    };

    return replaceLinks(body, absolute);
  }

  async function renderIndex(config) {
    const pages = new Set(config.pages);
    const listed = new Set();
    const sections = [];
    for (const group of groups) {
      const lines = [];
      for (const link of group.links) {
        const url = markdownUrl(siteUrl, link);
        const name = [new URL(url).pathname.slice(1)]
          .flatMap((p) => [p, p.replace(/\.md$/, "/index.md")])
          // The pages of another language are not part of the English build.
          .find((p) => pages.has(p) || existsSync(path.join(config.srcDir, p)));
        if (!name || listed.has(name)) continue;
        listed.add(name);
        const { meta, body } = await readPage(config, name);
        const heading = body.match(/^# (.+)$/m)?.[1].replace(/\s*\{#.*\}$/, "");
        const summary = meta.match(/^description: *["']?(.*?)["']?$/m)?.[1];
        lines.push(
          `- [${heading ?? name}](${siteUrl}/${name})${summary ? `: ${summary}` : ""}`
        );
      }
      if (lines.length) sections.push(`## ${group.title}\n\n${lines.join("\n")}`);
    }
    return [
      `# ${title}`,
      `> ${description}`,
      "Each link is a page of the documentation as Markdown. To read any other page that way, add `.md` to its URL, or `index.md` when the URL ends with a slash.",
      `To write or check workflow YAML, start with the skill for coding tools: https://raw.githubusercontent.com/dagucloud/dagu/main/llms.txt`,
      ...sections,
    ].join("\n\n") + "\n";
  }

  return {
    async buildEnd(config) {
      const write = async (name, text) => {
        const file = path.join(config.outDir, name);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, text);
      };
      await write("llms.txt", await renderIndex(config));
      await Promise.all(
        config.pages.map(async (page) => write(page, await renderPage(config, page)))
      );
    },

    // The same files while developing. VitePress loads pages as scripts from
    // the same paths, so those requests pass through.
    vitePlugin: {
      name: "dagu-markdown-pages",
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const config = server.config.vitepress;
          const url = new URL(req.url, siteUrl);
          const page = decodeURI(url.pathname).slice(1);
          const isIndex = page === "llms.txt";
          if (
            req.headers["sec-fetch-dest"] === "script" ||
            url.search ||
            (!isIndex && !config.pages.includes(page))
          ) {
            return next();
          }
          try {
            const text = await (isIndex ? renderIndex(config) : renderPage(config, page));
            res.setHeader("Content-Type", `text/${isIndex ? "plain" : "markdown"}; charset=utf-8`);
            res.end(text);
          } catch (error) {
            next(error);
          }
        });
      },
    },
  };
}
