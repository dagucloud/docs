import assert from "node:assert/strict";
import test from "node:test";
import { problemsOf } from "../i18n/check.mjs";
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
  for (const [name, translation] of Object.entries(mistakes)) {
    assert.notDeepEqual(problemsOf("ja", english, translation), [], name);
  }
});
