/**
 * Deterministic, purely mechanical fitting of model-written labels and sentences, so a slip such as
 * a name with a trailing period, or a purpose with one sentence too many, is repaired in code
 * instead of costing a whole model attempt. Every rule is about shape (whitespace, quotes,
 * separators, whole sentences), never about which words to keep, so it works the same in every
 * language and never changes what the text says. Anything more is the model's to rewrite: the
 * helpers return null and the caller asks for just that field.
 */

const OPENING_MARKS = "\"'`*_“‘«";
const CLOSING_MARKS = "\"'`*_”’»";
// Direction marks and embeddings a model may copy from right-to-left text; they hide stops and quotes.
const BIDI_FORMAT_CHARACTERS = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/gu;
const TRAILING_LABEL_PUNCTUATION = /[\s.,:;!?…·\-–—/&|]+$/u;
// Separators after which a label only adds detail, so the part before them is a whole label.
const PART_SEPARATORS = [" — ", " – ", " - ", ": ", " (", " | "];
// A stop ends a sentence only when what follows does not go on in lower case ("e.g. carts") and it
// does not close a one-letter token ("U.S. Postal", "J. Smith"), which reads as an abbreviation.
const SENTENCE_END = /(?<!(?:^|[\s(.])\p{L})[.!?…](?:["'”’)\]]*)(?=\s+(?!\p{Ll})|$)/gu;

/** Direction marks removed and whitespace collapsed to single spaces and trimmed. */
export function collapseWhitespace(text: string): string {
  return text.replace(BIDI_FORMAT_CHARACTERS, "").replace(/\s+/gu, " ").trim();
}

/** Quotes or emphasis around the whole label, never a lone mark that belongs to a word ("Users'", "א'"). */
function unwrap(label: string): string {
  let text = label;
  while (text.length > 2 && OPENING_MARKS.includes(text[0]!) && CLOSING_MARKS.includes(text[text.length - 1]!)) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

/** A label as a model meant it: one line, no wrapping quotes or emphasis, no trailing punctuation. */
export function tidyLabel(text: string): string {
  let label = collapseWhitespace(text);
  for (let previous = ""; previous !== label; ) {
    previous = label;
    label = unwrap(label).replace(TRAILING_LABEL_PUNCTUATION, "").trim();
  }
  return label;
}

export interface FitLabelOptions {
  min: number;
  max: number;
  maxWords?: number;
  /** The model's own short forms of the same label (e.g. its id in words), tried after the label's head. */
  alternatives?: string[];
}

/**
 * Fits a label into `min..max` characters (and `maxWords`) without dropping a word of a phrase.
 * Candidates, in order: the label itself; the label up to a closing bracket ("Integrations (CLI,
 * HTTP) that run ..." -> "Integrations (CLI, HTTP)"); its head before a separator ("Orders —
 * placing and paying" -> "Orders"); the alternatives. The first that fits wins; null when none does.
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
    const close = separator === " (" ? label.indexOf(")", at) : -1;
    if (close > at) candidates.push(tidyLabel(label.slice(0, close + 1)));
    const head = tidyLabel(label.slice(0, at));
    if (head.length >= Math.max(min, 4)) candidates.push(head);
  }
  candidates.push(...(options.alternatives ?? []).map(tidyLabel));
  return candidates.find(fits) ?? null;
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

/**
 * Fits prose into `min..max` characters by keeping whole leading sentences. A sentence is never cut,
 * not even at a comma, since the words after it may be a condition that changes what it says. Null
 * when the text is too short or its first sentence alone is too long.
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
  return kept.length >= min ? kept : null;
}
