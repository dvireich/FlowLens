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
import { useI18n } from "./i18n";

/**
 * Single source of truth for where the floating chrome lives and which screen
 * area it reserves. The chrome CSS is positioned from the CSS variables produced
 * here and the map's fit reads the same insets, so the two can never disagree.
 *
 *   top row    = [ "Where you are" pill ] [ ——— top bar ——— ]
 *   bottom row = [ ——————— composer ——————— │ zoom ]   (full width, CHROME_EDGE from each side)
 *   above it, while a design draft is open: [ —— draft bar —— ] (reserves DRAFT_BAR_HEIGHT)
 *
 * A working line (`WorkingLine`: a target opening, an answer being written) is a full-width strip
 * under the top row while it shows; everything below it (the coach, the open outline, the map) moves
 * down by its band.
 * The first-run coach is a strip under the top row. Opening the outline (a click,
 * never hover) drops it under the pill and reserves a left band; while it is open
 * the coach moves into that band too. An open contextual card docks at the inline-end edge
 * (right, or left in right-to-left) and reserves that band the same way (`setRightPanelWidth`).
 * The walkthrough docks there too on a wide screen; on a narrow one it docks above the bottom row
 * and reserves a band there instead (`setBottomPanelHeight`), so the map keeps its full width.
 */

export const CHROME_EDGE = 16;
export const CHROME_GAP = 12;
export const CHROME_ROW_HEIGHT = 48;
export const CHROME_WIDE_MIN_WIDTH = 1120;
export const NAVIGATOR_WIDTH_WIDE = 296;
export const NAVIGATOR_WIDTH_NARROW = 256;
export const NAVIGATOR_PANEL_WIDTH_WIDE = 340;
export const NAVIGATOR_PANEL_WIDTH_NARROW = 300;
export const COACH_STRIP_HEIGHT = 64;
export const COACH_STRIP_HEIGHT_COMPACT = 112;
export const COACH_STRIP_COMPACT_MAX_WIDTH = 760;
export const WORKING_LINE_HEIGHT = 40;
/** The design draft's bar: one line above the composer, in the same dock. */
export const DRAFT_BAR_HEIGHT = 44;

const COACH_STORAGE_KEY = "molecode.coach.dismissed.v1";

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
  /** A `WorkingLine` shows under the top bar and reserves its band. */
  workingLineOpen?: boolean;
  /** Width of a panel docked at the inline-end edge (the contextual card); 0 when none is open. */
  rightPanelWidth: number;
  /** A design draft is open: its bar sits above the composer and reserves that band. */
  draftBarOpen?: boolean;
  /** Height of a panel docked above the bottom bar (the walkthrough on a narrow screen); 0 when none. */
  bottomPanelHeight?: number;
  /**
   * Height of an answer rising from the bottom bar (joined to it, no gap); 0 when none. Like the
   * docked panels it is left out of the map's fit, so asking never moves the camera.
   */
  answerPanelHeight?: number;
  /**
   * Interface direction. Right-to-left mirrors the chrome: the navigator band moves to the
   * right edge and the docked panel to the left, so the physical insets swap sides.
   */
  dir?: "ltr" | "rtl";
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

function workingLineBand(state: Partial<ChromeSafeZoneState>): number {
  return state.workingLineOpen ? WORKING_LINE_HEIGHT + CHROME_GAP : 0;
}

function navigatorBand(viewportWidth: number): number {
  return CHROME_EDGE + getNavigatorWidth(viewportWidth) + CHROME_GAP;
}

/**
 * The top bar: everything after the pill and one gap, to the same outer margin as the bottom bar,
 * so the top row, the working line under it and the bottom row share their outer edges.
 */
export function getChromeBarGeometry(viewportWidth: number): {
  left: number;
  width: number;
} {
  const start = navigatorBand(viewportWidth);
  return { left: start, width: Math.max(0, viewportWidth - start - CHROME_EDGE) };
}

/** Extra right inset a docked right panel reserves: its width plus the usual gap. */
export function getRightPanelInset(panelWidth: number | undefined): number {
  return panelWidth && panelWidth > 0 ? panelWidth + CHROME_GAP : 0;
}

/**
 * Extra bottom inset the panels above the bottom bar reserve: a docked panel's height plus the usual
 * gap, and an answer's height (it joins the bar with no gap).
 */
export function getBottomPanelInset(panelHeight: number | undefined, answerHeight = 0): number {
  return (panelHeight && panelHeight > 0 ? panelHeight + CHROME_GAP : 0) + Math.max(0, answerHeight);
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
  const insets = getLeftToRightInsets(viewportWidth, state);
  return state.dir === "rtl"
    ? { ...insets, left: insets.right, right: insets.left }
    : insets;
}

/** The insets with the docked panels' bands removed (the side panel sits at the inline end). */
export function getInsetsWithoutPanel(
  insets: ChromeSafeInsets,
  panelInset: number,
  dir: "ltr" | "rtl" = "ltr",
  bottomPanelInset = 0
): ChromeSafeInsets {
  const withoutBottom = { ...insets, bottom: insets.bottom - bottomPanelInset };
  return dir === "rtl"
    ? { ...withoutBottom, left: insets.left - panelInset }
    : { ...withoutBottom, right: insets.right - panelInset };
}

/** Insets for a left-to-right layout: navigator band on the left, docked panel on the right. */
function getLeftToRightInsets(
  viewportWidth: number,
  state: Partial<ChromeSafeZoneState>
): ChromeSafeInsets {
  const right = CHROME_EDGE + getRightPanelInset(state.rightPanelWidth);
  const topBand = ROW_BAND + workingLineBand(state);
  const bottom = ROW_BAND + (state.draftBarOpen ? DRAFT_BAR_HEIGHT + CHROME_GAP : 0) + getBottomPanelInset(state.bottomPanelHeight, state.answerPanelHeight);
  if (state.navigatorExpanded) {
    return {
      top: topBand,
      right,
      bottom,
      left: CHROME_EDGE + getNavigatorPanelWidth(viewportWidth) + CHROME_GAP
    };
  }
  const coachBand = state.coachOpen
    ? getCoachStripHeight(viewportWidth) + CHROME_GAP
    : 0;
  return {
    top: topBand + coachBand,
    right,
    bottom,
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
    "--fl-chrome-working-top": px(ROW_BAND),
    "--fl-chrome-working-height": px(WORKING_LINE_HEIGHT),
    "--fl-chrome-working-band": px(workingLineBand(state)),
    "--fl-chrome-coach-top": px(ROW_BAND + workingLineBand(state)),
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
  /** Part of `insets.right` (`insets.left` in right-to-left) reserved by the docked panel. */
  rightPanelInset: number;
  /** Part of `insets.bottom` reserved by a panel docked above the bottom bar. */
  bottomPanelInset: number;
  /** `insets` without the docked panels' bands, wherever they dock. */
  insetsWithoutPanel: ChromeSafeInsets;
  /**
   * What the map re-fits to when the chrome changes: every docked panel left out, the open Layers
   * panel too, so opening or closing a panel never moves the camera.
   */
  refitInsets: ChromeSafeInsets;
  dir: "ltr" | "rtl";
  setRightPanelWidth: (width: number) => void;
  setDraftBarOpen: (open: boolean) => void;
  setBottomPanelHeight: (height: number) => void;
  setAnswerPanelHeight: (height: number) => void;
  /** Element inside the composer bar where the map's zoom controls are portaled. */
  zoomSlot: HTMLElement | null;
  setZoomSlot: (el: HTMLElement | null) => void;
  setCoachOpen: (open: boolean) => void;
  dismissCoach: () => void;
  setNavigatorExpanded: (expanded: boolean) => void;
  /** Reserves the working-line band while the returned release has not been called. */
  reserveWorkingLine: () => () => void;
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
  const insets = getChromeSafeInsets(width, height);
  return {
    mode: getChromeLayoutMode(width),
    insets,
    insetsWithoutPanel: insets,
    refitInsets: insets,
    dir: "ltr",
    viewportWidth: width,
    viewportHeight: height,
    coachOpen: false,
    navigatorExpanded: false,
    rightPanelWidth: 0,
    rightPanelInset: 0,
    draftBarOpen: false,
    setDraftBarOpen: () => {},
    bottomPanelHeight: 0,
    bottomPanelInset: 0,
    setRightPanelWidth: () => {},
    setBottomPanelHeight: () => {},
    setAnswerPanelHeight: () => {},
    zoomSlot: null,
    setZoomSlot: () => {},
    setCoachOpen: () => {},
    dismissCoach: () => {},
    setNavigatorExpanded: () => {},
    reserveWorkingLine: () => () => {}
  };
}

const ChromeSafeZoneContext = createContext<ChromeSafeZone | null>(null);

export function ChromeSafeZoneProvider({ children }: { children: ReactNode }) {
  const { dir } = useI18n();
  const [viewport, setViewport] = useState(readViewport);
  const [coachOpen, setCoachOpen] = useState(readCoachInitiallyOpen);
  const [navigatorExpanded, setNavigatorExpanded] = useState(false);
  const [rightPanelWidth, setRightPanelWidth] = useState(0);
  const [draftBarOpen, setDraftBarOpen] = useState(false);
  const [bottomPanelHeight, setBottomPanelHeight] = useState(0);
  const [answerPanelHeight, setAnswerPanelHeight] = useState(0);
  const [zoomSlot, setZoomSlot] = useState<HTMLElement | null>(null);
  const [workingLineCount, setWorkingLineCount] = useState(0);
  const workingLineOpen = workingLineCount > 0;
  const reserveWorkingLine = useCallback(() => {
    setWorkingLineCount((n) => n + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setWorkingLineCount((n) => Math.max(0, n - 1));
    };
  }, []);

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
    navigatorExpanded,
    rightPanelWidth,
    workingLineOpen,
    draftBarOpen,
    bottomPanelHeight,
    answerPanelHeight,
    dir
  });
  const insets = useMemo<ChromeSafeInsets>(
    () => ({ top: raw.top, right: raw.right, bottom: raw.bottom, left: raw.left }),
    [raw.top, raw.right, raw.bottom, raw.left]
  );
  const rightPanelInset = getRightPanelInset(rightPanelWidth);
  const bottomPanelInset = getBottomPanelInset(bottomPanelHeight, answerPanelHeight);
  const insetsWithoutPanel = useMemo(
    () => getInsetsWithoutPanel(insets, rightPanelInset, dir, bottomPanelInset),
    [insets, rightPanelInset, dir, bottomPanelInset]
  );
  const closed = getChromeSafeInsets(viewport.width, viewport.height, {
    coachOpen,
    navigatorExpanded: false,
    rightPanelWidth,
    workingLineOpen,
    draftBarOpen,
    bottomPanelHeight,
    answerPanelHeight,
    dir
  });
  const refitInsets = useMemo(
    () => getInsetsWithoutPanel(closed, rightPanelInset, dir, bottomPanelInset),
    [closed.top, closed.right, closed.bottom, closed.left, rightPanelInset, dir, bottomPanelInset]
  );

  const value = useMemo<ChromeSafeZone>(
    () => ({
      coachOpen,
      navigatorExpanded,
      workingLineOpen,
      rightPanelWidth,
      rightPanelInset,
      bottomPanelHeight,
      answerPanelHeight,
      bottomPanelInset,
      insetsWithoutPanel,
      refitInsets,
      draftBarOpen,
      setDraftBarOpen,
      dir,
      setRightPanelWidth,
      setBottomPanelHeight,
      setAnswerPanelHeight,
      mode: getChromeLayoutMode(viewport.width),
      insets,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      zoomSlot,
      setZoomSlot,
      setCoachOpen,
      dismissCoach,
      setNavigatorExpanded,
      reserveWorkingLine
    }),
    [
      viewport,
      coachOpen,
      navigatorExpanded,
      rightPanelWidth,
      rightPanelInset,
      bottomPanelHeight,
      answerPanelHeight,
      bottomPanelInset,
      insets,
      insetsWithoutPanel,
      refitInsets,
      draftBarOpen,
      setDraftBarOpen,
      dir,
      zoomSlot,
      dismissCoach,
      workingLineOpen,
      reserveWorkingLine
    ]
  );

  useLayoutEffect(() => {
    const vars = getChromeSafeZoneCssVars(viewport.width, viewport.height, {
      coachOpen,
      navigatorExpanded,
      rightPanelWidth,
      workingLineOpen,
      draftBarOpen,
      bottomPanelHeight,
      answerPanelHeight,
      dir
    });
    const rootStyle = document.documentElement.style;
    for (const [name, v] of Object.entries(vars)) {
      rootStyle.setProperty(name, v);
    }
  }, [viewport, coachOpen, navigatorExpanded, rightPanelWidth, workingLineOpen, draftBarOpen, bottomPanelHeight, answerPanelHeight, dir]);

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
