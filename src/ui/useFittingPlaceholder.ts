import { useLayoutEffect, useState, type RefObject } from "react";

let measureContext: CanvasRenderingContext2D | null = null;

function measureTextWidth(text: string, font: string): number {
  if (!measureContext) {
    measureContext = document.createElement("canvas").getContext("2d");
  }
  if (!measureContext) return 0;
  measureContext.font = font;
  return measureContext.measureText(text).width;
}

function inputContentWidth(input: HTMLInputElement): number {
  const style = getComputedStyle(input);
  return (
    input.clientWidth -
    Number.parseFloat(style.paddingLeft || "0") -
    Number.parseFloat(style.paddingRight || "0")
  );
}

function inputFont(input: HTMLInputElement): string {
  const style = getComputedStyle(input);
  return (
    style.font ||
    `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  );
}

/**
 * The longest placeholder (candidates go longest first) that fits the input's
 * current width, so a placeholder is never cut off by the browser. Falls back to
 * the shortest candidate.
 */
export function useFittingPlaceholder(
  inputRef: RefObject<HTMLInputElement | null>,
  candidates: readonly string[]
): string {
  const key = candidates.join("\u0000");
  const [placeholder, setPlaceholder] = useState(
    candidates[candidates.length - 1] ?? ""
  );

  useLayoutEffect(() => {
    const input = inputRef.current;
    const list = key.split("\u0000");
    if (!input) return;
    const pick = () => {
      const width = inputContentWidth(input);
      const font = inputFont(input);
      const fitting =
        list.find((text) => measureTextWidth(text, font) <= width) ??
        list[list.length - 1] ??
        "";
      setPlaceholder(fitting);
    };
    pick();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(pick);
    observer.observe(input);
    return () => observer.disconnect();
  }, [inputRef, key]);

  return placeholder;
}
