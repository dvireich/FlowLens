import { Fragment, useMemo } from "react";
import { resolveTextDir } from "../i18n";
import { splitMarkdownCodeBlocks } from "../syntaxHighlight";
import type { UiLanguage } from "../types";
import { ConceptText } from "./ConceptText";
import { HighlightedCodeBlock, HighlightedInlineCode } from "./HighlightedCode";

// Matches `backticked code`, file paths (foo/bar.cs), or TechnicalIdentifiers (OrderOrchestrator, m-submit-checkout)
export const TECH_TOKEN_REGEX =
  /(`[^`]+`|[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*|\(\))+|[A-Z]+[a-z0-9]+(?:[A-Z]+[A-Za-z0-9]*)*|[A-Za-z]+-[A-Za-z0-9-]+)/g;

interface BilingualTextProps {
  text?: string | null;
  /** @deprecated Direction comes from the text itself; kept so existing callers compile. */
  language?: UiLanguage;
  className?: string;
}

function renderProseSegment(segmentText: string) {
  const dir = resolveTextDir(segmentText);
  if (dir !== "rtl") {
    const inlineParts = segmentText.split(/(`[^`]+`)/g);
    return (
      <span dir={dir}>
        {inlineParts.map((part, idx) =>
          part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
            <bdi key={idx} dir="ltr" className="fl-bdi-code">
              <HighlightedInlineCode code={part.slice(1, -1)} />
            </bdi>
          ) : (
            <ConceptText key={idx} text={part} />
          )
        )}
      </span>
    );
  }

  const parts: Array<{ token: string; isTech: boolean; isBackticked: boolean }> = [];
  let lastIndex = 0;
  for (const match of segmentText.matchAll(TECH_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({
        token: segmentText.slice(lastIndex, idx),
        isTech: false,
        isBackticked: false
      });
    }
    const rawToken = match[0];
    const isBackticked =
      rawToken.startsWith("`") && rawToken.endsWith("`") && rawToken.length > 2;
    const cleanToken = isBackticked ? rawToken.slice(1, -1) : rawToken;
    parts.push({ token: cleanToken, isTech: true, isBackticked });
    lastIndex = idx + rawToken.length;
  }
  if (lastIndex < segmentText.length) {
    parts.push({
      token: segmentText.slice(lastIndex),
      isTech: false,
      isBackticked: false
    });
  }

  return (
    <span dir="rtl">
      {parts.map((part, index) =>
        part.isTech ? (
          <bdi key={index} dir="ltr" className="fl-bdi-code">
            {part.isBackticked ? (
              <HighlightedInlineCode code={part.token} />
            ) : (
              <ConceptText text={part.token} />
            )}
          </bdi>
        ) : (
          <Fragment key={index}>{part.token}</Fragment>
        )
      )}
    </span>
  );
}

export function BilingualText({ text, className }: BilingualTextProps) {
  const segments = useMemo(
    () => (text ? splitMarkdownCodeBlocks(text) : []),
    [text]
  );

  if (!text || segments.length === 0) {
    return null;
  }

  if (segments.length === 1 && segments[0].kind === "prose") {
    const dir = resolveTextDir(text);
    return (
      <span className={className} dir={dir}>
        {renderProseSegment(segments[0].content)}
      </span>
    );
  }

  return (
    <div className={className}>
      {segments.map((seg, idx) =>
        seg.kind === "code" ? (
          <HighlightedCodeBlock
            key={idx}
            code={seg.content}
            filePathOrHint={seg.languageHint}
            showLineNumbers={false}
            className="fl-qa-code-block"
          />
        ) : (
          <div key={idx} className="fl-qa-prose-block">
            {renderProseSegment(seg.content)}
          </div>
        )
      )}
    </div>
  );
}
