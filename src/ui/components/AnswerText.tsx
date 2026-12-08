import { Fragment, useMemo, type ReactNode } from "react";
import { useT } from "../i18n";
import type { AnswerLink, AnswerLinkLookup } from "../answerLinks";
import { inlineText, parseAnswerMarkdown, type AnswerInline } from "../answerMarkdown";
import { TECH_TOKEN_REGEX } from "./BilingualText";
import { HighlightedCodeBlock } from "./HighlightedCode";

export interface AnswerTextProps {
  text: string;
  /** The interface's reading direction: answers are written in the language it shows. */
  dir: "ltr" | "rtl";
  linkFor?: AnswerLinkLookup;
  onLink?: (link: AnswerLink) => void;
}

/**
 * An answer as the panel shows it: its little markdown rendered as real paragraphs, lists and
 * code, every part named the way the map names it turned into a quiet link to that part, and code
 * kept left to right inside right-to-left prose.
 */
export function AnswerText({ text, dir, linkFor, onLink }: AnswerTextProps) {
  const t = useT();
  const blocks = useMemo(() => parseAnswerMarkdown(text), [text]);

  const linkButton = (link: AnswerLink, written: string, key: number | string): ReactNode => (
    <button
      key={key}
      type="button"
      className={`fl-answer-link is-${link.kind}`}
      data-testid="answer-map-link"
      data-link-kind={link.kind}
      title={
        link.kind === "layer"
          ? t("composer.answer.showLayer", { name: link.label })
          : t("composer.answer.openModule", { name: written })
      }
      onClick={() => onLink?.(link)}
    >
      <bdi>{link.label}</bdi>
    </button>
  );

  /** Plain words; in right-to-left prose, code names and paths are isolated so they read left to right. */
  const words = (value: string, key: number | string): ReactNode => {
    if (dir !== "rtl") return <Fragment key={key}>{value}</Fragment>;
    const parts: ReactNode[] = [];
    let last = 0;
    for (const match of value.matchAll(TECH_TOKEN_REGEX)) {
      const at = match.index ?? 0;
      if (at > last) parts.push(value.slice(last, at));
      parts.push(
        <bdi key={at} dir="ltr">
          {match[0]}
        </bdi>
      );
      last = at + match[0].length;
    }
    if (last < value.length) parts.push(value.slice(last));
    return <Fragment key={key}>{parts}</Fragment>;
  };

  const inline = (parts: AnswerInline[]): ReactNode[] =>
    parts.map((part, index) => {
      if (part.kind === "text") return words(part.text, index);
      if (part.kind === "code") {
        const link = onLink ? linkFor?.(part.text, "code") : undefined;
        if (link) return linkButton(link, part.text, index);
        // Not on the map: quiet monospace, so only real links look like something to press.
        return (
          <bdi key={index} dir="ltr">
            <code className="fl-answer-code">{part.text}</code>
          </bdi>
        );
      }
      if (part.kind === "strong") {
        const link = onLink ? linkFor?.(inlineText(part.children), "bold") : undefined;
        return <strong key={index}>{link ? linkButton(link, inlineText(part.children), index) : inline(part.children)}</strong>;
      }
      return <em key={index}>{inline(part.children)}</em>;
    });

  return (
    <div className="fl-answer-text" dir={dir} data-testid="answer-text">
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "paragraph":
            return <p key={index}>{inline(block.inline)}</p>;
          case "heading":
            return (
              <p key={index} className="fl-answer-heading">
                <strong>{inline(block.inline)}</strong>
              </p>
            );
          case "quote":
            return <blockquote key={index}>{inline(block.inline)}</blockquote>;
          case "list": {
            const items = block.items.map((item, i) => <li key={i}>{inline(item)}</li>);
            return block.ordered ? (
              <ol key={index} start={block.start}>
                {items}
              </ol>
            ) : (
              <ul key={index}>{items}</ul>
            );
          }
          case "code":
            return (
              <div key={index} dir="ltr">
                <HighlightedCodeBlock
                  code={block.text}
                  filePathOrHint={block.language || null}
                  showLineNumbers={false}
                  className="fl-qa-code-block"
                />
              </div>
            );
        }
      })}
    </div>
  );
}
