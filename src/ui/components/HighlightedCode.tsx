import { memo, useMemo } from "react";
import {
  tokenizeCodeLines,
  tokenizeSingleLine,
  type SyntaxToken
} from "../syntaxHighlight";

export interface SyntaxTokenSpanListProps {
  tokens: SyntaxToken[];
}

export const SyntaxTokenSpanList = memo(function SyntaxTokenSpanList({
  tokens
}: SyntaxTokenSpanListProps) {
  if (tokens.length === 0 || (tokens.length === 1 && tokens[0].text === "")) {
    return <> </>;
  }
  return (
    <>
      {tokens.map((tok, idx) =>
        tok.kind === "plain" ? (
          <span key={idx}>{tok.text}</span>
        ) : (
          <span key={idx} className={`fl-tok-${tok.kind}`}>
            {tok.text}
          </span>
        )
      )}
    </>
  );
});

export interface HighlightedInlineCodeProps {
  code: string;
  filePathOrHint?: string | null;
  className?: string;
}

export const HighlightedInlineCode = memo(function HighlightedInlineCode({
  code,
  filePathOrHint,
  className
}: HighlightedInlineCodeProps) {
  const tokens = useMemo(
    () => tokenizeSingleLine(code, filePathOrHint),
    [code, filePathOrHint]
  );
  return (
    <code className={className} dir="ltr">
      <SyntaxTokenSpanList tokens={tokens} />
    </code>
  );
});

export interface HighlightedCodeBlockProps {
  code: string;
  filePathOrHint?: string | null;
  startLine?: number;
  showLineNumbers?: boolean;
  className?: string;
}

export const HighlightedCodeBlock = memo(function HighlightedCodeBlock({
  code,
  filePathOrHint,
  startLine = 1,
  showLineNumbers = true,
  className = "fl-code-viewer"
}: HighlightedCodeBlockProps) {
  const lines = useMemo(() => code.split(/\r?\n/), [code]);
  const tokenizedLines = useMemo(
    () => tokenizeCodeLines(lines, filePathOrHint),
    [lines, filePathOrHint]
  );

  return (
    <div className={`${className} fl-highlighted-block`} dir="ltr">
      {tokenizedLines.map((lineTokens, idx) => (
        <div key={idx} className="fl-highlighted-line">
          {showLineNumbers && (
            <span className="fl-highlighted-ln">{startLine + idx}</span>
          )}
          <code className="fl-highlighted-code">
            <SyntaxTokenSpanList tokens={lineTokens} />
          </code>
        </div>
      ))}
    </div>
  );
});
