import { createContext, useContext } from "react";

export type LodTier = "birdseye" | "standard" | "deep";

/**
 * Resolves the Google-Maps Semantic Zoom detail tier from React Flow's `zoom` scale
 * using hysteresis (`±0.04`) so scrolling near a threshold never flickers.
 */
export function resolveLodTierFromZoom(
  zoom: number,
  current: LodTier
): LodTier {
  if (current === "birdseye") {
    if (zoom >= 1.21) return "deep";
    if (zoom >= 0.74) return "standard";
    return "birdseye";
  }
  if (current === "standard") {
    if (zoom < 0.66) return "birdseye";
    if (zoom >= 1.21) return "deep";
    return "standard";
  }
  // current === "deep"
  if (zoom < 0.66) return "birdseye";
  if (zoom < 1.12) return "standard";
  return "deep";
}

export const SemanticZoomContext = createContext<LodTier>("standard");

export function useLodTier(): LodTier {
  return useContext(SemanticZoomContext);
}
