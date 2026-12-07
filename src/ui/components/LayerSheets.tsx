import {
  memo,
  startTransition,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties
} from "react";
import { fetchScopedLayers } from "../api";
import {
  buildVisibleSheets,
  isLayerVisible,
  isSheetKind,
  scopeForDepth,
  SHEET_KINDS,
  type LayerSheetModel,
  type ScopedMapLayer,
  type SheetAnchor,
  type SheetDepth
} from "../layerSheetModel";
import { sanitizePlainTextLabel } from "../layout";
import type { LayerNodeAnnotationItem, MapLayer } from "../types";
import type { WorldMapLayoutResult } from "../worldLayoutEngine";
import type { LayerVisibilityState } from "./StrataNavigator";
import "./LayerSheets.css";

/** How long a sheet takes to lift away before it unmounts; matches `flSheetLift` in the CSS. */
const LIFT_MS = 340;
/** Height of the lowest sheet above the map, and the extra height of each sheet stacked on it. */
const BASE_LIFT_PX = 4;
const STACK_STEP_PX = 8;

const KIND_LABELS: Record<string, string> = {
  change: "Changes",
  planned: "Planned",
  improvements: "Improvements",
  coverage: "Dead code"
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
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});

  const sheets = useMemo(
    () =>
      scopeId
        ? buildVisibleSheets({
            layers: (fetchedLayers ?? layers) as ScopedMapLayer[],
            depth,
            scopeId,
            visibility: layerState,
            layout,
            measuredHeights
          })
        : [],
    [fetchedLayers, layers, depth, scopeId, layerState, layout, measuredHeights]
  );

  // Card heights in the layout are estimates; read the rendered ones a frame after the sheets change
  // (never per pan/zoom frame, and outside the toggle's own task).
  useEffect(() => {
    const plane = containerRef.current?.parentElement;
    if (!plane || sheets.length === 0) return;
    const frame = requestAnimationFrame(() => {
      const updates: Record<string, number> = {};
      for (const sheet of sheets) {
        for (const anchor of sheet.anchors) {
          const id = CSS.escape(anchor.id);
          const el = plane.querySelector<HTMLElement>(
            `[data-flow-region-id="${id}"], [data-step-card-id="${id}"]`
          );
          const height = el?.offsetHeight ?? 0;
          if (height > 0 && Math.abs(height - (measuredHeights[anchor.id] ?? 0)) > 1) {
            updates[anchor.id] = height;
          }
        }
      }
      if (Object.keys(updates).length > 0) {
        startTransition(() => setMeasuredHeights((prev) => ({ ...prev, ...updates })));
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [sheets, measuredHeights]);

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
    const gone = previousRef.current.filter((s) => !currentKeys.has(s.key));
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
  const { bounds } = sheet;
  const itemCount = sheet.anchors.reduce((n, a) => n + a.items.length, 0);
  return (
    <div
      className={`fl-layer-sheet is-${sheet.tint} is-kind-${sheet.kind} ${
        leaving ? "is-leaving" : "is-landing"
      } ${stackIndex % 2 === 1 ? "is-stack-odd" : ""}`}
      data-testid={leaving ? "layer-sheet-leaving" : "layer-sheet"}
      data-layer-kind={sheet.kind}
      data-layer-level={sheet.level}
      data-layer-scope={sheet.scopeId}
      data-layer-key={sheet.key}
      style={
        {
          left: `${bounds.x}px`,
          top: `${bounds.y}px`,
          width: `${bounds.width}px`,
          height: `${bounds.height}px`,
          zIndex: stackIndex + 1,
          "--sheet-stack": stackIndex,
          "--sheet-lift": `${BASE_LIFT_PX + stackIndex * STACK_STEP_PX}px`
        } as CSSProperties
      }
    >
      <div className="fl-layer-sheet-glass" />
      <span className="fl-layer-sheet-tab">
        <span className="fl-layer-sheet-tab-dot" />
        {KIND_LABELS[sheet.kind] ?? sheet.title}
        {itemCount > 0 && <span className="fl-layer-sheet-tab-count">{itemCount}</span>}
      </span>
      {sheet.anchors.map((anchor) => (
        <SheetAnchorMark key={anchor.id} sheet={sheet} anchor={anchor} />
      ))}
    </div>
  );
}

function stateOf(items: LayerNodeAnnotationItem[]): string {
  return items[0]?.state ?? "modified";
}

function SheetAnchorMark({ sheet, anchor }: { sheet: LayerSheetModel; anchor: SheetAnchor }) {
  const left = anchor.bounds.x - sheet.bounds.x;
  const top = anchor.bounds.y - sheet.bounds.y;
  const state = stateOf(anchor.items);
  const lead = anchor.items[0]!;
  const box = {
    left: `${left}px`,
    top: `${top}px`,
    width: `${anchor.bounds.width}px`,
    height: `${anchor.bounds.height}px`
  };
  const common = {
    "data-testid": "layer-sheet-anchor",
    "data-anchor-id": anchor.id,
    "data-anchor-state": state
  };

  if (sheet.kind === "change" && state === "added") {
    return (
      <div {...common} className="fl-sheet-anchor is-added" style={box}>
        <span className="fl-sheet-anchor-badge">+ Added</span>
        <span className="fl-sheet-added-title">{sanitizePlainTextLabel(anchor.title)}</span>
        <span className="fl-sheet-added-what">{lead.headline}</span>
      </div>
    );
  }

  if (sheet.kind === "change" && state === "removed") {
    return (
      <div {...common} className="fl-sheet-anchor is-removed" style={box}>
        <span className="fl-sheet-strike" />
        <span className="fl-sheet-anchor-badge">− Removed</span>
      </div>
    );
  }

  return (
    <div {...common} className={`fl-sheet-anchor is-outlined is-${state}`} style={box}>
      <div className="fl-sheet-callout" data-testid="layer-sheet-callout">
        {sheet.kind === "change" ? (
          <>
            <span className="fl-sheet-callout-line">
              <b>What</b> {lead.headline}
            </span>
            {lead.rationale && (
              <span className="fl-sheet-callout-line is-why">
                <b>Why</b> {lead.rationale}
              </span>
            )}
          </>
        ) : (
          <span className="fl-sheet-callout-line">
            {lead.badge && <b>{lead.badge}</b>} {lead.headline}
          </span>
        )}
        {anchor.items.length > 1 && (
          <span className="fl-sheet-callout-more">+{anchor.items.length - 1} more</span>
        )}
      </div>
    </div>
  );
}
