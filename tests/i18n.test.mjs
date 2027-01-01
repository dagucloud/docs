import assert from "node:assert/strict";
import test from "node:test";
import { expandMenus } from "../.vitepress/menu.js";
import { problemsOf } from "../i18n/check.mjs";
import { languages } from "../i18n/languages.mjs";
import { blocksOf, buildPage, splitPage } from "../i18n/page.mjs";

const page = `---
title: "Run it"
description: Run a workflow.
---

# Run It

Select **Retry** to run \`dagu start\` again. See [Steps](/steps#retry).

::: tip Before you start
Keep two copies.
:::

| Field | Meaning |
| --- | --- |
| \`limit\` | Up to 3 retries |

\`\`\`yaml
steps: # a comment stays
\`\`\`
`;

test("a translated page keeps the code, links, and anchors", () => {
  const texts = splitPage(page);
  const built = buildPage(page, texts, (text) => text.replace(/[A-Z](?=[a-z])/, "訳$&"));

  assert.match(built, /^# 訳Run It \{#run-it\}$/m);
  assert.match(built, /\[Steps\]\(\/steps#retry\)/);
  assert.match(built, /^::: tip 訳Before you start$/m);
  assert.match(built, /^\| `limit` \| 訳Up to 3 retries \|$/m);
  assert.match(built, /^steps: # a comment stays$/m);
  assert.deepEqual(blocksOf(built), blocksOf(page));
});

test("a text without a translation stays in English", () => {
  const built = buildPage(page, splitPage(page), () => undefined);
  assert.equal(built.replace(" {#run-it}", ""), page);
});

test("mistakes in a translation are found", () => {
  const english = "Select **Retry** to run `dagu start` again, up to 3 times. See [Steps](L1).";
  const good = "**Retry** を選択すると、`dagu start` を最大 3 回まで再実行します。[ステップ](L1)を参照してください。";
  const mistakes = {
    "no answer": "",
    "changed code": good.replace("dagu start", "dagu run"),
    "lost bold": good.replaceAll("**", ""),
    "lost link": good.replace("[ステップ](L1)", "ステップ"),
    "changed number": good.replace("3", "5"),
    "translated UI label": good.replace("Retry", "再試行"),
    "wrong term": good.replace("ステップ", "段階"),
    "not translated": english,
  };

  assert.deepEqual(problemsOf("ja", english, good), []);
  assert.deepEqual(problemsOf("ja", "Open **Add worker** and wait.", "**Add worker** を開いて待ちます。"), []);
  for (const [name, translation] of Object.entries(mistakes)) {
    assert.notDeepEqual(problemsOf("ja", english, translation), [], name);
  }
});

test("each language gets the English menus with its own labels and links", () => {
  const steps = [{ text: "Steps", items: [{ text: "Retry", link: "/steps/retry" }, { text: "Source", link: "https://example.com" }] }];
  const site = expandMenus({
    themeConfig: {
      menu: {
        nav: [{ text: "Steps", link: "/steps/", activeMatch: "^/steps/" }],
        menus: [steps],
        keys: [["/steps/", 0], ["/", 0]],
      },
    },
    locales: { root: {}, ja: { themeConfig: { labels: ["ステップ", "リトライ", null] } } },
  });

  assert.deepEqual(site.themeConfig.sidebar, { "/steps/": steps, "/": steps });
  const { nav, sidebar } = site.locales.ja.themeConfig;
  assert.equal(nav[0].text, "ステップ");
  assert.ok(new RegExp(nav[0].activeMatch).test("/ja/steps/retry"));
  assert.deepEqual(sidebar["/ja/steps/"], [
    { text: "ステップ", items: [{ text: "リトライ", link: "/ja/steps/retry" }, { text: "Source", link: "https://example.com" }] },
  ]);
});

test("spaces go around Latin letters and code, not into code", () => {
  assert.equal(languages.ja.tidy("`12万円`をDaguで読む"), "`12万円` を Dagu で読む");
  assert.equal(languages.zh.tidy("**先**运行。**再看日志。**然后停止。"), "**先**运行。**再看日志。** 然后停止。");
});
