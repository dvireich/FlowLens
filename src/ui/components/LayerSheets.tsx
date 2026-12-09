import {
  memo,
  startTransition,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject
} from "react";
import { fetchScopedLayers } from "../api";
import { useT, type TranslationKey } from "../i18n";
import {
  buildArchitectureSheets,
  buildVisibleSheets,
  isLayerVisible,
  isSheetKind,
  scopeForDepth,
  SHEET_KINDS,
  type AnchorBox,
  type LayerSheetModel,
  type MapObstacle,
  type ScopedMapLayer,
  type SheetAnchor,
  type SheetDepth
} from "../layerSheetModel";
import { sanitizePlainTextLabel } from "../layout";
import {
  boxOf,
  findSpotAroundAnchor,
  findSpotOnSheetEdge,
  grow,
  intersects,
  PLACEMENT_CLEARANCE,
  type Box,
  type Spot
} from "../sheetPlacement";
import type { LayerNodeAnnotationItem, MapLayer } from "../types";
import type { WorldMapLayoutResult } from "../worldLayoutEngine";
import type { LayerVisibilityState } from "./StrataNavigator";
import { LayerVisibilityContext } from "./layerVisibilityContext";
import "./LayerSheets.css";

const NO_LAYERS_ON: LayerVisibilityState = { visibleById: {}, opacityById: {}, peekingBase: false };

/** How long a sheet takes to lift away before it unmounts; matches `flSheetLift` in the CSS. */
const LIFT_MS = 340;
const CHROME_CHECK_DELAY_MS = 120;

/** Everything on the map that sheets, callouts and labels must keep clear of. */
const MAP_OBSTACLE_SELECTOR = [
  "[data-flow-region-id]:not([data-expanded-container-id])",
  "[data-step-card-id]",
  ".fl-world-system-banner",
  "[data-unreached-group]",
  "[data-testid='inside-container-banner']",
  "[data-testid='expanded-subflows-strip']"
].join(", ");

/** Screen chrome floating over the map (the same set NeighbourPills keeps clear of, plus the pills). */
const CHROME_SELECTOR = [
  "[data-testid^='chrome-']",
  "[data-testid='strata-navigator']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  "[data-testid='run-strip']",
  "[data-testid='draft-popover']",
  ".fl-code-sheet-panel",
  "[data-testid='peripheral-neighbor'][data-placed='1']"
].join(", ");

const KIND_LABEL_KEYS: Record<string, TranslationKey> = {
  change: "architecture.sheets.kinds.change",
  planned: "architecture.sheets.kinds.planned",
  improvements: "architecture.sheets.kinds.improvements",
  coverage: "architecture.sheets.kinds.coverage",
  draft: "architecture.sheets.kinds.draft"
};

export interface LayerSheetsProps {
  layout: WorldMapLayoutResult;
  layers: MapLayer[];
  layerState: LayerVisibilityState;
  depth: SheetDepth;
  activeFlowId: string | null;
  activeStepId: string | null;
}

/**
 * Floating glass sheets, one per active layer of the current level and scope, each hovering
 * over the cards it annotates. Mounted inside the world plane so it pans and zooms with the
 * map at no per-frame cost: no backdrop-filter, only pre-tinted fills and static textures.
 */
export const LayerSheets = memo(function LayerSheets({
  layout,
  layers,
  layerState,
  depth,
  activeFlowId,
  activeStepId
}: LayerSheetsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scopeId = scopeForDepth(depth, activeFlowId, activeStepId);
  const fetchedLayers = useScopedLayers(layers, layerState, depth, scopeId);
  const [mapBoxes, setMapBoxes] = useState<MapObstacle[]>([]);
  const measuredHeights = useMemo(
    () => Object.fromEntries(mapBoxes.map((o) => [o.id, o.bounds.height])),
    [mapBoxes]
  );

  const sheets = useMemo(
    () =>
      scopeId
        ? buildVisibleSheets({
            layers: (fetchedLayers ?? layers) as ScopedMapLayer[],
            depth,
            scopeId,
            visibility: layerState,
            layout,
            measuredHeights,
            obstacles: mapBoxes
          })
        : [],
    [fetchedLayers, layers, depth, scopeId, layerState, layout, measuredHeights, mapBoxes]
  );

  // Card boxes in the layout are estimates; read the rendered ones (world space) a frame after the
  // sheets change or the banner resizes: never per pan/zoom frame, and outside the toggle's task.
  const [bannerVersion, setBannerVersion] = useState(0);
  useEffect(() => {
    const banner = containerRef.current?.parentElement?.querySelector(".fl-world-system-banner");
    if (!banner || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setBannerVersion((v) => v + 1));
    observer.observe(banner);
    return () => observer.disconnect();
  }, [layout]);

  useEffect(() => {
    const plane = containerRef.current?.parentElement;
    if (!plane || sheets.length === 0) return;
    const frame = requestAnimationFrame(() => {
      const measured = measureMapBoxes(plane);
      if (!sameBoxes(measured, mapBoxes)) {
        startTransition(() => setMapBoxes(measured));
        return;
      }
      placeSheetFloaters(containerRef.current!, sheets, mapBoxes);
      hideFloatersUnderChrome(containerRef.current!);
    });
    return () => cancelAnimationFrame(frame);
  }, [sheets, mapBoxes, bannerVersion]);

  useChromeAvoidance(containerRef);

  const leavingSheets = useLeavingSheets(sheets);
  const changeSheetLevel = sheets.find((s) => s.kind === "change")?.level;

  // Lets the base map ghost removed cards and hand added cards over to the sheet.
  useLayoutEffect(() => {
    const plane = containerRef.current?.parentElement;
    if (!plane) return;
    if (changeSheetLevel === undefined) delete plane.dataset.layerChangeSheet;
    else plane.dataset.layerChangeSheet = String(changeSheetLevel);
    return () => {
      delete plane.dataset.layerChangeSheet;
    };
  }, [changeSheetLevel]);

  return (
    <div
      ref={containerRef}
      className="fl-layer-sheets"
      data-testid="layer-sheets"
      data-level={depth}
      data-scope={scopeId ?? ""}
      aria-hidden="true"
    >
      {leavingSheets.map((sheet) => (
        <GlassSheet key={`leaving-${sheet.key}`} sheet={sheet} stackIndex={0} leaving />
      ))}
      {sheets.map((sheet, idx) => (
        <GlassSheet key={sheet.key} sheet={sheet} stackIndex={idx} leaving={false} />
      ))}
    </div>
  );
});

/**
 * Fetches `/api/layers` for the current (level, scope) only once a sheet layer is switched on,
 * and refetches when the loaded layers change (new snapshot, new pins). Returns null until then,
 * so the caller falls back to the layers it already has.
 */
function useScopedLayers(
  layers: MapLayer[],
  layerState: LayerVisibilityState,
  depth: SheetDepth,
  scopeId: string | null
): MapLayer[] | null {
  const [fetched, setFetched] = useState<Record<string, MapLayer[]>>({});
  const layersSignature = useMemo(
    () => layers.map((l) => `${l.id}#${l.count}`).join("|"),
    [layers]
  );
  useEffect(() => setFetched({}), [layersSignature]);

  const anySheetOn =
    SHEET_KINDS.some((kind) => layerState.visibleById[kind]) ||
    layers.some((l) => isSheetKind(l.kind) && isLayerVisible(l, layerState));
  const cacheKey = scopeId ? `${depth}:${scopeId}` : null;
  const cached = cacheKey ? fetched[cacheKey] : undefined;

  useEffect(() => {
    if (!cacheKey || !scopeId || !anySheetOn || cached) return;
    let cancelled = false;
    void fetchScopedLayers(depth, scopeId).then((result) => {
      if (cancelled || !result) return;
      setFetched((prev) => ({ ...prev, [cacheKey]: result }));
    });
    return () => {
      cancelled = true;
    };
  }, [cacheKey, scopeId, depth, anySheetOn, cached]);

  return cached ?? null;
}

/** Keeps sheets that were just switched off mounted long enough to lift away. */
function useLeavingSheets(sheets: LayerSheetModel[]): LayerSheetModel[] {
  const [leaving, setLeaving] = useState<LayerSheetModel[]>([]);
  const previousRef = useRef<LayerSheetModel[]>([]);
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const currentKeys = new Set(sheets.map((s) => s.key));
    // The draft is compared with Now in place: it goes at once, never lifting away.
    const gone = previousRef.current.filter((s) => !currentKeys.has(s.key) && s.kind !== "draft");
    previousRef.current = sheets;
    setLeaving((prev) => {
      const stillLeaving = prev.filter((s) => !currentKeys.has(s.key));
      return gone.length === 0 && stillLeaving.length === prev.length
        ? prev
        : [...stillLeaving.filter((s) => !gone.some((g) => g.key === s.key)), ...gone];
    });
    if (gone.length === 0) return;
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      setLeaving((prev) => prev.filter((s) => !gone.includes(s)));
    }, LIFT_MS);
    timersRef.current.add(timer);
  }, [sheets]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  return leaving;
}

function GlassSheet({
  sheet,
  stackIndex,
  leaving
}: {
  sheet: LayerSheetModel;
  stackIndex: number;
  leaving: boolean;
}) {
  const t = useT();
  const { bounds } = sheet;
  // A draft edit can sit on several cards (a call on both ends); it still counts once.
  const itemCount =
    sheet.kind === "draft"
      ? new Set(sheet.anchors.flatMap((a) => a.items.map((i) => i.linkedId ?? i.id))).size
      : sheet.anchors.reduce((n, a) => n + a.items.length, 0);
  const placement = {
    left: `${bounds.x}px`,
    top: `${bounds.y}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
    "--sheet-lift": `${sheet.lift}px`
  };
  // Once landed the sheet leaves its own layer: it pans and zooms with the map, crisp.
  const [landed, setLanded] = useState(false);
  const motion = leaving ? "is-leaving" : landed ? "is-landed" : "is-landing";
  const onLanded = (e: React.AnimationEvent) => {
    if (e.target === e.currentTarget) setLanded(true);
  };
  return (
    <>
      <div
        className={`fl-layer-sheet is-${sheet.tint} is-kind-${sheet.kind} ${motion}`}
        data-testid={leaving ? "layer-sheet-leaving" : "layer-sheet"}
        onAnimationEnd={onLanded}
        data-layer-kind={sheet.kind}
        data-layer-level={sheet.level}
        data-layer-scope={sheet.scopeId}
        data-layer-key={sheet.key}
        style={{ ...placement, zIndex: stackIndex + 1 } as CSSProperties}
      >
        <div className="fl-layer-sheet-glass" />
        {sheet.anchors.map((anchor) => (
          <SheetAnchorMark key={anchor.id} sheet={sheet} anchor={anchor} />
        ))}
      </div>
      {!leaving && (
        <div
          className={`fl-layer-sheet is-floaters is-${sheet.tint} is-kind-${sheet.kind} ${motion}`}
          data-testid="layer-sheet-floaters"
          onAnimationEnd={onLanded}
          data-layer-key={sheet.key}
          style={{ ...placement, zIndex: 100 + stackIndex } as CSSProperties}
        >
          {sheet.anchors
            .filter((anchor) => hasCallout(sheet, anchor))
            .map((anchor) => (
              <SheetCallout key={anchor.id} sheet={sheet} anchor={anchor} />
            ))}
          <span className="fl-layer-sheet-tab" data-testid="layer-sheet-label">
            <span className="fl-layer-sheet-tab-dot" />
            <span className="fl-layer-sheet-tab-name">
              {KIND_LABEL_KEYS[sheet.kind] ? t(KIND_LABEL_KEYS[sheet.kind]) : sheet.title}
            </span>
            {itemCount > 0 && <span className="fl-layer-sheet-tab-count">{itemCount}</span>}
          </span>
        </div>
      )}
    </>
  );
}

function stateOf(items: LayerNodeAnnotationItem[]): string {
  return items[0]?.state ?? "modified";
}

/**
 * On the flow map added and removed cards carry their own marking on the sheet; every other
 * anchor, and every anchor on a map whose cards stay drawn, gets a callout.
 */
function hasCallout(sheet: LayerSheetModel, anchor: SheetAnchor): boolean {
  // The draft's marks carry their own words on the cards; its glass only shows where it reaches.
  if (sheet.kind === "draft") return false;
  if (sheet.cardsOnBase) return true;
  const state = stateOf(anchor.items);
  return !(sheet.kind === "change" && (state === "added" || state === "removed"));
}

function SheetAnchorMark({ sheet, anchor }: { sheet: LayerSheetModel; anchor: SheetAnchor }) {
  const t = useT();
  const state = stateOf(anchor.items);
  const lead = anchor.items[0]!;
  const box = {
    left: `${anchor.bounds.x - sheet.bounds.x}px`,
    top: `${anchor.bounds.y - sheet.bounds.y}px`,
    width: `${anchor.bounds.width}px`,
    height: `${anchor.bounds.height}px`
  };
  const common = {
    "data-testid": "layer-sheet-anchor",
    "data-anchor-id": anchor.id,
    "data-anchor-state": state
  };

  // The draft's own marks sit on its cards; a ring around them as well would only add noise.
  if (sheet.kind === "draft") return null;

  if (sheet.cardsOnBase) {
    return (
      <div {...common} className={`fl-sheet-anchor is-outlined is-state-${state}`} style={box} />
    );
  }

  if (sheet.kind === "change" && state === "added") {
    return (
      <div {...common} className="fl-sheet-anchor is-added" style={box}>
        <span className="fl-sheet-anchor-badge">{t("architecture.sheets.addedBadge")}</span>
        <span className="fl-sheet-added-title">{sanitizePlainTextLabel(anchor.title)}</span>
        <span className="fl-sheet-added-what">{lead.headline}</span>
      </div>
    );
  }

  if (sheet.kind === "change" && state === "removed") {
    return (
      <div {...common} className="fl-sheet-anchor is-removed" style={box}>
        <span className="fl-sheet-strike" />
        <span className="fl-sheet-anchor-badge">{t("architecture.sheets.removedBadge")}</span>
      </div>
    );
  }

  return <div {...common} className={`fl-sheet-anchor is-outlined is-${state}`} style={box} />;
}

/**
 * The compact what/why note for one anchor, plus the count badge it collapses to when there is
 * no free space for it. Both start hidden; `placeSheetFloaters` positions one of them.
 */
function SheetCallout({ sheet, anchor }: { sheet: LayerSheetModel; anchor: SheetAnchor }) {
  const t = useT();
  const lead = anchor.items[0]!;
  const state = stateOf(anchor.items);
  const whatLabel =
    state === "added"
      ? t("architecture.sheets.addedBadge")
      : state === "removed"
        ? t("architecture.sheets.removedBadge")
        : t("architecture.sheets.what");
  return (
    <>
      <div
        className="fl-sheet-callout"
        data-testid="layer-sheet-callout"
        data-anchor-id={anchor.id}
      >
        {sheet.kind === "change" ? (
          <>
            <span className="fl-sheet-callout-line">
              <b>{whatLabel}</b> {lead.headline}
            </span>
            {lead.rationale && (
              <span className="fl-sheet-callout-line is-why">
                <b>{t("architecture.sheets.why")}</b> {lead.rationale}
              </span>
            )}
          </>
        ) : (
          <span className="fl-sheet-callout-line">
            {lead.badge && <b>{lead.badge}</b>} {lead.headline}
          </span>
        )}
        {anchor.items.length > 1 && (
          <span className="fl-sheet-callout-more">
            {t("architecture.sheets.moreItems", { count: anchor.items.length - 1 })}
          </span>
        )}
      </div>
      <span
        className="fl-sheet-callout-badge"
        data-testid="layer-sheet-callout-badge"
        data-anchor-id={anchor.id}
        title={lead.headline}
      >
        {anchor.items.length}
      </span>
    </>
  );
}

/** A floating element's spot, relative to its (raised) sheet; null hides it. */
function setFloaterSpot(el: HTMLElement, sheet: LayerSheetModel, spot: Spot | null): void {
  if (!spot) {
    if (el.dataset.placed !== "0") el.dataset.placed = "0";
    return;
  }
  const left = `${Math.round(spot.left - sheet.bounds.x)}px`;
  const top = `${Math.round(spot.top - sheet.bounds.y + sheet.lift)}px`;
  if (el.style.left !== left) el.style.left = left;
  if (el.style.top !== top) el.style.top = top;
  if (el.dataset.placed !== "1") el.dataset.placed = "1";
}

interface Size {
  width: number;
  height: number;
}

function sizeOf(el: HTMLElement): Size {
  return { width: el.offsetWidth, height: el.offsetHeight };
}

function spotBox(spot: Spot, size: Size): Box {
  return { left: spot.left, top: spot.top, right: spot.left + size.width, bottom: spot.top + size.height };
}

/**
 * Places every callout and label of the landed sheets in free world space: clear of every card,
 * the banner and each other. A callout with no room collapses to its count badge; a label with
 * no room collapses to its dot and count; anything still without room is hidden.
 *
 * All sizes are read before any position is written: interleaving a write with the next read
 * forces one synchronous layout per floater, which stalled layer toggles on large maps.
 */
function placeSheetFloaters(
  container: HTMLElement,
  sheets: LayerSheetModel[],
  mapBoxes: MapObstacle[]
): void {
  const obstacles: Box[] = mapBoxes.map((o) => grow(boxOf(o.bounds), PLACEMENT_CLEARANCE));
  const claim = (b: Box) => obstacles.push(grow(b, PLACEMENT_CLEARANCE));
  const sheetEls = new Map<string, HTMLElement>();
  container
    .querySelectorAll<HTMLElement>("[data-testid='layer-sheet-floaters']")
    .forEach((el) => sheetEls.set(el.dataset.layerKey ?? "", el));

  const labels: Array<{ sheet: LayerSheetModel; el: HTMLElement; full: Size; collapsed: Size }> = [];
  for (const sheet of sheets) {
    const el = sheetEls.get(sheet.key)?.querySelector<HTMLElement>(".fl-layer-sheet-tab");
    if (el) labels.push({ sheet, el, full: { width: 0, height: 0 }, collapsed: { width: 0, height: 0 } });
  }
  const callouts: Array<{
    sheet: LayerSheetModel;
    anchorBox: Box;
    callout: HTMLElement;
    badge: HTMLElement;
    calloutSize: Size;
    badgeSize: Size;
  }> = [];

  // Read phase: two layouts at most, whatever the number of floaters.
  for (const label of labels) label.el.dataset.collapsed = "1";
  for (const label of labels) label.collapsed = sizeOf(label.el);
  for (const label of labels) label.el.dataset.collapsed = "0";
  for (const label of labels) label.full = sizeOf(label.el);
  for (const sheet of sheets) {
    const el = sheetEls.get(sheet.key);
    if (!el) continue;
    for (const anchor of sheet.anchors) {
      const id = CSS.escape(anchor.id);
      const callout = el.querySelector<HTMLElement>(`.fl-sheet-callout[data-anchor-id="${id}"]`);
      const badge = el.querySelector<HTMLElement>(`.fl-sheet-callout-badge[data-anchor-id="${id}"]`);
      if (!callout || !badge) continue;
      callouts.push({
        sheet,
        anchorBox: boxOf(anchor.bounds),
        callout,
        badge,
        calloutSize: sizeOf(callout),
        badgeSize: sizeOf(badge)
      });
    }
  }

  // Place-and-write phase: pure geometry, then DOM writes only.
  // Labels first: they name the sheets, while a callout can drift or collapse to its count.
  for (const { sheet, el, full, collapsed } of labels) {
    const raised = boxOf({ ...sheet.bounds, y: sheet.bounds.y - sheet.lift });
    let size = full;
    let spot = findSpotOnSheetEdge(raised, full.width, full.height, obstacles);
    if (!spot) {
      size = collapsed;
      spot = findSpotOnSheetEdge(raised, collapsed.width, collapsed.height, obstacles);
    }
    el.dataset.collapsed = size === full ? "0" : "1";
    setFloaterSpot(el, sheet, spot);
    if (spot) claim(spotBox(spot, size));
  }

  for (const { sheet, anchorBox, callout, badge, calloutSize, badgeSize } of callouts) {
    const spot = findSpotAroundAnchor(anchorBox, calloutSize.width, calloutSize.height, obstacles);
    setFloaterSpot(callout, sheet, spot);
    if (spot) {
      claim(spotBox(spot, calloutSize));
      setFloaterSpot(badge, sheet, null);
      continue;
    }
    const badgeSpot = findSpotAroundAnchor(anchorBox, badgeSize.width, badgeSize.height, obstacles);
    setFloaterSpot(badge, sheet, badgeSpot);
    if (badgeSpot) claim(spotBox(badgeSpot, badgeSize));
  }
}

/** Hides any placed callout, badge or label that the current camera puts under the chrome. */
function hideFloatersUnderChrome(container: HTMLElement): void {
  const chrome = Array.from(document.querySelectorAll(CHROME_SELECTOR))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => grow({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }, 4));
  // Read every box before writing any flag, so the loop costs one layout, not one per floater.
  const placed = Array.from(container.querySelectorAll<HTMLElement>("[data-placed='1']")).map((el) => {
    const r = el.getBoundingClientRect();
    return { el, box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
  });
  for (const { el, box } of placed) {
    const under = chrome.some((c) => intersects(box, c)) ? "1" : "0";
    if (el.dataset.underChrome !== under) el.dataset.underChrome = under;
  }
}

/** Re-checks the chrome after the camera settles or the window resizes (debounced, never per frame). */
function useChromeAvoidance(containerRef: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const container = containerRef.current;
    const plane = container?.parentElement;
    if (!container || !plane) return;
    let timer: number | undefined;
    const schedule = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = undefined;
        requestAnimationFrame(() => hideFloatersUnderChrome(container));
      }, CHROME_CHECK_DELAY_MS);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(plane, { attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [containerRef]);
}

/** An element's box in world (plane) coordinates, independent of the camera; null when not laid out. */
function worldBoxOf(el: HTMLElement, plane: HTMLElement) {
  if (el.offsetWidth <= 0 || el.offsetHeight <= 0) return null;
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== plane) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return node === plane ? { x, y, width: el.offsetWidth, height: el.offsetHeight } : null;
}

function measureMapBoxes(plane: HTMLElement): MapObstacle[] {
  const boxes: MapObstacle[] = [];
  plane.querySelectorAll<HTMLElement>(MAP_OBSTACLE_SELECTOR).forEach((el, idx) => {
    if (el.closest(".fl-layer-sheets")) return;
    const bounds = worldBoxOf(el, plane);
    if (!bounds) return;
    const id = el.dataset.flowRegionId ?? el.dataset.stepCardId ?? `map-obstacle-${idx}`;
    boxes.push({ id, bounds });
  });
  return boxes;
}

function sameBoxes(a: MapObstacle[], b: MapObstacle[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((o, i) => {
    const p = b[i]!;
    return (
      o.id === p.id &&
      Math.abs(o.bounds.x - p.bounds.x) <= 1 &&
      Math.abs(o.bounds.y - p.bounds.y) <= 1 &&
      Math.abs(o.bounds.width - p.bounds.width) <= 1 &&
      Math.abs(o.bounds.height - p.bounds.height) <= 1
    );
  });
}

export interface ArchitectureLayerSheetsProps {
  /** Overlays of the layer you are in, from `/api/layer/:id` (keyed `kind:layer:<id>`). */
  overlays: MapLayer[];
  /** The layer you are in, or `root` for the top level. */
  scopeId: string;
  depth: SheetDepth;
  /** World boxes of the cards and module rows the overlays can annotate, by layer id or file path. */
  anchorBoxes: Map<string, AnchorBox>;
  /** World boxes sheets, callouts and labels must keep clear of. */
  obstacles: MapObstacle[];
}

/**
 * Glass sheets on the architecture map: the same floating glass, callouts and free-space
 * placement as the flow map, anchored on the current layer's sub-layer cards (or a leaf's
 * modules). The map knows every box exactly, so nothing is measured from the DOM.
 */
export const ArchitectureLayerSheets = memo(function ArchitectureLayerSheets({
  overlays,
  scopeId,
  depth,
  anchorBoxes,
  obstacles
}: ArchitectureLayerSheetsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layerState = useContext(LayerVisibilityContext) ?? NO_LAYERS_ON;
  const sheets = useMemo(
    () =>
      buildArchitectureSheets({
        overlays: overlays as ScopedMapLayer[],
        scopeId,
        depth,
        visibility: layerState,
        anchorBoxes,
        obstacles
      }),
    [overlays, scopeId, depth, layerState, anchorBoxes, obstacles]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || sheets.length === 0) return;
    const frame = requestAnimationFrame(() => {
      placeSheetFloaters(container, sheets, obstacles);
      hideFloatersUnderChrome(container);
    });
    return () => cancelAnimationFrame(frame);
  }, [sheets, obstacles]);

  useChromeAvoidance(containerRef);
  const leavingSheets = useLeavingSheets(sheets);

  return (
    <div
      ref={containerRef}
      className="fl-layer-sheets"
      data-testid="layer-sheets"
      data-level={depth}
      data-scope={scopeId}
      // While a draft is open the other glass steps back, so the draft reads first.
      data-has-draft={sheets.some((s) => s.kind === "draft") ? "1" : undefined}
      aria-hidden="true"
    >
      {leavingSheets.map((sheet) => (
        <GlassSheet key={`leaving-${sheet.key}`} sheet={sheet} stackIndex={0} leaving />
      ))}
      {sheets.map((sheet, idx) => (
        <GlassSheet key={sheet.key} sheet={sheet} stackIndex={idx} leaving={false} />
      ))}
    </div>
  );
});
