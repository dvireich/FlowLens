/**
 * The little markdown an answer may use, read into blocks the panel renders itself: paragraphs,
 * lists, quotes, code, and inline bold, italics and code. Nothing is ever turned into HTML, so
 * anything else (raw tags, images, tables) stays plain text, and links keep only their words.
 */

export type AnswerInline =
  | { kind: "text"; text: string }
  | { kind: "strong"; children: AnswerInline[] }
  | { kind: "em"; children: AnswerInline[] }
  | { kind: "code"; text: string };

export type AnswerBlock =
  | { kind: "paragraph"; inline: AnswerInline[] }
  /** A heading is shown as a bold line: the panel is too small for a hierarchy of titles. */
  | { kind: "heading"; inline: AnswerInline[] }
  | { kind: "list"; ordered: boolean; start: number; items: AnswerInline[][] }
  | { kind: "quote"; inline: AnswerInline[] }
  | { kind: "code"; language: string; text: string };

const FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/;
/** `## Title ##` drops the closing hashes; `### C#` keeps its own (they follow no space). */
const HEADING = /^\s{0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/;
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/;
const NUMBERED = /^\s{0,3}(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const CONTINUATION = /^\s{2,}\S/;

export function parseAnswerMarkdown(text: string): AnswerBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: AnswerBlock[] = [];
  let paragraph: string[] = [];
  const flushParagraph = (): void => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", inline: parseInline(paragraph.join(" ")) });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = FENCE.exec(line);
    if (fence) {
      flushParagraph();
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trim().startsWith(fence[1]!); i++) body.push(lines[i]!);
      blocks.push({ kind: "code", language: fence[2] ?? "", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({ kind: "heading", inline: parseInline(heading[1]!) });
      continue;
    }
    if (QUOTE.test(line)) {
      flushParagraph();
      const quoted: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]!); i++) quoted.push(QUOTE.exec(lines[i]!)![1]!);
      i--;
      blocks.push({ kind: "quote", inline: parseInline(quoted.join(" ")) });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      const items: string[] = [];
      for (; i < lines.length; i++) {
        const current = lines[i]!;
        const item = ordered ? NUMBERED.exec(current) : BULLET.exec(current);
        if (item) items.push(ordered ? item[2]! : item[1]!);
        else if (items.length > 0 && CONTINUATION.test(current)) items[items.length - 1] += ` ${current.trim()}`;
        else break;
      }
      i--;
      blocks.push({
        kind: "list",
        ordered,
        start: numbered ? Number(numbered[1]) : 1,
        items: items.map(parseInline)
      });
      continue;
    }
    paragraph.push(line.trim());
  }
  flushParagraph();
  return blocks;
}

/**
 * `code` (a longer run of backticks may hold a backtick) is read first and set aside, so emphasis
 * never starts or ends inside it. Then **bold** or __bold__, *italic* or _italic_ (not inside
 * snake_case; italics may hold bold), and [words](link). Each span is one line of at most a few
 * hundred characters, so an unclosed marker costs a short look ahead, not a scan of the answer.
 */
const CODE_SPAN = /(`{1,3})(?!`)([^\n]{0,300}?[^`\n])\1(?!`)/g;
/** Where a code span was set aside: a private-use mark around its index. */
const CODE_MARK = /\uE000(\d+)\uE001/g;
const STRONG_STARS = "\\*\\*(?=\\S)((?:[^*\\n]|\\*(?!\\*)){1,300}?)(?<=\\S)\\*\\*";
const STRONG_UNDERS = "__(?=\\S)((?:[^_\\n]|_(?!_)){1,300}?)(?<=\\S)__";
const EM_STAR = "\\*(?![*\\s])((?:[^*\\n]|\\*\\*[^*\\n]{1,300}?\\*\\*){1,300}?)(?<=\\S)\\*(?!\\*)";
const EM_UNDER = "(?<![\\p{L}\\p{N}_])_(?![_\\s])([^_\\n]{1,300}?)(?<=\\S)_(?![\\p{L}\\p{N}_])";
const LINK = "\\[([^\\]\\n]{1,300})\\]\\((?:[^()\\s]|\\([^()\\s]*\\)){0,500}\\)";
const EMPHASIS = new RegExp([STRONG_STARS, STRONG_UNDERS, EM_STAR, EM_UNDER, LINK].join("|"), "gu");

export function parseInline(text: string): AnswerInline[] {
  const codes: string[] = [];
  // The marks are MoleCode's own: any already in the answer are dropped, never read as code.
  const masked = text.replace(/[\uE000\uE001]/g, "").replace(CODE_SPAN, (_all, _ticks: string, code: string) => {
    codes.push(code.trim() || code);
    return `\uE000${codes.length - 1}\uE001`;
  });
  return parseMasked(masked, codes);
}

function parseMasked(text: string, codes: string[]): AnswerInline[] {
  const out: AnswerInline[] = [];
  const pushText = (value: string): void => {
    let last = 0;
    for (const mark of value.matchAll(CODE_MARK)) {
      const code = codes[Number(mark[1])];
      if (code === undefined) continue;
      pushPlain(value.slice(last, mark.index));
      out.push({ kind: "code", text: code });
      last = (mark.index ?? 0) + mark[0].length;
    }
    pushPlain(value.slice(last));
  };
  const pushPlain = (value: string): void => {
    if (!value) return;
    const prev = out[out.length - 1];
    if (prev?.kind === "text") prev.text += value;
    else out.push({ kind: "text", text: value });
  };
  let last = 0;
  for (const match of text.matchAll(EMPHASIS)) {
    const at = match.index ?? 0;
    pushText(text.slice(last, at));
    const [, strongStars, strongUnders, emStar, emUnder, linkText] = match;
    if (strongStars !== undefined || strongUnders !== undefined)
      out.push({ kind: "strong", children: parseMasked((strongStars ?? strongUnders)!, codes) });
    else if (emStar !== undefined || emUnder !== undefined)
      out.push({ kind: "em", children: parseMasked((emStar ?? emUnder)!, codes) });
    else if (linkText !== undefined)
      for (const part of parseMasked(linkText, codes)) {
        if (part.kind === "text") pushPlain(part.text);
        else out.push(part);
      }
    last = at + match[0].length;
  }
  pushText(text.slice(last));
  return out;
}
/** The plain words of some inline content, as read aloud. */
export function inlineText(inline: AnswerInline[]): string {
  return inline
    .map((part) => (part.kind === "text" || part.kind === "code" ? part.text : inlineText(part.children)))
    .join("");
}
