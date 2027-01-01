// Finds mistakes in a translation that a program can see. The page itself
// cannot break, because page.mjs copies everything but the texts.
import fs from "node:fs";
import { languages } from "./languages.mjs";
import { inlineOf, plainOf } from "./page.mjs";

const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|once|twice|both|first|second|third|half|a|an|single|each|another|any|zero|january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
const UI_LABEL =
  /\b(?:select|click|open|choose|press|check|clear|under|from|in|on)\s+(?:the\s+)?\*\*([^*]+)\*\*/gi;

const termsOf = new Map();
function terms(code) {
  if (!termsOf.has(code)) {
    const file = new URL(`./${code}/terms.json`, import.meta.url);
    termsOf.set(code, Object.entries(JSON.parse(fs.readFileSync(file, "utf8"))));
  }
  return termsOf.get(code);
}

// problemsOf returns what is wrong with a translation, as instructions for the
// translator. The list is empty when nothing is.
export function problemsOf(code, english, translation) {
  const language = languages[code];
  const problems = [];
  if (!translation?.trim()) return ["The translation is missing."];

  const want = inlineOf(english);
  const got = inlineOf(translation);
  const lost = difference(want, got);
  // A translation may name the same code twice.
  const added = difference(got, want).filter((tag) => !(tag.startsWith("<code") && want.includes(tag)));
  if (lost.length || added.length) {
    problems.push(
      `Keep the markup of the English. Missing: ${lost.join(" ") || "nothing"}. Not in the English: ${added.join(" ") || "nothing"}.`
    );
  }

  const source = plainOf(english);
  const text = plainOf(translation);
  if (/\*\*|\]\(/.test(text)) {
    problems.push("The bold text or the link does not render. Put no quote or bracket right inside ** **.");
  }

  const digits = (value) => value.replace(/(\d)[,.\u00a0\u202f ](?=\d{3}\b)/g, "$1").match(/\d+/g) ?? [];
  const missing = difference(digits(source), digits(text));
  if (missing.length) problems.push(`These numbers are missing: ${missing.join(", ")}.`);
  if (difference(digits(text), digits(source)).length && !NUMBER_WORDS.test(source)) {
    problems.push("There is a number that the English does not have.");
  }

  const words = source.match(/\b[a-z]{2,}\b/g) ?? [];
  const isList = /^[\w.-]+(, [\w.-]+)+$/.test(source);
  if (words.length >= 4 && !isList && (text === source || !(language.script?.test(text) ?? true))) {
    problems.push(`This is not translated to ${language.name}.`);
  }
  const ratio = text.length / source.length;
  if (source.length > 60 && (ratio < language.length[0] || ratio > language.length[1])) {
    problems.push("The length is far from the English. Say everything it says, and nothing more.");
  }

  const lowerText = lower(text);
  // A label of the UI stays in English, with the terms in it.
  const prose = plainOf(english.replace(/\*\*[^*]+\*\*/g, (bold) => (translation.includes(bold) ? " " : bold)));
  for (const [term, translated] of terms(code)) {
    const used = new RegExp(`\\b${term}(s|es)?\\b`, "i");
    if (!used.test(prose) || [].concat(translated).some((word) => lowerText.includes(lower(word)))) continue;
    const capital = term[0].toUpperCase() + term.slice(1);
    if (!text.includes(capital)) problems.push(`Translate "${term}" with the word of the rules (${[].concat(translated).join(" or ")}).`);
  }
  for (const [, label] of english.matchAll(UI_LABEL)) {
    if (!translation.includes(label)) problems.push(`Keep the name in the UI in English: **${label}**.`);
  }
  for (const [pattern, advice] of language.avoid ?? []) {
    if (pattern.test(text)) problems.push(advice);
  }
  return problems;
}

// The same letter can be written as one character or as two.
const lower = (text) => text.normalize("NFC").toLowerCase();

function difference(all, some) {
  const rest = [...some];
  return all.filter((item) => {
    const at = rest.indexOf(item);
    if (at < 0) return true;
    rest.splice(at, 1);
    return false;
  });
}
