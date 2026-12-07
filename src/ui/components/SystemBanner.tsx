import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Compass } from "lucide-react";
import { resolveTextDir, useT } from "../i18n";
import { ConceptText } from "./ConceptText";

export const SYSTEM_BANNER_MAX_LINES = 2;
const ELLIPSIS = "\u2026";

interface SystemBannerProps {
  narrative: string;
  coveredCount: number;
  totalModules: number;
}

/**
 * The system's purpose line above the map. Collapsed, it shows at most two lines and
 * only ever cuts at a sentence or word boundary; a click shows the whole narrative.
 */
export function SystemBanner({ narrative, coveredCount, totalModules }: SystemBannerProps) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const [shownText, setShownText] = useState(narrative);
  const [fontsReady, setFontsReady] = useState(0);
  const narrativeRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) setFontsReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    const paragraph = narrativeRef.current;
    if (!paragraph || expanded) return;
    const fitted = fitTextToLines(paragraph, narrative, SYSTEM_BANNER_MAX_LINES);
    setShownText(fitted);
  }, [narrative, expanded, fontsReady]);

  const text = expanded ? narrative : shownText;

  return (
    <div
      className="fl-world-system-banner"
      data-testid="system-banner"
      style={{ left: "80px", top: "26px" }}
      title={!expanded && shownText !== narrative ? narrative : undefined}
      onClick={(e) => {
        e.stopPropagation();
        setExpanded((v) => !v);
      }}
    >
      <Compass size={13} className="is-violet-icon" />
      <p
        ref={narrativeRef}
        className={`fl-world-system-narrative ${expanded ? "is-open" : ""}`}
        data-testid="system-banner-narrative"
        dir={resolveTextDir(narrative, t.dir)}
      >
        <ConceptText text={text} />
      </p>
      <span className="fl-world-coverage-chip" data-testid="flow-coverage-summary">
        {t("banners.system.coverage", { covered: coveredCount, total: totalModules })}
      </span>
    </div>
  );
}

/**
 * Longest prefix of `text` that fits in `maxLines` of `paragraph`: whole sentences
 * when possible, otherwise whole words followed by an ellipsis.
 */
function fitTextToLines(paragraph: HTMLElement, text: string, maxLines: number): string {
  const host = paragraph.parentElement;
  if (!host) return text;
  const probe = paragraph.cloneNode(false) as HTMLElement;
  probe.removeAttribute("data-testid");
  probe.setAttribute("aria-hidden", "true");
  Object.assign(probe.style, {
    position: "absolute",
    visibility: "hidden",
    pointerEvents: "none",
    left: "0",
    top: "0",
    display: "block",
    width: `${probeWidth(paragraph)}px`,
    maxHeight: "none",
    overflow: "visible",
    webkitLineClamp: "unset"
  });
  host.appendChild(probe);
  try {
    const lineHeight = Number.parseFloat(getComputedStyle(probe).lineHeight) || 22;
    const maxHeight = lineHeight * maxLines + 1;
    const fits = (candidate: string) => {
      probe.textContent = candidate;
      return probe.scrollHeight <= maxHeight;
    };
    if (fits(text)) return text;

    const sentences = text.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [];
    let sentencePrefix = "";
    for (const sentence of sentences) {
      const next = (sentencePrefix + sentence).trimEnd();
      if (!fits(next)) break;
      sentencePrefix = sentence === sentences[sentences.length - 1] ? next : `${next} `;
    }
    if (sentencePrefix.trim()) return sentencePrefix.trim();

    const words = text.split(/\s+/).filter(Boolean);
    let low = 1;
    let high = words.length - 1;
    let best = 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (fits(withEllipsis(words, mid))) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return withEllipsis(words, best);
  } finally {
    probe.remove();
  }
}

function withEllipsis(words: string[], count: number): string {
  return `${words.slice(0, count).join(" ").replace(/[\s,;:\-\u2013\u2014]+$/, "")}${ELLIPSIS}`;
}

/** The widest the narrative may get inside the banner (its CSS max-width, minus the icon and chip). */
function probeWidth(paragraph: HTMLElement): number {
  const style = getComputedStyle(paragraph);
  const maxWidth = Number.parseFloat(style.maxWidth);
  const banner = paragraph.parentElement!;
  const bannerStyle = getComputedStyle(banner);
  const bannerMax = Number.parseFloat(bannerStyle.maxWidth);
  if (!Number.isFinite(bannerMax)) return Number.isFinite(maxWidth) ? maxWidth : 680;
  const gap = Number.parseFloat(bannerStyle.columnGap) || 0;
  const padding =
    Number.parseFloat(bannerStyle.paddingLeft) + Number.parseFloat(bannerStyle.paddingRight);
  const siblings = Array.from(banner.children).filter((el) => el !== paragraph);
  const siblingsWidth = siblings.reduce(
    (sum, el) => sum + (el as HTMLElement).getBoundingClientRect().width / scaleOf(banner) + gap,
    0
  );
  const room = bannerMax - padding - siblingsWidth - 2;
  return Math.floor(Number.isFinite(maxWidth) ? Math.min(maxWidth, room) : room);
}

/** The banner lives on the zoomed world plane; rects are in screen px, layout is not. */
function scaleOf(el: HTMLElement): number {
  const rect = el.getBoundingClientRect().width;
  return el.offsetWidth > 0 && rect > 0 ? rect / el.offsetWidth : 1;
}
