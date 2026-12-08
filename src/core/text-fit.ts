/**
 * Deterministic fitting of model-written labels and sentences into length limits, so a slip such as
 * a name a few characters too long is repaired in code instead of costing a whole model attempt.
 * Every rule here is about shape (whitespace, punctuation, word and sentence boundaries), never
 * about which words are allowed, so it works the same in every language. When a text can't be
 * fitted without cutting a word or a sentence in half, the helpers return null and the caller asks
 * the model for just that field.
 */

const WRAPPING_MARKS = /^["'`*_“”‘’«»]+|["'`*_“”‘’«»]+$/gu;
const TRAILING_LABEL_PUNCTUATION = /[\s.,:;!?…·\-–—/&|(]+$/u;
// Separators after which a label only adds detail, so the part before them is a whole label.
const PART_SEPARATORS = [" — ", " – ", " - ", ": ", " (", " | "];
const SENTENCE_END = /[.!?…](?:["'”’)\]]*)(?=\s|$)/gu;
const CLAUSE_SEPARATORS = ["; ", " — ", " – ", ", "];

/** Whitespace collapsed to single spaces and trimmed. */
export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

/** A label as a model meant it: one line, no wrapping quotes or emphasis, no trailing punctuation. */
export function tidyLabel(text: string): string {
  let label = collapseWhitespace(text);
  for (let previous = ""; previous !== label; ) {
    previous = label;
    label = label.replace(WRAPPING_MARKS, "").replace(TRAILING_LABEL_PUNCTUATION, "").trim();
  }
  return balanceParentheses(label);
}

function balanceParentheses(text: string): string {
  const open = text.lastIndexOf("(");
  return open >= 0 && text.indexOf(")", open) < 0 ? text.slice(0, open).replace(TRAILING_LABEL_PUNCTUATION, "").trim() : text;
}

/**
 * A short word that has letter case and is all lowercase reads as a joining word ("and", "of",
 * "to") when it ends a cut label. Scripts without case (Hebrew) never match, so their words are
 * always kept, and upper-case acronyms (UI, API) are kept too.
 */
function isDanglingJoiner(word: string): boolean {
  return word.length <= 3 && word === word.toLowerCase() && word !== word.toUpperCase();
}

function cutAtWordBoundary(text: string, max: number): string | null {
  const words = text.split(" ");
  const kept: string[] = [];
  for (const word of words) {
    if ([...kept, word].join(" ").length > max) break;
    kept.push(word);
  }
  // A phrase that ends at a comma, colon or closing bracket is a whole thought; prefer the last one.
  const minimum = Math.ceil(max / 2);
  for (let at = kept.length - 1; at > 0 && kept.length < words.length; at -= 1) {
    const phrase = kept.slice(0, at + 1).join(" ");
    if (phrase.length < minimum) break;
    if (/[,;:)\]]$/u.test(kept[at]!)) {
      kept.splice(at + 1);
      break;
    }
  }
  while (kept.length > 1 && kept.length < words.length && isDanglingJoiner(kept[kept.length - 1]!)) kept.pop();
  const cut = tidyLabel(kept.join(" "));
  // Keeping less than half of the label would lose what it says; let the model rewrite it.
  return cut.length >= minimum || (kept.length > 0 && kept.length === words.length) ? cut : null;
}

export interface FitLabelOptions {
  min: number;
  max: number;
  maxWords?: number;
  /** Other short forms of the same label, tried in order before cutting words (e.g. a readable id). */
  alternatives?: string[];
  /** A check the caller will judge the label by; the first fitting candidate that passes it wins. */
  prefer?: (label: string) => boolean;
}

/**
 * Fits a label into `min..max` characters (and `maxWords`) without cutting a word. Candidates, in
 * order: the label itself, its head before a separator ("Orders (checkout and refunds)" ->
 * "Orders"), the alternatives, and a cut at the last whole word that keeps most of it. The first
 * that fits and passes `prefer` wins, else the first that fits. Null when none fits.
 */
export function fitLabel(text: string, options: FitLabelOptions): string | null {
  const { min, max } = options;
  const maxWords = options.maxWords ?? Number.POSITIVE_INFINITY;
  const fits = (label: string): boolean =>
    label.length >= min && label.length <= max && label.split(" ").length <= maxWords;
  const label = tidyLabel(text);
  const candidates = [label];
  for (const separator of PART_SEPARATORS) {
    const at = label.indexOf(separator);
    if (at < 0) continue;
    // "Integrations (CLI, HTTP) that run ..." keeps its bracket before it drops it.
    const close = separator === " (" ? label.indexOf(")", at) : -1;
    if (close > at) candidates.push(tidyLabel(label.slice(0, close + 1)));
    const head = tidyLabel(label.slice(0, at));
    if (head.length >= Math.max(min, 4)) candidates.push(head);
  }
  candidates.push(...(options.alternatives ?? []).map(tidyLabel));
  if (label.length >= min) {
    const wordLimited = label.split(" ").slice(0, Number.isFinite(maxWords) ? maxWords : undefined).join(" ");
    const cut = cutAtWordBoundary(wordLimited, max);
    if (cut !== null) candidates.push(cut);
  }
  const fitting = candidates.filter(fits);
  return fitting.find((c) => options.prefer?.(c) ?? true) ?? fitting[0] ?? null;
}

/** "factory-agent-publication" -> "Factory agent publication". */
export function readableId(id: string): string {
  const words = id.split(/[-_.]+/u).filter(Boolean);
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function sentencesOf(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index! + match[0].length;
    sentences.push(text.slice(start, end).trim());
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences.filter(Boolean);
}

/** The text with a sentence ending, in the script's own full stop. */
function endSentence(text: string): string {
  return /[.!?…]["'”’)\]]*$/u.test(text) ? text : `${text}.`;
}

/**
 * Fits prose into `min..max` characters without cutting a sentence in half: whole leading sentences
 * first, then the leading clause of the first sentence closed with a full stop. Null when the text is
 * too short or has no boundary that keeps it within the limit.
 */
export function fitSentences(text: string, min: number, max: number): string | null {
  const prose = collapseWhitespace(text);
  if (prose.length < min) return null;
  if (prose.length <= max) return prose;
  let kept = "";
  for (const sentence of sentencesOf(prose)) {
    const next = kept ? `${kept} ${sentence}` : sentence;
    if (next.length > max) break;
    kept = next;
  }
  if (kept.length >= min) return kept;
  const first = sentencesOf(prose)[0] ?? prose;
  let best = "";
  for (const separator of CLAUSE_SEPARATORS) {
    for (let at = first.indexOf(separator); at >= 0; at = first.indexOf(separator, at + 1)) {
      const clause = endSentence(first.slice(0, at).replace(TRAILING_LABEL_PUNCTUATION, "").trim());
      if (clause.length <= max && clause.length > best.length) best = clause;
    }
  }
  return best.length >= min ? best : null;
}

/** Like `fitSentences`, but when no boundary fits it cuts at the last whole word and marks the cut. */
export function fitSentencesOrTrim(text: string, min: number, max: number): string | null {
  const fitted = fitSentences(text, min, max);
  if (fitted !== null) return fitted;
  const prose = collapseWhitespace(text);
  if (prose.length < min) return null;
  const words = prose.split(" ");
  let kept = "";
  for (const word of words) {
    const next = kept ? `${kept} ${word}` : word;
    if (next.length > max - 1) break;
    kept = next;
  }
  const trimmed = `${kept.replace(TRAILING_LABEL_PUNCTUATION, "").trim()}…`;
  return trimmed.length >= min ? trimmed : null;
}
