# Translations

Write the docs in English only. Every other language is made from the English pages, with the same menu, pages, and anchors.

```sh
node i18n/translate.mjs ja            # translate what is new or changed
node i18n/translate.mjs ja --status   # only count it
node i18n/verify.mjs ja               # compile every page, as the site build does
```

How it works:

1. `page.mjs` splits an English page into texts. Code, tables, links, and anchors stay out of them.
2. `translate.mjs` sends the texts without a saved translation to Codex. It sends texts, never files, so a model cannot break a page.
3. `check.mjs` checks each answer: code, links, bold, numbers, terms, and UI names. A wrong one is asked for again once, and then stays in English and is listed at the end.
4. The answers are saved in `<language>/texts/`, by page.
5. `build.mjs` writes the pages to `/<language>/` when the site is built. That directory is not in git. A text without a translation shows in English.
6. `site.mjs` builds each language on its own after the English site, to save memory, and puts the results together.

Once a day, a Dagu workflow does this for every live language and pushes the result.

To add a language, put it in `languages.mjs`, write its `rules.md` and `terms.json`, and translate it. Set `live: true` when it is done. Until then it is not on the site.

To change a translation by hand, edit it in `<language>/texts/`. It stays until the English text changes.

| File | Purpose |
| --- | --- |
| `languages.mjs` | The languages, with the labels of the site and the style checks |
| `<language>/rules.md` | Style, terms, and examples that the model gets |
| `<language>/terms.json` | Words that must be translated one way. A list allows several |
| `<language>/pages/` | Pages that exist only in this language |
