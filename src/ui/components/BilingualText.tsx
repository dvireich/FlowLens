import { Fragment } from "react";
import { resolveTextDir } from "../i18n";
import type { UiLanguage } from "../types";

// Matches `backticked code`, file paths (foo/bar.cs), or TechnicalIdentifiers (OrderOrchestrator, m-submit-checkout)
const TECH_TOKEN_REGEX =
  /(`[^`]+`|[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*|\(\))+|[A-Z]+[a-z0-9]+(?:[A-Z]+[A-Za-z0-9]*)*|[A-Za-z]+-[A-Za-z0-9-]+)/g;

interface BilingualTextProps {
  text?: string | null;
  language?: UiLanguage;
  className?: string;
}

export function BilingualText({
  text,
  language = "auto",
  className
}: BilingualTextProps) {
  if (!text) {
    return null;
  }

  const dir = resolveTextDir(text, language);
  if (dir !== "rtl") {
    return (
      <span className={className} dir={dir}>
        {text}
      </span>
    );
  }

  const parts: Array<{ token: string; isTech: boolean }> = [];
  let lastIndex = 0;
  for (const match of text.matchAll(TECH_TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ token: text.slice(lastIndex, idx), isTech: false });
    }
    const rawToken = match[0];
    const cleanToken =
      rawToken.startsWith("`") && rawToken.endsWith("`")
        ? rawToken.slice(1, -1)
        : rawToken;
    parts.push({ token: cleanToken, isTech: true });
    lastIndex = idx + rawToken.length;
  }
  if (lastIndex < text.length) {
    parts.push({ token: text.slice(lastIndex), isTech: false });
  }

  return (
    <span className={className} dir="rtl">
      {parts.map((part, index) =>
        part.isTech ? (
          <bdi key={index} dir="ltr" className="fl-bdi-code">
            {part.token}
          </bdi>
        ) : (
          <Fragment key={index}>{part.token}</Fragment>
        )
      )}
    </span>
  );
}
