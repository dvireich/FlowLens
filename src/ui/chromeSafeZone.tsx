import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";

/**
 * Single source of truth for where the floating chrome lives and which screen
 * area it reserves. The chrome CSS is positioned from the CSS variables produced
 * here and the map's fit reads the same insets, so the two can never disagree.
 *
 *   top row    = [ "Where you are" pill ] [ ——— top bar ——— ]
 *   bottom row =                          [ composer │ zoom ]   (same x and width as the top bar)
 *
 * The first-run coach is a strip under the top row. Opening the outline (a click,
 * never hover) drops it under the pill and reserves a left band; while it is open
 * the coach moves into that band too.
 */

export const CHROME_EDGE = 16;
export const CHROME_GAP = 12;
export const CHROME_ROW_HEIGHT = 48;
export const CHROME_BAR_MAX_WIDTH = 1080;
export const CHROME_WIDE_MIN_WIDTH = 1120;
export const NAVIGATOR_WIDTH_WIDE = 296;
export const NAVIGATOR_WIDTH_NARROW = 256;
export const NAVIGATOR_PANEL_WIDTH_WIDE = 340;
export const NAVIGATOR_PANEL_WIDTH_NARROW = 300;
export const COACH_STRIP_HEIGHT = 64;
export const COACH_STRIP_HEIGHT_COMPACT = 112;
export const COACH_STRIP_COMPACT_MAX_WIDTH = 760;

const COACH_STORAGE_KEY = "flowlens.coach.dismissed.v1";

export type ChromeLayoutMode = "wide" | "narrow";

export interface ChromeSafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ChromeSafeZoneState {
  coachOpen: boolean;
  navigatorExpanded: boolean;
}

export function getChromeLayoutMode(viewportWidth: number): ChromeLayoutMode {
  return viewportWidth >= CHROME_WIDE_MIN_WIDTH ? "wide" : "narrow";
}

export function isCompactCoachStrip(viewportWidth: number): boolean {
  return viewportWidth < COACH_STRIP_COMPACT_MAX_WIDTH;
}

export function getCoachStripHeight(viewportWidth: number): number {
  return isCompactCoachStrip(viewportWidth)
    ? COACH_STRIP_HEIGHT_COMPACT
    : COACH_STRIP_HEIGHT;
}

/** The pill and the open stairs under it share one width. */
export function getNavigatorWidth(viewportWidth: number): number {
  return getChromeLayoutMode(viewportWidth) === "wide"
    ? NAVIGATOR_WIDTH_WIDE
    : NAVIGATOR_WIDTH_NARROW;
}

/** The open outline drops under the pill and may be wider than it (it sits below the top row). */
export function getNavigatorPanelWidth(viewportWidth: number): number {
  return getChromeLayoutMode(viewportWidth) === "wide"
    ? NAVIGATOR_PANEL_WIDTH_WIDE
    : NAVIGATOR_PANEL_WIDTH_NARROW;
}

const ROW_BAND = CHROME_EDGE + CHROME_ROW_HEIGHT + CHROME_GAP;

function navigatorBand(viewportWidth: number): number {
  return CHROME_EDGE + getNavigatorWidth(viewportWidth) + CHROME_GAP;
}

/** The top bar and the bottom bar: the space right of the pill, capped and centered. */
export function getChromeBarGeometry(viewportWidth: number): {
  left: number;
  width: number;
} {
  const start = navigatorBand(viewportWidth);
  const available = Math.max(0, viewportWidth - start - CHROME_EDGE);
  const width = Math.min(CHROME_BAR_MAX_WIDTH, available);
  return { left: start + Math.round((available - width) / 2), width };
}

/**
 * Screen area (CSS px from each viewport edge) the map must keep its content out of.
 * The world map is full-bleed, so these are also offsets inside the map element.
 */
export function getChromeSafeInsets(
  viewportWidth: number,
  _viewportHeight: number,
  state: Partial<ChromeSafeZoneState> = {}
): ChromeSafeInsets {
  if (state.navigatorExpanded) {
    return {
      top: ROW_BAND,
      right: CHROME_EDGE,
      bottom: ROW_BAND,
      left: CHROME_EDGE + getNavigatorPanelWidth(viewportWidth) + CHROME_GAP
    };
  }
  const coachBand = state.coachOpen
    ? getCoachStripHeight(viewportWidth) + CHROME_GAP
    : 0;
  return {
    top: ROW_BAND + coachBand,
    right: CHROME_EDGE,
    bottom: ROW_BAND,
    left: CHROME_EDGE
  };
}

export function getChromeSafeZoneCssVars(
  viewportWidth: number,
  viewportHeight: number,
  state: Partial<ChromeSafeZoneState> = {}
): Record<string, string> {
  const insets = getChromeSafeInsets(viewportWidth, viewportHeight, state);
  const bar = getChromeBarGeometry(viewportWidth);
  const px = (n: number) => `${n}px`;
  return {
    "--fl-chrome-edge": px(CHROME_EDGE),
    "--fl-chrome-gap": px(CHROME_GAP),
    "--fl-chrome-row-height": px(CHROME_ROW_HEIGHT),
    "--fl-chrome-navigator-width": px(getNavigatorWidth(viewportWidth)),
    "--fl-chrome-panel-width": px(getNavigatorPanelWidth(viewportWidth)),
    "--fl-chrome-bar-left": px(bar.left),
    "--fl-chrome-bar-width": px(bar.width),
    "--fl-chrome-coach-top": px(ROW_BAND),
    "--fl-chrome-coach-height": px(getCoachStripHeight(viewportWidth)),
    "--fl-safe-top": px(insets.top),
    "--fl-safe-right": px(insets.right),
    "--fl-safe-bottom": px(insets.bottom),
    "--fl-safe-left": px(insets.left)
  };
}

export interface ChromeSafeZone extends ChromeSafeZoneState {
  mode: ChromeLayoutMode;
  insets: ChromeSafeInsets;
  viewportWidth: number;
  viewportHeight: number;
  /** Element inside the composer bar where the map's zoom controls are portaled. */
  zoomSlot: HTMLElement | null;
  setZoomSlot: (el: HTMLElement | null) => void;
  setCoachOpen: (open: boolean) => void;
  dismissCoach: () => void;
  setNavigatorExpanded: (expanded: boolean) => void;
}

function readViewport(): { width: number; height: number } {
  if (typeof window === "undefined") return { width: 1440, height: 900 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function readCoachInitiallyOpen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(COACH_STORAGE_KEY) !== "1";
  } catch {
    return false;
  }
}

function createStaticSafeZone(): ChromeSafeZone {
  const { width, height } = readViewport();
  return {
    mode: getChromeLayoutMode(width),
    insets: getChromeSafeInsets(width, height),
    viewportWidth: width,
    viewportHeight: height,
    coachOpen: false,
    navigatorExpanded: false,
    zoomSlot: null,
    setZoomSlot: () => {},
    setCoachOpen: () => {},
    dismissCoach: () => {},
    setNavigatorExpanded: () => {}
  };
}

const ChromeSafeZoneContext = createContext<ChromeSafeZone | null>(null);

export function ChromeSafeZoneProvider({ children }: { children: ReactNode }) {
  const [viewport, setViewport] = useState(readViewport);
  const [coachOpen, setCoachOpen] = useState(readCoachInitiallyOpen);
  const [navigatorExpanded, setNavigatorExpanded] = useState(false);
  const [zoomSlot, setZoomSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const dismissCoach = useCallback(() => {
    setCoachOpen(false);
    try {
      window.localStorage.setItem(COACH_STORAGE_KEY, "1");
    } catch {
      // Storage can be unavailable (private mode); the coach just reappears next visit.
    }
  }, []);

  const raw = getChromeSafeInsets(viewport.width, viewport.height, {
    coachOpen,
    navigatorExpanded
  });
  const insets = useMemo<ChromeSafeInsets>(
    () => ({ top: raw.top, right: raw.right, bottom: raw.bottom, left: raw.left }),
    [raw.top, raw.right, raw.bottom, raw.left]
  );

  const value = useMemo<ChromeSafeZone>(
    () => ({
      coachOpen,
      navigatorExpanded,
      mode: getChromeLayoutMode(viewport.width),
      insets,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      zoomSlot,
      setZoomSlot,
      setCoachOpen,
      dismissCoach,
      setNavigatorExpanded
    }),
    [viewport, coachOpen, navigatorExpanded, insets, zoomSlot, dismissCoach]
  );

  useLayoutEffect(() => {
    const vars = getChromeSafeZoneCssVars(viewport.width, viewport.height, {
      coachOpen,
      navigatorExpanded
    });
    const rootStyle = document.documentElement.style;
    for (const [name, v] of Object.entries(vars)) {
      rootStyle.setProperty(name, v);
    }
  }, [viewport, coachOpen, navigatorExpanded]);

  return (
    <ChromeSafeZoneContext.Provider value={value}>
      {children}
    </ChromeSafeZoneContext.Provider>
  );
}

export function useChromeSafeZone(): ChromeSafeZone {
  return useContext(ChromeSafeZoneContext) ?? createStaticSafeZone();
}

/**
 * Live insets for the map fit. The object identity only changes when a value
 * changes (coach dismissed, stairs opened or closed, resize), so it is safe to
 * use as an effect dependency that triggers a re-fit.
 */
export function useChromeSafeInsets(): ChromeSafeInsets {
  return useChromeSafeZone().insets;
}

/**
 * Where the map should portal its zoom controls so they sit inside the composer
 * bar; null while the bar is not mounted (for example while code is open).
 */
export function useChromeZoomSlot(): HTMLElement | null {
  return useChromeSafeZone().zoomSlot;
}
