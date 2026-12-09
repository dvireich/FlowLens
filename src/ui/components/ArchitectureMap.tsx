import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownRight,
  Bot,
  Clock,
  Code2,
  Globe,
  Inbox,
  Layers,
  LogIn,
  Ellipsis,
  Maximize2,
  Minus,
  MousePointerClick,
  Play,
  Plus,
  SquareTerminal,
  X,
  User,
  Database,
  Cloud,
  type LucideIcon
} from "lucide-react";
import { getChromeSafeInsets, useChromeSafeZone } from "../chromeSafeZone";
import { ARCH_CALL_PREFIX, ARCHITECTURE_ROOT_ID, archCallSelectionId, fileBaseName, indexArchitecture, parseArchCallSelection } from "../architecture";
import {
  isGhostLayerId,
  projectDraft,
  alsoAffectedCounts,
  type CardMark,
  type DraftCallKind,
  type GhostCard
} from "../designDraft";
import { stripBidiIsolates, translate, useI18n, useT } from "../i18n";
import {
  firstStep,
  journeysStartingWith,
  journeyPath,
  sourceHolding,
  stepCallsNext,
  buildCallIndex,
  startsIn,
  type EntrySource,
  type EntrySourceKind
} from "../flowEntry";
import {
  callPathD,
  computeArchitectureLayout,
  LAYER_CARD_HEIGHT,
  MAX_FIT_ZOOM,
  unionBoxes,
  type ArchitectureLayoutResult,
  type Box,
  type PositionedCall,
  type PositionedEntryLink,
  type PositionedLayer,
  type PositionedSource,
  type PositionedSystemLink,
  type PositionedSystemNode,
  type PositionedZone
} from "../architectureLayout";
import { liveSystemHover, systemPathD, ZONE_CAPTION, type SystemHover } from "../systemLayout";
import { onSystemLayout } from "../systemLayoutClient";
import { sanitizePlainTextLabel } from "../layout";
import {
  boxOf,
  findSpotAroundAnchor,
  grow,
  intersects,
  PLACEMENT_CLEARANCE,
  type Box as SheetBox
} from "../sheetPlacement";
import { NeighbourPillList, type NeighbourPillItem } from "./NeighbourPills";
import { LevelCaption, type ZoomGesture } from "./LevelCaption";
import { ArchitectureLayerSheets } from "./LayerSheets";
import { DraftTweaks } from "./DraftTweaks";
import type { LayerVisibilityState } from "./StrataNavigator";
import type { AnchorBox, MapObstacle } from "../layerSheetModel";
import type { MapContextMenuRequest, MapMenuTarget } from "../mapContextMenu";
import { formatStepNumbers, type MapWalkMarks } from "../walkthrough";
import {
  createSpringCameraController,
  type CameraState,
  type SpringCameraController
} from "../springCamera";
import {
  coverScreenRect,
  createCardCameraMemory,
  findLevelExitAnchor,
  forgetCardCamera,
  noteCardCameraMove,
  rememberCameraBeforeCard,
  restoreCameraAfterCard
} from "../cameraTransitions";
import type {
  ArchitectureLayerNode,
  ArchitectureModel,
  ArchitectureOverlayKind,
  DesignDelta,
  DesignDraft,
  DiffStatus,
  MoleCodeSnapshot,
  FlowScenario,
  MapLayer,
  SelectedElement,
  SystemFlow
} from "../types";
import "./ArchitectureMap.css";

/** Relative zoom past which zooming in over a sub-layer starts diving into it. */
const DIVE_IN_REL_ZOOM = 1.9;
/** Relative zoom below which zooming out starts going back up a level. */
const GO_UP_REL_ZOOM = 0.62;
const RESIST_STEP = 0.0046;
const NARROW_VIEWPORT = 960;
/** Space kept between a revealed selection and the edge of the free area. */
const REVEAL_MARGIN = 16;
/** Revealing a selection never zooms out further than this. */
const MIN_REVEAL_ZOOM = 0.3;
/** Revealing a journey's path may zoom out to this share of the current zoom, no further. */
const SOFT_REVEAL_ZOOM_SHARE = 0.75;
/** How long a click waits to see whether it becomes a double-click (dive). */
const DOUBLE_CLICK_MS = 220;
/** The dived backdrop's bitmap width and its CSS opacity. */
const BACKDROP_WIDTH = 160;
const BACKDROP_OPACITY = 0.5;
/** The dive vignette (formerly .fl-dive-vignette) per theme. */
const VIGNETTE_DARK = { rgb: "4, 7, 14", clearUntil: 0.52, edgeAlpha: 0.34 };
const VIGNETTE_LIGHT = { rgb: "15, 23, 42", clearUntil: 0.56, edgeAlpha: 0.08 };

/** The document's resolved theme (data-theme on <html>), kept current when it changes. */
function useDocumentTheme(): string | null {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme"));
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setTheme(root.getAttribute("data-theme")));
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

const MERGE_OUTLINE_PAD = 10;
/** Room above a level's cards for a note that changes the whole level. */
const LEVEL_NOTE_HEIGHT = 28;

/**
 * What a card counts beside its size: things the user put on the map or should act on. Code no
 * journey reaches is not a danger, so it stays on its own glass layer instead of a badge on every card.
 */
const OVERLAY_BADGES = ["change", "improvements"] as const satisfies readonly ArchitectureOverlayKind[];

/** What the user did to a draft mark: open its reason, or drop it (Delete). */
export type DraftMarkAction = "open" | "drop";

export interface ArchitectureMapProps {
  snapshot: MoleCodeSnapshot;
  model: ArchitectureModel;
  scenarios: FlowScenario[];
  /** Layers you dived through, top level first; empty for the whole system. */
  focusPath: string[];
  selected: SelectedElement | null;
  navigationSeq: number;
  onDive: (layerId: string) => void;
  onGoUp: () => void;
  onSelectElement: (el: SelectedElement | null) => void;
  onOpenNodeCode: (nodeId: string) => void;
  /** Overlays of the layer you are in (glass sheets), from `/api/layer/:id`. */
  overlays: MapLayer[];
  /** Opens the map's context menu (right-click, the menu key or Shift+F10 on a focused card). */
  onContextMenu?: (request: MapContextMenuRequest) => void;
  /** The design draft, drawn on the level it belongs to. */
  draft?: DesignDraft | null;
  /** False compares with the map as it is now: the draft's marks hide, the cards keep their place. */
  showDraft?: boolean;
  /** The draft mark whose reason is open. */
  activeEditId?: string | null;
  onDraftMark?: (editId: string, action: DraftMarkAction, el: HTMLElement) => void;
  /** A change drawn on the draft itself (a call taken away or drawn); absent while it can't change. */
  onDraftTweak?: (delta: DesignDelta) => void;
  /** The card a call is being drawn from by hand (its name), or null. */
  onDraftConnecting?: (fromName: string | null) => void;
  /** A walkthrough in progress: its journey's cards, numbered steps and the card it is on. */
  walk?: MapWalkMarks | null;
  /** An arrow the context card points at (a Uses / Used by row): drawn and labelled as hovered. */
  highlightedCall?: { fromId: string; toId: string } | null;
}
function isMenuKey(e: React.KeyboardEvent): boolean {
  return e.key === "ContextMenu" || (e.shiftKey && e.key === "F10");
}

/** Where a context menu opened from the keyboard appears: near the start of the element. */
function keyboardMenuPoint(el: Element): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  const rtl = getComputedStyle(el).direction === "rtl";
  return { x: Math.round(rtl ? r.right - 24 : r.left + 24), y: Math.round(r.top + Math.min(40, r.height / 2)) };
}

function LayerCounts({
  layer,
  flowCount
}: {
  layer: ArchitectureLayerNode;
  flowCount: number;
}) {
  const t = useT();
  const countOf = (kind: ArchitectureOverlayKind) => layer.overlayCounts?.[kind] ?? 0;
  const overlays = OVERLAY_BADGES.filter((kind) => countOf(kind) > 0);
  return (
    <div className="fl-arch-counts" data-testid="arch-layer-counts">
      <span className="fl-arch-count">{t("architecture.counts.modules", { count: layer.moduleCount })}</span>
      <span className="fl-arch-count">{t("architecture.counts.flows", { count: flowCount })}</span>
      {layer.childCount > 0 && (
        <span className="fl-arch-count">{t("architecture.counts.layers", { count: layer.childCount })}</span>
      )}
      {overlays.map((kind) => {
        const n = countOf(kind);
        return (
          <span
            key={kind}
            className={`fl-arch-overlay-badge is-${kind}`}
            data-testid={`arch-overlay-count-${kind}`}
            data-count={n}
            title={t(`architecture.overlays.${kind}.title`)}
          >
            {t(`architecture.overlays.${kind}.count`, { count: n })}
          </span>
        );
      })}
    </div>
  );
}

interface LayerCardProps {
  item: PositionedLayer;
  flowCount: number;
  selected: boolean;
  onFlow: boolean;
  /** A journey is shown and this layer is not on its path: it steps back. */
  offJourney?: boolean;
  onSelect: (id: string) => void;
  onDive: (id: string) => void;
  onHover: (id: string | null) => void;
  onKeyboardMenu: (id: string, el: HTMLElement) => void;
  /** The draft replaces this card (split, merge) or removes it: it is drawn faded. */
  draftFaded?: boolean;
  draftRemoved?: boolean;
  /** The walkthrough's step numbers on this card ("2–3"), and whether the walk is on it now. */
  walkNumbers?: string;
  walkActive?: boolean;
  /** "Starts here" on a card a way in enters, or a picked journey's step numbers on it. */
  entryMark?: "start" | number[];
}

/**
 * Drawn inside the card, on its top edge: part of the card's own paint, so turning glass layers on
 * and off over the map never has to re-layer it.
 */
function EntryMark({ layerId, mark }: { layerId: string; mark: "start" | number[] }) {
  const t = useT();
  return (
    <span
      className="fl-arch-entry-mark"
      data-testid={mark === "start" ? "arch-entry-marker" : "arch-journey-step"}
      data-layer-id={layerId}
      data-steps={mark === "start" ? undefined : mark.join(" ")}
    >
      {mark === "start" ? (
        <span className="fl-arch-entry-pill">{t("architecture.entry.startsHere")}</span>
      ) : (
        mark.map((n) => (
          <span key={n} className="fl-arch-step-badge" role="img" aria-label={t("architecture.entry.step", { count: n })}>
            {n}
          </span>
        ))
      )}
    </span>
  );
}

const LayerCard = memo(function LayerCard({
  item,
  flowCount,
  selected,
  onFlow,
  offJourney = false,
  onSelect,
  onDive,
  onHover,
  onKeyboardMenu,
  draftFaded = false,
  draftRemoved = false,
  walkNumbers,
  walkActive = false,
  entryMark
}: LayerCardProps) {
  const { layer, bounds } = item;
  const t = useT();
  // A single click selects only once it is clear it is not the first half of a double-click,
  // so opening the card (which slides the map) never steals the second click of a dive.
  const selectTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (selectTimerRef.current !== null) window.clearTimeout(selectTimerRef.current);
    },
    []
  );
  return (
    <div
      className={[
        "fl-arch-layer-card",
        item.parentId ? "is-nested" : "is-top",
        bounds.height < LAYER_CARD_HEIGHT ? "is-compact" : "",
        selected ? "is-selected" : "",
        onFlow ? "is-on-flow" : "",
        offJourney ? "is-off-journey" : "",
        draftFaded ? "is-draft-faded" : "",
        draftRemoved ? "is-draft-removed" : "",
        walkActive ? "is-walk-active" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="arch-layer"
      data-layer-id={layer.id}
      data-parent-id={item.parentId ?? "root"}
      data-open="false"
      data-walk-active={walkActive ? "true" : undefined}
      tabIndex={0}
      aria-label={layer.name}
      aria-haspopup="menu"
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (isMenuKey(e)) {
          e.preventDefault();
          onKeyboardMenu(layer.id, e.currentTarget);
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(layer.id);
        }
      }}
      style={{
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`
      }}
      onMouseEnter={() => onHover(layer.id)}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        if (selectTimerRef.current !== null) window.clearTimeout(selectTimerRef.current);
        selectTimerRef.current = null;
        if (e.detail >= 2) return;
        selectTimerRef.current = window.setTimeout(() => {
          selectTimerRef.current = null;
          onSelect(layer.id);
        }, DOUBLE_CLICK_MS);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (selectTimerRef.current !== null) window.clearTimeout(selectTimerRef.current);
        selectTimerRef.current = null;
        onDive(layer.id);
      }}
    >
      {layer.childCount > 0 && (
        <span className="fl-arch-stack" aria-hidden="true">
          <span />
          <span />
        </span>
      )}
      {walkNumbers && (
        <span className="fl-walk-step-badge" data-testid="arch-walk-step" aria-hidden="true" dir="ltr">
          {walkNumbers}
        </span>
      )}
      {entryMark && <EntryMark layerId={layer.id} mark={entryMark} />}
      <div className="fl-arch-card-face">
        <div className="fl-arch-card-head">
          <h3 className="fl-arch-layer-name" title={layer.name} dir="auto">
            {layer.name}
          </h3>
          <button
            type="button"
            className="fl-arch-dive-btn"
            data-testid="arch-dive-btn"
            aria-label={t("architecture.diveInto", { name: layer.name })}
            title={t("architecture.diveIn")}
            onClick={(e) => {
              e.stopPropagation();
              onDive(layer.id);
            }}
          >
            <ArrowDownRight size={14} className="fl-flip-rtl" />
          </button>
        </div>
        <p className="fl-arch-layer-purpose" title={layer.purpose} dir="auto">
          {layer.purpose}
        </p>
        <LayerCounts layer={layer} flowCount={flowCount} />
      </div>
    </div>
  );
});

function OpenLayerFrame({
  item,
  flowCount,
  selected,
  onSelect
}: {
  item: PositionedLayer;
  flowCount: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const { layer, bounds } = item;
  return (
    <div
      className={[
        "fl-arch-layer-open",
        item.isFocus ? "is-focus" : "is-ancestor",
        selected ? "is-selected" : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="arch-layer"
      data-layer-id={layer.id}
      data-parent-id={item.parentId ?? "root"}
      data-open="true"
      style={{
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`
      }}
    >
      <header
        className="fl-arch-open-head"
        onClick={(e) => {
          e.stopPropagation();
          onSelect(layer.id);
        }}
      >
        <Layers size={16} className="fl-arch-open-icon" aria-hidden="true" />
        <div className="fl-arch-open-titles">
          <h2 className="fl-arch-layer-name" title={layer.name} dir="auto">
            {layer.name}
          </h2>
          <p className="fl-arch-layer-purpose is-one-line" title={layer.purpose} dir="auto">
            {layer.purpose}
          </p>
        </div>
        <LayerCounts layer={layer} flowCount={flowCount} />
      </header>
    </div>
  );
}

/** Opens a draft mark's reason with Enter or Space, and drops it with Delete. */
function draftMarkKeyDown(
  editId: string,
  onDraftMark: ((editId: string, action: DraftMarkAction, el: HTMLElement) => void) | undefined
) {
  return (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || !onDraftMark) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onDraftMark(editId, "drop", e.currentTarget);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onDraftMark(editId, "open", e.currentTarget);
    }
  };
}

/** A card the draft adds (a new layer, a result of a split or merge): a dashed amber ghost. */
function GhostLayerCard({
  item,
  ghost,
  sourceName,
  active,
  onDraftMark
}: {
  item: PositionedLayer;
  ghost: GhostCard;
  /** The layer a split part comes from. */
  sourceName?: string;
  active: boolean;
  onDraftMark?: (editId: string, action: DraftMarkAction, el: HTMLElement) => void;
}) {
  const t = useT();
  const { layer, bounds } = item;
  const badge =
    ghost.role === "part"
      ? t("design.marks.splitPart", { name: sourceName ?? "" })
      : ghost.role === "merged"
        ? t("design.marks.merged")
        : t("design.marks.newLayer");
  return (
    <div
      className={["fl-arch-layer-card", "is-ghost", "fl-draft-only", active ? "is-draft-active" : ""].filter(Boolean).join(" ")}
      data-testid="arch-draft-layer"
      data-layer-id={layer.id}
      data-edit-id={ghost.edit.id}
      data-ghost-role={ghost.role}
      data-parent-id={item.parentId ?? "root"}
      role="button"
      tabIndex={0}
      aria-label={t("design.marks.openReason", { summary: ghost.edit.summary })}
      aria-expanded={active}
      onClick={(e) => {
        e.stopPropagation();
        onDraftMark?.(ghost.edit.id, "open", e.currentTarget);
      }}
      onKeyDown={draftMarkKeyDown(ghost.edit.id, onDraftMark)}
      style={{
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`
      }}
    >
      <div className="fl-arch-card-face">
        <span className={`fl-draft-badge${ghost.edit.kept ? " is-kept" : ""}`}>
          {badge}
        </span>
        <h3 className="fl-arch-layer-name" title={layer.name} dir="auto">
          {layer.name}
        </h3>
        {layer.purpose && (
          <p className="fl-arch-layer-purpose is-one-line" title={layer.purpose} dir="auto">
            {layer.purpose}
          </p>
        )}
        {ghost.members !== undefined && (
          <div className="fl-arch-counts">
            <span className="fl-arch-count">{t("design.marks.members", { count: ghost.members })}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** What the draft says about one existing card: one small tag per edit, each opening its reason. */
function DraftMarks({
  bounds,
  layerId,
  marks,
  activeEditId,
  onDraftMark
}: {
  bounds: Box;
  layerId: string;
  marks: CardMark[];
  activeEditId?: string | null;
  onDraftMark?: (editId: string, action: DraftMarkAction, el: HTMLElement) => void;
}) {
  const t = useT();
  const textOf = (m: CardMark): string => {
    switch (m.kind) {
      case "rename":
        return t("design.marks.rename", { from: m.from, to: m.to });
      case "remove":
        return t("design.marks.remove");
      case "split":
        return t("design.marks.split", { count: m.parts });
      case "merge":
        return t("design.marks.merge", { name: m.name });
      case "behaviour":
        return m.what;
      case "moveIn":
        return t("design.marks.moveIn", { module: m.module });
      case "moveOut":
        return t("design.marks.moveOut", { module: m.module, to: m.to });
    }
  };
  return (
    <div
      className="fl-draft-tags fl-draft-only"
      data-testid="arch-draft-tags"
      data-layer-id={layerId}
      // Their own row inside the card, just above its counts: clear of the name, the counts and the
      // glass sheets' count bubbles on top.
      style={{ left: `${bounds.x + 18}px`, top: `${bounds.y + bounds.height - 58}px`, width: `${bounds.width - 36}px` }}
    >
      {marks.map((m) => (
        <button
          key={`${m.edit.id}:${m.kind}`}
          type="button"
          className={[
            "fl-draft-tag",
            "fl-draft-mark",
            `is-${m.kind}`,
            m.edit.kept ? "is-kept" : "",
            activeEditId === m.edit.id ? "is-draft-active" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          data-testid={`arch-draft-${m.kind}`}
          data-edit-id={m.edit.id}
          // Only the engineer's own words take their own direction; catalog text follows the interface.
          dir={m.kind === "behaviour" ? "auto" : undefined}
          title={m.edit.summary}
          aria-label={t("design.marks.openReason", { summary: m.edit.summary })}
          aria-expanded={activeEditId === m.edit.id}
          onClick={(e) => {
            e.stopPropagation();
            onDraftMark?.(m.edit.id, "open", e.currentTarget);
          }}
          onKeyDown={draftMarkKeyDown(m.edit.id, onDraftMark)}
        >
          {textOf(m)}
        </button>
      ))}
    </div>
  );
}

/** Why a call exists; a two-way call gives both reasons. */
function callReason(call: PositionedCall): string {
  return [call.why, call.whyBack].filter(Boolean).join(" · ");
}

function CallEdge({
  call,
  hovered,
  selected,
  dimmed,
  quiet,
  onJourney,
  onHover,
  onSelect,
  draft
}: {
  call: PositionedCall;
  hovered: boolean;
  selected: boolean;
  dimmed: boolean;
  /** A weak call on a busy level, or one that runs back against the flow: drawn faint until hovered. */
  quiet: boolean;
  /** The journey being shown hands off along this call, toward which of its heads. */
  onJourney: JourneyDirection | null;
  onHover: (id: string | null) => void;
  onSelect: (call: PositionedCall) => void;
  /** The draft adds this call (drawn dashed amber) or takes it away (drawn struck). */
  draft?: DraftCallKind;
}) {
  const d = callPathD(call.points, call.axis);
  const width = Math.min(4.2, 1.6 + Math.log2(1 + call.weight) * 0.6);
  const why = callReason(call);
  return (
    <g
      className={[
        "fl-arch-call",
        hovered || selected ? "is-hovered" : "",
        selected ? "is-selected" : "",
        dimmed && !selected ? "is-dimmed" : "",
        quiet && !hovered && !selected ? "is-quiet" : "",
        call.back ? "is-back" : "",
        call.both ? "is-both" : "",
        onJourney ? `is-on-journey is-journey-${onJourney}` : "",
        draft ? `is-draft-${draft}` : ""
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid={draft === "add" ? "arch-draft-call" : "arch-call"}
      data-draft={draft}
      data-from={call.fromId}
      data-to={call.toId}
      data-both={call.both ? "true" : undefined}
      data-back={call.back ? "true" : undefined}
      data-parent-id={call.parentId ?? "root"}
      data-points={call.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ")}
      onMouseEnter={() => onHover(call.id)}
      onMouseLeave={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        if (draft !== "add") onSelect(call);
      }}
    >
      <path className="fl-arch-call-hit" d={d} />
      <path
        className="fl-arch-call-line"
        d={d}
        strokeWidth={width}
        markerEnd={draft === "add" ? "url(#flArchArrowDraft)" : draft === "remove" ? "url(#flArchArrowDraftRemove)" : "url(#flArchArrow)"}
        markerStart={call.both ? "url(#flArchArrow)" : undefined}
      />
      {why && <title>{why}</title>}
    </g>
  );
}

const SYSTEM_ICONS: Record<PositionedSystemNode["node"]["kind"], LucideIcon> = {
  actor: User,
  store: Database,
  external: Cloud
};

/** A zone of the system picture: a quiet frame around what runs inside one boundary, named at its top. */
function ZoneFrame({ zone }: { zone: PositionedZone }) {
  const t = useT();
  const { bounds } = zone;
  const place = { left: `${bounds.x}px`, top: `${bounds.y}px`, width: `${bounds.width}px`, height: `${bounds.height}px` };
  return (
    <>
      <div
        className={`fl-arch-zone is-depth-${Math.min(zone.depth, 2)}`}
        data-testid="arch-zone"
        data-zone-id={zone.id}
        title={t("architecture.system.zoneTitle", { name: zone.name })}
        style={place}
      />
      {/* The caption sits above the arrows (an arrow passes behind it, never through its words). */}
      <div className="fl-arch-zone-label-frame" aria-hidden="true" style={place}>
        <span className="fl-arch-zone-caption" dir="auto">
          {zone.name}
        </span>
      </div>
    </>
  );
}

/** An actor, a store or an outside service on the system picture. */
function SystemNodeCard({
  item,
  lit,
  dimmed,
  numbers,
  selected,
  onHover,
  onSelect
}: {
  item: PositionedSystemNode;
  lit: boolean;
  dimmed: boolean;
  /** Steps of the central flow this part takes part in, while the flow is shown. */
  numbers?: string;
  selected: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const t = useT();
  const { node, bounds } = item;
  const Icon = SYSTEM_ICONS[node.kind];
  const kind = t(`architecture.system.kinds.${node.kind}`);
  const title = [t("architecture.system.nodeTitle", { kind, name: node.name }), node.purpose].filter(Boolean).join("\n");
  return (
    <div
      className={["fl-arch-sysnode", `is-${node.kind}`, lit ? "is-lit" : "", dimmed ? "is-dimmed" : "", selected ? "is-selected" : ""]
        .filter(Boolean)
        .join(" ")}
      data-testid="arch-system-node"
      data-node-id={node.id}
      data-node-kind={node.kind}
      title={title}
      aria-label={title}
      aria-pressed={selected}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(node.id);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onSelect(node.id);
      }}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      style={{ left: `${bounds.x}px`, top: `${bounds.y}px`, width: `${bounds.width}px`, height: `${bounds.height}px` }}
    >
      <Icon size={16} className="fl-arch-sysnode-icon" aria-hidden="true" />
      {numbers && (
        <span className="fl-walk-step-badge" data-testid="arch-flow-step" aria-hidden="true" dir="ltr">
          {numbers}
        </span>
      )}
      <span className="fl-arch-sysnode-text">
        <span className="fl-arch-sysnode-name" dir="auto">
          {node.name}
        </span>
        <span className="fl-arch-sysnode-kind">{kind}</span>
      </span>
    </div>
  );
}

function SystemLinkEdge({ item, lit, dimmed }: { item: PositionedSystemLink; lit: boolean; dimmed: boolean }) {
  const { link } = item;
  return (
    <g
      className={["fl-arch-syslink", link.async ? "is-async" : "", lit ? "is-lit" : "", dimmed ? "is-dimmed" : ""].filter(Boolean).join(" ")}
      data-testid="arch-system-link"
      data-from={link.from}
      data-to={link.to}
      data-evidence={link.evidence}
      data-points={item.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ")}
    >
      <path className="fl-arch-syslink-line" d={systemPathD(item.points)} markerEnd="url(#flArchArrowSystem)" />
    </g>
  );
}

/** What flows along a runtime arrow, always shown, in the space the layout kept for it. */
function SystemLinkLabel({
  item,
  lit,
  dimmed,
  title
}: {
  item: PositionedSystemLink;
  lit: boolean;
  dimmed: boolean;
  title: string;
}) {
  const { labelBox } = item;
  return (
    <span
      className={["fl-arch-syslink-label", lit ? "is-lit" : "", dimmed ? "is-dimmed" : ""].filter(Boolean).join(" ")}
      data-testid="arch-system-link-label"
      data-from={item.link.from}
      data-to={item.link.to}
      title={title}
      dir="auto"
      style={{ left: `${labelBox.x}px`, top: `${labelBox.y}px`, width: `${labelBox.width}px`, height: `${labelBox.height}px` }}
    >
      {item.link.label}
    </span>
  );
}

const SOURCE_ICONS: Record<EntrySourceKind, LucideIcon> = {
  http_route: Globe,
  ui_action: MousePointerClick,
  cli_command: SquareTerminal,
  mcp_tool: Bot,
  event_consumer: Inbox,
  scheduled_job: Clock,
  orchestrator: Play,
  caller: LogIn,
  outside: LogIn,
  more: Ellipsis
};

/** A way into the level: who or what starts it, at the leading edge, with an arrow to where it lands. */
function SourceChip({
  item,
  nameOf,
  active,
  onPick
}: {
  item: PositionedSource;
  /** A layer's name, for ways in that come from another layer. */
  nameOf: (layerId: string) => string;
  active: boolean;
  onPick: (item: PositionedSource) => void;
}) {
  const t = useT();
  const { source, bounds } = item;
  const Icon = SOURCE_ICONS[source.kind];
  const isCaller = source.kind === "caller";
  const labelOf = (s: EntrySource): string => {
    switch (s.kind) {
      case "caller":
        return t("architecture.entry.from", { name: nameOf(s.callerId ?? "") });
      case "more":
        return t("architecture.entry.more", { count: s.members?.length ?? 0 });
      default:
        return t(`architecture.entry.sources.${s.kind}`);
    }
  };
  const label = labelOf(source);
  const title =
    source.kind === "caller"
      ? t("architecture.entry.callerTitle", { name: nameOf(source.callerId ?? "") })
      : source.kind === "outside"
        ? t("architecture.entry.outsideTitle")
        : source.kind === "more"
          ? t("architecture.entry.moreTitle", { names: (source.members ?? []).map(labelOf).join(", ") })
          : t("architecture.entry.sourceTitle", { label, count: source.weight });
  return (
    <button
      type="button"
      className={["fl-arch-source", isCaller ? "is-caller" : "is-trigger", active ? "is-active" : ""]
        .filter(Boolean)
        .join(" ")}
      data-testid="arch-entry-source"
      data-source-kind={source.kind}
      data-source-id={source.id}
      data-caller-id={source.callerId}
      data-targets={source.targets.join(" ")}
      data-parent-id={item.parentId ?? "root"}
      title={title}
      aria-label={title}
      style={{
        left: `${bounds.x}px`,
        top: `${bounds.y}px`,
        width: `${bounds.width}px`,
        height: `${bounds.height}px`
      }}
      onClick={(e) => {
        e.stopPropagation();
        onPick(item);
      }}
    >
      <Icon size={14} className="fl-arch-source-icon" aria-hidden="true" />
      <span className="fl-arch-source-label" dir="auto">
        {label}
      </span>
    </button>
  );
}

function EntryLinkEdge({ link, state }: { link: PositionedEntryLink; state: "active" | "dimmed" | null }) {
  return (
    <g
      className={["fl-arch-entry-link", link.quiet ? "is-quiet" : "", state ? `is-${state}` : ""]
        .filter(Boolean)
        .join(" ")}
      data-testid="arch-entry-link"
      data-source-id={link.sourceId}
      data-to={link.toId}
      data-quiet={link.quiet ? "true" : undefined}
      data-parent-id={link.parentId ?? "root"}
      data-points={link.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ")}
    >
      <path className="fl-arch-entry-line" d={callPathD(link.points, link.axis)} markerEnd="url(#flArchArrowEntry)" />
    </g>
  );
}

/**
 * Which way a journey's hand-offs run along a call: toward its `to` end, back toward its `from` end
 * (only a two-way call carries that), both, or not at all.
 */
function journeyAlong(call: PositionedCall, handoffs: ReadonlySet<string> | undefined): JourneyDirection | null {
  if (!handoffs) return null;
  const forward = handoffs.has(`${call.fromId}->${call.toId}`);
  const backward = call.both && handoffs.has(`${call.toId}->${call.fromId}`);
  return forward && backward ? "both" : forward ? "end" : backward ? "start" : null;
}

type JourneyDirection = "end" | "start" | "both";

/** A level is busy when it has many more calls than layers; its weak calls then stay faint. */
const BUSY_CALLS_PER_LAYER = 1.5;
/** On a busy level, calls lighter than this share of the heaviest one are drawn faint. */
const QUIET_WEIGHT_SHARE = 0.25;

function diffClass(status: DiffStatus | undefined): string {
  return status && status !== "unchanged" ? `is-${status}` : "";
}

/** True when the call starts or ends at `layerId`. */
function callTouches(call: PositionedCall, layerId: string | null): boolean {
  return Boolean(layerId) && (call.fromId === layerId || call.toId === layerId);
}

const SECTION_CAPTION_WIDTH = 110;
const SECTION_CAPTION_HEIGHT = 24;
/** Notes stay this far inside an open layer's frame. */
const FRAME_INSET = 8;
/** At the top level, notes may sit this far outside the cards' union (still within the fit). */
const TOP_LEVEL_NOTE_MARGIN = 48;
const WALL = 100_000;

/** Height of the "Starts here" tag and the step numbers that sit on a card's top edge. */
const ENTRY_MARK_HEIGHT = 22;

/** The band along a card's top edge its "Starts here" tag or step number takes. */
function entryMarkBox(b: Box): Box {
  return { x: b.x, y: b.y - ENTRY_MARK_HEIGHT / 2, width: b.width, height: ENTRY_MARK_HEIGHT };
}

function insetBox(b: Box, by: number): Box {
  return { x: b.x + by, y: b.y + by, width: b.width - by * 2, height: b.height - by * 2 };
}

/** Four obstacles that fence everything outside `region`. */
function wallsAround(region: Box): MapObstacle[] {
  const { x, y, width, height } = region;
  return [
    { id: "wall:top", bounds: { x: x - WALL, y: y - WALL, width: width + WALL * 2, height: WALL } },
    { id: "wall:bottom", bounds: { x: x - WALL, y: y + height, width: width + WALL * 2, height: WALL } },
    { id: "wall:left", bounds: { x: x - WALL, y, width: WALL, height } },
    { id: "wall:right", bounds: { x: x + width, y, width: WALL, height } }
  ];
}

/** The part of an open layer the call labels must not cover: its title and purpose. */
const OPEN_HEADER_BAND = 96;
/** Neighbouring layers shown as pills while dived. */
const MAX_NEIGHBOURS = 4;
const LABEL_CHAR_WIDTH = 6.6;
/** The "A uses B" line is bold, so each character runs wider. */
const LABEL_BOLD_CHAR_WIDTH = 7.4;
/** Padding plus the 1px border on each side. */
const LABEL_PAD_X = 24;
const LABEL_PAD_Y = 14;
const LABEL_LINE_HEIGHT = 16;
const LABEL_ONE_LINE_MAX = 300;
const LABEL_MAX_WIDTH = 340;

interface CallLabelPlacement {
  left: number;
  top: number;
  width: number;
  height: number;
  /** False when no free spot exists and the label sits on its arrow anyway (it is hover-only). */
  placed: boolean;
}

/**
 * Where a call's label goes: which way it goes on the first line, then why (one line when short,
 * two otherwise), on the arrow when that spot is free, else in the nearest free space around it.
 */
function placeCallLabel(
  call: PositionedCall,
  text: { uses: string; why: string },
  obstacles: SheetBox[]
): CallLabelPlacement {
  const usesWidth = Math.min(
    LABEL_MAX_WIDTH,
    stripBidiIsolates(text.uses).length * LABEL_BOLD_CHAR_WIDTH + LABEL_PAD_X
  );
  const whyWidth = text.why.length * LABEL_CHAR_WIDTH;
  const whyLines = text.why ? (whyWidth + LABEL_PAD_X <= LABEL_ONE_LINE_MAX ? 1 : 2) : 0;
  const whyBox =
    whyLines === 0 ? 0 : whyLines === 1 ? whyWidth + LABEL_PAD_X : Math.min(LABEL_MAX_WIDTH, whyWidth / 2 + LABEL_PAD_X + 12);
  const width = Math.round(Math.max(usesWidth, whyBox));
  const height = (1 + whyLines) * LABEL_LINE_HEIGHT + LABEL_PAD_Y;
  const center = { left: call.labelAt.x - width / 2, top: call.labelAt.y - height / 2 };
  const box = (s: { left: number; top: number }): SheetBox => ({
    left: s.left,
    top: s.top,
    right: s.left + width,
    bottom: s.top + height
  });
  if (!obstacles.some((o) => intersects(box(center), o))) {
    return { ...center, width, height, placed: true };
  }
  const anchor: SheetBox = {
    left: call.labelAt.x - 6,
    top: call.labelAt.y - 6,
    right: call.labelAt.x + 6,
    bottom: call.labelAt.y + 6
  };
  const spot = findSpotAroundAnchor(anchor, width, height, obstacles);
  return spot ? { ...spot, width, height, placed: true } : { ...center, width, height, placed: false };
}

/** The selected item's box and the boxes of the layers it calls or is called by. */
function resolveSelectionFocus(
  selected: SelectedElement,
  layout: ArchitectureLayoutResult,
  centralFlow?: SystemFlow
): { selected: Box; neighbours: Box[]; softNeighbours?: boolean; lead?: Box[] } | null {
  if (selected.kind === "layer") {
    const item = layout.layers.find((l) => l.id === selected.id);
    if (!item) return null;
    const neighbourIds = new Set(
      layout.calls
        .filter((c) => c.fromId === selected.id || c.toId === selected.id)
        .map((c) => (c.fromId === selected.id ? c.toId : c.fromId))
    );
    return {
      selected: item.bounds,
      neighbours: layout.layers
        .filter((l) => l.parentId === item.parentId && neighbourIds.has(l.id))
        .map((l) => l.bounds),
      // Where the layer is entered from stays in view with it.
      lead: layout.sources
        .filter((s) => s.parentId === item.parentId && s.source.targets.includes(item.id))
        .map((s) => s.bounds)
    };
  }
  if (selected.kind === "scenario") {
    const chip = layout.flowChips.find(
      (c) => c.flowId === selected.id && c.layerId === layout.focusId
    );
    if (!chip) return null;
    // The journey's path on this level, and where it comes in, stay in view beside the card.
    const level = layout.layers.filter((l) => l.parentId === layout.focusId && !l.open);
    const path = journeyPath(selected.id, level.map((l) => l.layer)).visits;
    const pathBoxes = level.filter((l) => path.includes(l.id)).map((l) => l.bounds);
    const sourceBoxes = layout.sources
      .filter((s) => s.parentId === layout.focusId && path[0] && s.source.targets.includes(path[0]))
      .map((s) => s.bounds);
    return { selected: chip.bounds, neighbours: [...pathBoxes, ...sourceBoxes], softNeighbours: true };
  }
  const call = selected.kind === "edge" ? parseArchCallSelection(selected.id) : null;
  if (call) {
    // A call is shown with both of its ends.
    const ends = layout.layers.filter((l) => l.id === call.fromId || l.id === call.toId).map((l) => l.bounds);
    const union = unionBoxes(ends);
    return union ? { selected: union, neighbours: [] } : null;
  }
  if (selected.kind === "system-node" && layout.focusId === null) {
    // A store or outside service is shown with what it is joined to.
    const node = layout.systemNodes.find((n) => n.node.id === selected.id);
    if (!node) return null;
    const joined = new Set(layout.systemLinks.filter((l) => l.link.from === selected.id || l.link.to === selected.id).flatMap((l) => [l.link.from, l.link.to]));
    const neighbours = [...layout.layers.filter((l) => joined.has(l.id)).map((l) => l.bounds), ...layout.systemNodes.filter((n) => n !== node && joined.has(n.node.id)).map((n) => n.bounds)];
    return { selected: node.bounds, neighbours, softNeighbours: true };
  }
  if (selected.kind === "system-flow" && centralFlow && layout.focusId === null) {
    // The step shown is kept clear of the card: both of its ends, and its arrow's label.
    const step = centralFlow.steps[Math.max(0, Math.min(centralFlow.steps.length - 1, selected.step))];
    if (!step) return null;
    const ids = new Set([step.from, step.to]);
    const ends = [
      ...layout.layers.filter((l) => ids.has(l.id)).map((l) => l.bounds),
      ...layout.systemNodes.filter((n) => ids.has(n.node.id)).map((n) => n.bounds)
    ];
    const label = layout.systemLinks.find((l) => ids.has(l.link.from) && ids.has(l.link.to) && l.link.from !== l.link.to)?.labelBox;
    const union = unionBoxes(label ? [...ends, label] : ends);
    return union ? { selected: union, neighbours: [] } : null;
  }
  return null;
}

export const ArchitectureMap = memo(function ArchitectureMap({
  snapshot,
  model,
  scenarios,
  focusPath,
  selected,
  navigationSeq,
  onDive,
  onGoUp,
  onSelectElement,
  onOpenNodeCode,
  overlays,
  onContextMenu,
  draft = null,
  showDraft = true,
  activeEditId = null,
  onDraftMark,
  onDraftTweak,
  onDraftConnecting,
  walk = null,
  highlightedCall = null
}: ArchitectureMapProps) {
  const t = useT();
  const { dir } = useI18n();
  const rtl = dir === "rtl";
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const planeRef = useRef<HTMLDivElement | null>(null);
  const hintPillRef = useRef<HTMLDivElement | null>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement | null>(null);
  const cameraRef = useRef<SpringCameraController | null>(null);
  const { insets, refitInsets, viewportWidth, viewportHeight, zoomSlot, rightPanelInset, bottomPanelInset } =
    useChromeSafeZone();
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
  const cardCameraRef = useRef(createCardCameraMemory());

  const [hoveredCallId, setHoveredCallId] = useState<string | null>(null);
  const [hoveredFlowId, setHoveredFlowId] = useState<string | null>(null);
  // Where the pointer was at its last move, seen after the map's own handlers: a move reported at
  // the same place is the map moving under the pointer, not the pointer moving.
  const pointerAt = useRef({ x: Number.NaN, y: Number.NaN });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerAt.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);
  const [hoveredLayerId, setHoveredLayerId] = useState<string | null>(null);
  const [allFlowsLayerIds, setAllFlowsLayerIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );

  const scenarioById = useMemo(() => new Map(scenarios.map((s) => [s.id, s])), [scenarios]);
  const knownFlowIds = useMemo(() => new Set(scenarioById.keys()), [scenarioById]);
  const nodeByFile = useMemo(() => {
    const map = new Map<string, { id: string; diffStatus: DiffStatus }>();
    for (const n of snapshot.nodes) {
      if (n.kind === "external" || !n.filePath) continue;
      const p = n.filePath.replace(/\\/g, "/");
      const prev = map.get(p);
      if (!prev || (prev.diffStatus === "unchanged" && n.diffStatus !== "unchanged")) {
        map.set(p, { id: prev?.id ?? n.id, diffStatus: n.diffStatus });
      }
    }
    return map;
  }, [snapshot.nodes]);

  // The draft joins the drawn tree: its new cards and calls get a real place. It stays in the
  // layout while "Now" is shown, so comparing never moves a card or the camera.
  const modelIndex = useMemo(() => indexArchitecture(model.layers), [model.layers]);
  const projection = useMemo(
    () => projectDraft(model.layers, draft, modelIndex),
    [model.layers, draft, modelIndex]
  );
  // Parts elsewhere the draft also needs: a card shows how many it is or holds.
  const alsoCounts = useMemo(
    () => (draft && !draft.stale && draft.alsoAffects?.length ? alsoAffectedCounts(modelIndex, draft.alsoAffects.filter((a) => !a.earlier).map((a) => a.layerId)) : null),
    [draft, modelIndex]
  );

  // The draft adds or takes away one direction of a call: that call keeps its own arrow, and the
  // calls it adds are drawn on top of the flow order, never reshuffling it while the user edits.
  // Keyed by content: the projection is rebuilt on every draft or glass-layer change, and a new set
  // each time would lay the whole map out again (and re-place every glass note) for nothing.
  const plannedCallList = [...projection.calls.keys()].sort().join("|");
  const draftCallList = [...projection.calls]
    .filter(([, p]) => p.kind === "add")
    .map(([key]) => key)
    .sort()
    .join("|");
  const draftLayerList = [...projection.ghosts.keys()].sort().join("|");
  const plannedCallKeys = useMemo(() => new Set(plannedCallList ? plannedCallList.split("|") : []), [plannedCallList]);
  const draftCallKeys = useMemo(() => new Set(draftCallList ? draftCallList.split("|") : []), [draftCallList]);
  const draftLayerIds = useMemo(() => new Set(draftLayerList ? draftLayerList.split("|") : []), [draftLayerList]);
  const maxPerRow = viewportWidth < NARROW_VIEWPORT ? 2 : 4;
  // The map area between the chrome rows (without the panels that open on demand), rounded so
  // small resizes keep the layout.
  const baseInsets = getChromeSafeInsets(viewportWidth, viewportHeight);
  const screenWidth = Math.round((viewportWidth - baseInsets.left - baseInsets.right) / 40) * 40;
  const screenHeight = Math.round((viewportHeight - baseInsets.top - baseInsets.bottom) / 40) * 40;
  const screen = useMemo(
    () => ({ width: Math.max(320, screenWidth), height: Math.max(240, screenHeight) }),
    [screenWidth, screenHeight]
  );
  // The system picture is laid out off the main thread; the map lays itself out again when it lands.
  const [systemLayoutVersion, systemLayoutLanded] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onSystemLayout(systemLayoutLanded), []);
  const layout: ArchitectureLayoutResult = useMemo(
    () =>
      computeArchitectureLayout({
        layers: projection.layers,
        focusPath,
        knownFlowIds,
        allFlowsLayerIds,
        maxPerRow,
        screen,
        scenarioById,
        rtl,
        separateCalls: plannedCallKeys,
        draftCalls: draftCallKeys,
        draftLayers: draftLayerIds,
        system: model.system
      }),
    [
      projection.layers,
      focusPath,
      knownFlowIds,
      allFlowsLayerIds,
      maxPerRow,
      screen,
      scenarioById,
      rtl,
      plannedCallKeys,
      draftCallKeys,
      draftLayerIds,
      model.system,
      systemLayoutVersion
    ]
  );
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const flowCountOf = useCallback(
    (layer: ArchitectureLayerNode) => layer.flows.filter((f) => knownFlowIds.has(f)).length,
    [knownFlowIds]
  );

  // Camera ---------------------------------------------------------------------------------
  const levelFitZoomRef = useRef(1);
  const lastPctRef = useRef(-1);
  const applyFrame = useCallback((state: CameraState) => {
    const plane = planeRef.current;
    if (plane) {
      plane.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) scale(${state.zoom.toFixed(4)})`;
    }
  }, []);

  useLayoutEffect(() => {
    let clearTimer: number | null = null;
    const cam = createSpringCameraController({
      initial: { x: 0, y: 0, zoom: 1 },
      onMotionStart: () => {
        if (clearTimer !== null) window.clearTimeout(clearTimer);
        clearTimer = null;
        document.documentElement.classList.add("fl-map-interacting");
        viewportRef.current?.classList.add("is-interacting");
      },
      onApplyFrame: applyFrame,
      onSettle: (settled) => {
        if (clearTimer !== null) window.clearTimeout(clearTimer);
        clearTimer = window.setTimeout(() => {
          clearTimer = null;
          document.documentElement.classList.remove("fl-map-interacting");
          viewportRef.current?.classList.remove("is-interacting");
        }, 600);
        const vp = viewportRef.current;
        if (vp) vp.dataset.camZoom = settled.zoom.toFixed(4);
        const pct = Math.round((settled.zoom / Math.max(0.05, levelFitZoomRef.current)) * 100);
        if (zoomReadoutRef.current && pct !== lastPctRef.current) {
          lastPctRef.current = pct;
          zoomReadoutRef.current.textContent = `${pct}%`;
        }
      }
    });
    cameraRef.current = cam;
    return () => {
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      document.documentElement.classList.remove("fl-map-interacting");
      cam.dispose();
      cameraRef.current = null;
      didInitialFitRef.current = false;
    };
  }, [applyFrame]);

  const fitFocus = useCallback(
    (immediate: boolean) => {
      const cam = cameraRef.current;
      if (!cam) return;
      const cur = layoutRef.current;
      const vw = viewportWidth || window.innerWidth;
      const vh = viewportHeight || window.innerHeight;
      cam.setContentBounds(cur.worldBounds, vw, vh);
      levelFitZoomRef.current = cam.fitWorldBounds(cur.focusBounds, vw, vh, {
        padding: cur.focusId ? 0.02 : 0.04,
        maxZoom: MAX_FIT_ZOOM,
        minZoom: 0.08,
        insets: insetsRef.current,
        immediate
      });
    },
    [viewportWidth, viewportHeight]
  );

  // Keep the card you dived into under the camera while the map re-lays out around it, then fly.
  const prevLayoutRef = useRef<ArchitectureLayoutResult | null>(null);
  const didInitialFitRef = useRef(false);
  const focusKey = `${layout.focusId ?? "root"}:${Math.round(layout.focusBounds.width)}x${Math.round(
    layout.focusBounds.height
  )}:${navigationSeq}`;
  const lastFocusKeyRef = useRef("");
  useLayoutEffect(() => {
    const cam = cameraRef.current;
    const prev = prevLayoutRef.current;
    prevLayoutRef.current = layout;
    if (!cam) return;
    if (!didInitialFitRef.current) {
      didInitialFitRef.current = true;
      lastFocusKeyRef.current = focusKey;
      fitFocus(true);
      return;
    }
    let shifted = false;
    const exit = prev && prev !== layout ? findLevelExitAnchor(prev, layout) : null;
    if (exit) {
      // Leaving a level: the card you were in takes over the screen rect of its open shell, so
      // the zoom out below is one continuous morph instead of a swap to a small card.
      cam.setImmediate(coverScreenRect(cam.getState(), exit.before, exit.after));
      shifted = true;
    } else if (prev && prev !== layout) {
      const anchorId = layout.focusId ?? prev.focusId;
      const before = anchorId ? prev.layers.find((l) => l.id === anchorId) : undefined;
      const after = anchorId ? layout.layers.find((l) => l.id === anchorId) : undefined;
      const dx = before && after ? after.bounds.x - before.bounds.x : 0;
      const dy = before && after ? after.bounds.y - before.bounds.y : 0;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        const s = cam.getState();
        cam.setImmediate({ x: s.x - dx * s.zoom, y: s.y - dy * s.zoom, zoom: s.zoom });
        shifted = true;
      }
    }
    if (lastFocusKeyRef.current === focusKey && !shifted) return;
    lastFocusKeyRef.current = focusKey;
    fitFocus(false);
  }, [layout, focusKey, fitFocus]);

  // Re-fit when the chrome or the window changes. Docked panels are left out: opening or closing
  // the Layers panel never moves the camera, and the contextual card's band (right in LTR, left
  // in RTL) only reveals the selection (below); closing the card flies back to the camera from
  // before it opened, or re-fits to the full free area when the camera was panned, zoomed or
  // re-fitted while it was open.
  const base = refitInsets;
  const insetsKey = `${viewportWidth}x${viewportHeight}:${base.top}:${base.right}:${base.bottom}:${base.left}`;
  const lastInsetsKeyRef = useRef(insetsKey);
  const lastPanelInsetRef = useRef(rightPanelInset);
  useEffect(() => {
    const panelOpened = lastPanelInsetRef.current === 0 && rightPanelInset > 0;
    const panelClosed = lastPanelInsetRef.current > 0 && rightPanelInset === 0;
    lastPanelInsetRef.current = rightPanelInset;
    const baseChanged = lastInsetsKeyRef.current !== insetsKey;
    lastInsetsKeyRef.current = insetsKey;
    const cam = cameraRef.current;
    if (!cam || !didInitialFitRef.current) return;
    if (panelOpened) rememberCameraBeforeCard(cardCameraRef.current, cam);
    if (panelClosed && !baseChanged) {
      restoreCameraAfterCard(cardCameraRef.current, cam, () => fitFocus(false));
      return;
    }
    if (panelClosed) forgetCardCamera(cardCameraRef.current);
    if (baseChanged) fitFocus(false);
  }, [insetsKey, rightPanelInset, fitFocus]);

  // A selection that never opened the card (the code view hides it) leaves nothing to restore.
  useEffect(() => {
    if (!selected && rightPanelInset === 0) forgetCardCamera(cardCameraRef.current);
  }, [selected, rightPanelInset]);

  // Keep the selected item and the layers it calls or is called by clear of the contextual
  // card and of a panel above the bottom bar (an answer growing over it): the smallest pan that
  // brings them into the free area, once per selection and panel size.
  const revealKey = selected ? `${JSON.stringify(selected)}|${rightPanelInset}|${bottomPanelInset}` : "";
  const lastRevealKeyRef = useRef("");
  useEffect(() => {
    if (!revealKey || revealKey === lastRevealKeyRef.current) {
      lastRevealKeyRef.current = revealKey;
      return;
    }
    lastRevealKeyRef.current = revealKey;
    const cam = cameraRef.current;
    if (!cam || !selected || !didInitialFitRef.current) return;
    const focus = resolveSelectionFocus(selected, layoutRef.current, model.system?.centralFlow);
    if (!focus) return;
    rememberCameraBeforeCard(cardCameraRef.current, cam);
    const vw = viewportWidth || window.innerWidth;
    const vh = viewportHeight || window.innerHeight;
    const safe = insetsRef.current;
    const lead = unionBoxes([focus.selected, ...(focus.lead ?? [])]) ?? focus.selected;
    const union = unionBoxes([lead, ...focus.neighbours]) ?? lead;
    const zoomToFit = (b: Box) =>
      Math.min(
        (vw - safe.left - safe.right - REVEAL_MARGIN * 2) / Math.max(1, b.width),
        (vh - safe.top - safe.bottom - REVEAL_MARGIN * 2) / Math.max(1, b.height)
      );
    const fitZoom = zoomToFit(union);
    const zoom = cam.getState().zoom;
    // A journey's path is shown only when it fits without shrinking the map much; else just the chip.
    if (focus.softNeighbours && fitZoom < zoom * SOFT_REVEAL_ZOOM_SHARE) {
      cam.revealWorldRect(focus.selected, vw, vh, safe, REVEAL_MARGIN);
    } else if (fitZoom >= zoom) {
      cam.revealWorldRect(union, vw, vh, safe, REVEAL_MARGIN);
    } else if (fitZoom >= MIN_REVEAL_ZOOM) {
      // Zoom out only as far as needed for the item and its neighbours to fit beside the card.
      cam.fitWorldBounds(union, vw, vh, { padding: 0, maxZoom: fitZoom, minZoom: fitZoom, insets: safe });
    } else if (zoomToFit(lead) >= zoom) {
      // Not everything fits: keep the layer with where it is entered from, the leading edge.
      cam.revealWorldRect(lead, vw, vh, safe, REVEAL_MARGIN);
    } else if (zoomToFit(lead) >= MIN_REVEAL_ZOOM) {
      const leadZoom = zoomToFit(lead);
      cam.fitWorldBounds(lead, vw, vh, { padding: 0, maxZoom: leadZoom, minZoom: leadZoom, insets: safe });
    } else {
      cam.revealWorldRect(focus.selected, vw, vh, safe, REVEAL_MARGIN);
    }
    noteCardCameraMove(cardCameraRef.current, cam);
  }, [revealKey, selected, viewportWidth, viewportHeight]);

  // Wheel: pan, or ctrl/pinch zoom that dives into the sub-layer under the cursor ---------------
  const callbacksRef = useRef({ onDive, onGoUp });
  const zoomGestureRef = useRef<ZoomGesture>(null);
  callbacksRef.current = { onDive, onGoUp };
  const updateHint = useCallback((text: string | null) => {
    const el = hintPillRef.current;
    if (!el) return;
    if (!text) {
      el.style.opacity = "0";
      el.dataset.active = "0";
      return;
    }
    if (el.textContent !== text) el.textContent = text;
    el.style.opacity = "1";
    el.dataset.active = "1";
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    let enterResist = 0;
    let exitResist = 0;
    let lastFire = 0;
    let lastWheel = 0;
    let lastDir = 0;
    let armed = true;
    const onWheel = (e: WheelEvent) => {
      const scrollable = (e.target as HTMLElement | null)?.closest?.(
        "[data-scrollable='true']"
      ) as HTMLElement | null;
      if (
        scrollable &&
        !e.ctrlKey &&
        !e.metaKey &&
        scrollable.scrollHeight > scrollable.clientHeight
      ) {
        return;
      }
      e.preventDefault();
      const cam = cameraRef.current;
      if (!cam) return;
      if (!(e.ctrlKey || e.metaKey)) {
        const mult = e.deltaMode === 1 ? 22 : 1;
        cam.panBy(-(e.shiftKey ? e.deltaY : e.deltaX) * mult, -(e.shiftKey ? 0 : e.deltaY) * mult);
        return;
      }
      const sx = e.clientX;
      const sy = e.clientY;
      const delta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      const now = performance.now();
      const dir = delta < 0 ? 1 : delta > 0 ? -1 : 0;
      if (now - lastWheel > 380 || (dir !== 0 && dir !== lastDir)) armed = true;
      lastWheel = now;
      lastDir = dir;
      if (!armed) return;
      const cur = cam.getState();
      const factor = Math.exp(-delta * 0.0014);
      const rel = (cur.zoom * factor) / Math.max(0.05, levelFitZoomRef.current);
      const lay = layoutRef.current;

      if (delta < 0 && rel > DIVE_IN_REL_ZOOM) {
        const wx = (sx - cur.x) / cur.zoom;
        const wy = (sy - cur.y) / cur.zoom;
        const hit = lay.layers.find(
          (l) =>
            l.parentId === lay.focusId &&
            !l.open &&
            !isGhostLayerId(l.id) &&
            wx >= l.bounds.x &&
            wx <= l.bounds.x + l.bounds.width &&
            wy >= l.bounds.y &&
            wy <= l.bounds.y + l.bounds.height
        );
        if (hit) {
          exitResist = 0;
          enterResist += Math.min(0.55, Math.abs(delta) * RESIST_STEP);
          cam.zoomAtScreenPoint(1 + (factor - 1) * 0.26, sx, sy);
          if (enterResist >= 1 && now - lastFire > 450) {
            enterResist = 0;
            armed = false;
            lastFire = now;
            updateHint(null);
            zoomGestureRef.current = { direction: "in", at: now };
            callbacksRef.current.onDive(hit.id);
          } else {
            updateHint(translate("architecture.hintZoomInToEnter", { name: hit.layer.name }));
          }
          return;
        }
      }
      if (delta > 0 && lay.focusId && rel < GO_UP_REL_ZOOM) {
        enterResist = 0;
        exitResist += Math.min(0.55, Math.abs(delta) * RESIST_STEP);
        cam.zoomAtScreenPoint(1 - (1 - factor) * 0.26, sx, sy);
        if (exitResist >= 1 && now - lastFire > 450) {
          exitResist = 0;
          armed = false;
          lastFire = now;
          updateHint(null);
          zoomGestureRef.current = { direction: "out", at: now };
          callbacksRef.current.onGoUp();
        } else {
          updateHint(translate("architecture.hintZoomOutToGoUp"));
        }
        return;
      }
      enterResist = Math.max(0, enterResist - 0.35);
      exitResist = Math.max(0, exitResist - 0.35);
      if (enterResist < 0.1 && exitResist < 0.1) updateHint(null);
      cam.zoomAtScreenPoint(factor, sx, sy);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [updateHint]);

  // Drag to pan; a click on empty map clears the selection ---------------------------------------
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, moved: false });
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, .fl-arch-layer-card, .fl-arch-open-head, .fl-arch-sysnode")) {
      return;
    }
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st.active) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    if (Math.hypot(dx, dy) > 3) st.moved = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    cameraRef.current?.panBy(dx, dy);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st.active) return;
    st.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Capture may already be gone.
    }
    if (!st.moved) onSelectElement(null);
  };

  const zoomBy = (factor: number) => {
    const cam = cameraRef.current;
    if (!cam) return;
    const cx = insets.left + (viewportWidth - insets.left - insets.right) / 2;
    const cy = insets.top + (viewportHeight - insets.top - insets.bottom) / 2;
    cam.zoomAtScreenPoint(factor, cx, cy);
  };

  const handleSelectLayer = useCallback(
    (id: string) => onSelectElement({ kind: "layer", id }),
    [onSelectElement]
  );
  const selectSystemNode = useCallback((id: string) => onSelectElement({ kind: "system-node", id }), [onSelectElement]);

  // Context menu: right-click anywhere on the map, or the menu key / Shift+F10 on a focused card.
  const onContextMenuRef = useRef(onContextMenu);
  onContextMenuRef.current = onContextMenu;
  const lastKeyboardMenuRef = useRef(0);
  const handleKeyboardMenu = useCallback((layerId: string, el: HTMLElement) => {
    lastKeyboardMenuRef.current = performance.now();
    const at = keyboardMenuPoint(el);
    const target: MapMenuTarget = { kind: "layer", layerId };
    onContextMenuRef.current?.({ target, ...at, invoker: el });
  }, []);
  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!onContextMenu || !target) return;
    // Text fields keep the browser's own menu (paste, spell check).
    if (target.closest("input, textarea, [contenteditable='true']")) return;
    e.preventDefault();
    // The menu key also fires a native contextmenu right after the keydown that already opened it.
    if (performance.now() - lastKeyboardMenuRef.current < 400) return;
    // A draft mark is not a place on the map: its menu is the level's.
    const onDraftMark = target.closest(".fl-draft-only, [data-testid='arch-draft-call']");
    const frame = onDraftMark ? null : target.closest<HTMLElement>("[data-testid='arch-layer']");
    // Inside the frame of the layer you are in, only its header stands for the layer itself.
    const card = frame?.dataset.open === "true" && !target.closest(".fl-arch-open-head") ? null : frame;
    const call = target.closest<SVGElement>("[data-testid='arch-call']");
    const mod = target.closest<HTMLElement>("[data-testid='arch-module']");
    const element = mod ?? card ?? call;
    const fromKeyboard = e.clientX === 0 && e.clientY === 0 && element;
    const at = fromKeyboard ? keyboardMenuPoint(element) : { x: e.clientX, y: e.clientY };
    // Focus goes back where it was before the menu opened (the card itself only from the keyboard).
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const invoker = fromKeyboard ? (card ?? active) : active;
    if (mod?.dataset.modulePath && mod.dataset.layerId) {
      onContextMenu({
        target: { kind: "module", layerId: mod.dataset.layerId, path: mod.dataset.modulePath },
        ...at,
        invoker
      });
    } else if (card?.dataset.layerId) {
      onContextMenu({ target: { kind: "layer", layerId: card.dataset.layerId }, ...at, invoker });
    } else if (call?.dataset.from && call.dataset.to) {
      onContextMenu({
        target: { kind: "call", fromId: call.dataset.from, toId: call.dataset.to, both: call.dataset.both === "true" },
        ...at,
        invoker
      });
    } else {
      onContextMenu({ target: { kind: "empty", parentId: layout.focusId }, ...at, invoker });
    }
  };

  const selectedLayerId = selected?.kind === "layer" ? selected.id : null;
  const selectedCallId = selected?.kind === "edge" && selected.id.startsWith(ARCH_CALL_PREFIX) ? selected.id.slice(ARCH_CALL_PREFIX.length) : null;
  const handleSelectCall = useCallback(
    (call: PositionedCall) => {
      const name = (id: string) => modelIndex.byId.get(id)?.name ?? id;
      // On a two-way arrow this is one of its calls; the card offers the other.
      onSelectElement({
        kind: "edge",
        id: archCallSelectionId(call.fromId, call.toId),
        label: translate("mapMenu.callTitle", { from: name(call.fromId), to: name(call.toId) }),
        summary: call.why
      });
    },
    [modelIndex, onSelectElement]
  );
  const selectedFlowId = selected?.kind === "scenario" ? selected.id : null;
  const highlightFlowId = walk?.flowId ?? hoveredFlowId ?? selectedFlowId;
  const selectedNodeId = selected?.kind === "node" ? selected.id : null;

  const focusId = layout.focusId;
  // While dived only the layer you are in and its sub-layers are drawn; the rest of the map is the
  // blurred backdrop and the neighbour pills.
  const visibleLayers = focusId
    ? layout.layers.filter((l) => l.id === focusId || l.parentId === focusId)
    : layout.layers;
  const visibleCalls = focusId ? layout.calls.filter((c) => c.parentId === focusId) : layout.calls;
  const inFocus = <T extends { layerId: string }>(items: T[]) =>
    focusId ? items.filter((i) => i.layerId === focusId) : items;
  const visibleSections = inFocus(layout.sections);
  const visiblePlaceholders = inFocus(layout.placeholders);
  const visibleChips = inFocus(layout.flowChips);
  const visibleModules = inFocus(layout.modules);
  const visibleSources = useMemo(() => layout.sources.filter((s) => s.parentId === focusId), [layout, focusId]);
  const visibleEntryLinks = useMemo(
    () => layout.entryLinks.filter((l) => l.parentId === focusId),
    [layout, focusId]
  );
  // The system picture belongs to the top level: while dived it recedes with the rest of the map.
  const [hoveredSystem, setHoveredSystem] = useState<SystemHover | null>(null);
  const systemNodes = focusId ? [] : layout.systemNodes;
  const systemLinks = focusId ? [] : layout.systemLinks;
  const zones = focusId ? [] : layout.zones;
  // A pointer that left a node during a switch, a refresh or a dive never sent its leave: a hover
  // counts only on the picture it was made on, so a stale one can't dim the whole picture.
  const pictureIdentity = `${model.signature}:${model.systemFingerprint ?? ""}:${focusId ?? ""}`;
  const hoveredSystemNode = liveSystemHover(hoveredSystem, pictureIdentity, systemNodes.map((n) => n.node.id));
  const onSystemHover = useCallback(
    (id: string | null) => setHoveredSystem(id ? { id, picture: pictureIdentity } : null),
    [pictureIdentity]
  );
  const systemFocus = hoveredSystemNode ?? hoveredLayerId ?? selectedLayerId ?? null;
  // The central flow, told on the picture: each part numbered with its steps, the shown hand-off lit.
  const centralFlow = focusId ? undefined : model.system?.centralFlow;
  const flowStep =
    selected?.kind === "system-flow" && centralFlow && centralFlow.steps.length > 0
      ? centralFlow.steps[Math.max(0, Math.min(centralFlow.steps.length - 1, selected.step))]
      : undefined;
  const flowNumbers = useMemo(() => {
    const numbers = new Map<string, number[]>();
    if (!flowStep || !centralFlow) return numbers;
    centralFlow.steps.forEach((s, i) => {
      for (const id of new Set([s.from, s.to])) numbers.set(id, [...(numbers.get(id) ?? []), i + 1]);
    });
    return numbers;
  }, [flowStep, centralFlow]);
  const onFlowStep = (id: string) => Boolean(flowStep) && (flowStep!.from === id || flowStep!.to === id);
  const linkLit = (item: PositionedSystemLink) =>
    flowStep
      ? (item.link.from === flowStep.from && item.link.to === flowStep.to) || (item.link.from === flowStep.to && item.link.to === flowStep.from)
      : linkTouches(item, systemFocus);
  const linkDimmed = (item: PositionedSystemLink) => (flowStep ? !linkLit(item) : Boolean(systemFocus) && !linkTouches(item, systemFocus));
  const nodeLit = (id: string) =>
    flowStep
      ? onFlowStep(id)
      : systemFocus === id || systemLinks.some((l) => linkTouches(l, systemFocus) && (l.link.from === id || l.link.to === id));
  const nodeDimmed = (id: string) => (flowStep || systemFocus ? !nodeLit(id) : false);
  const linkTouches = (item: PositionedSystemLink, id: string | null) => Boolean(id) && (item.link.from === id || item.link.to === id);
  const systemNameOf = useCallback(
    (id: string) => layout.systemNodes.find((n) => n.node.id === id)?.node.name ?? modelIndex.byId.get(id)?.name ?? id,
    [layout.systemNodes, modelIndex]
  );

  // The journey a level reads by: the one you point at or picked. At rest nothing is lit but the
  // ways in, so the start is the one thing that stands out.
  const levelCards = useMemo(
    () => layout.layers.filter((l) => l.parentId === focusId && !l.open),
    [layout, focusId]
  );
  const levelNodes = useMemo(() => levelCards.map((l) => l.layer), [levelCards]);
  const journeyFlowId = highlightFlowId ?? null;
  // Who calls whom: built once per snapshot, read on every journey hover.
  const callIndex = useMemo(() => buildCallIndex(snapshot.edges, snapshot.nodes), [snapshot.edges, snapshot.nodes]);
  const journey = useMemo(() => {
    if (!journeyFlowId) return null;
    // A hand-off is lit only where one step's code really calls the next one's.
    const callsNext = stepCallsNext(scenarioById.get(journeyFlowId), callIndex);
    const { visits, handoffs } = journeyPath(journeyFlowId, levelNodes, callsNext);
    if (visits.length === 0) return null;
    const first = levelNodes.find((l) => l.id === visits[0]);
    const kind = scenarioById.get(journeyFlowId)?.triggerKind;
    let sourceId: string | null = null;
    if (first && startsIn(first, journeyFlowId)) {
      // Its own chip, or the "more" chip it is folded into.
      const holds = (src: EntrySource) => src.kind === kind && src.targets.includes(first.id);
      sourceId = visibleSources.find((s) => holds(s.source) || (s.source.members ?? []).some(holds))?.id ?? null;
    } else if (first) {
      // It came in from the layer outside the level its step just before ran in, when that layer is
      // a way in here (on its own chip, or folded into the "more" chip).
      const before = (firstStep(first, journeyFlowId) ?? 0) - 1;
      // Only when that step really calls the first one here.
      const caller = visibleSources
        .flatMap((s) => [s.source, ...(s.source.members ?? [])])
        .find((src) => src.callerId && modelIndex.byId.get(src.callerId)?.flowSteps?.[journeyFlowId]?.includes(before));
      const chip =
        caller?.callerId && caller.targets.includes(first.id) && before >= 0 && callsNext(before)
          ? sourceHolding(visibleSources.map((s) => s.source), caller.callerId)
          : undefined;
      sourceId = chip?.id ?? null;
    }
    const stepOf = new Map<string, number[]>();
    visits.forEach((id, i) => stepOf.set(id, [...(stepOf.get(id) ?? []), i + 1]));
    return { visits, stepOf, handoffs, sourceId };
  }, [journeyFlowId, levelNodes, scenarioById, visibleSources, modelIndex, callIndex]);
  const journeyActive = Boolean(journey);
  const levelCalls = visibleCalls.filter((c) => c.parentId === focusId);
  const busyLevel = levelCalls.length > levelCards.length * BUSY_CALLS_PER_LAYER;
  const heaviestCall = Math.max(1, ...levelCalls.map((c) => c.weight));
  const isQuiet = (call: PositionedCall) =>
    !journeyAlong(call, journey?.handoffs) &&
    (call.back || (busyLevel && call.weight < heaviestCall * QUIET_WEIGHT_SHARE));
  const nameOfLayer = useCallback((id: string) => modelIndex.byId.get(id)?.name ?? id, [modelIndex]);
  const handlePickSource = useCallback(
    (item: PositionedSource) => {
      const { source } = item;
      if (source.kind === "caller" && source.callerId) {
        onSelectElement({ kind: "layer", id: source.callerId });
        return;
      }
      // A way in shows the main journey that starts that way.
      const layerOf = levelNodes.find((l) => l.id === source.targets[0]);
      const flow = layerOf ? journeysStartingWith(source.kind, layerOf, scenarios, focusId === null)[0] : undefined;
      if (flow) onSelectElement({ kind: "scenario", id: flow.id });
      else if (source.targets[0]) onSelectElement({ kind: "layer", id: source.targets[0] });
    },
    [levelNodes, scenarios, focusId, onSelectElement]
  );

  // What glass sheets anchor to (sub-layer cards, or a leaf's modules) and must keep clear of.
  const sheetGeometry = useMemo(() => {
    const anchorBoxes = new Map<string, AnchorBox>();
    const obstacles: MapObstacle[] = [];
    for (const l of layout.layers) {
      const shown = focusId ? l.id === focusId || l.parentId === focusId : true;
      if (!shown) continue;
      if (l.open) {
        obstacles.push({
          id: `${l.id}:head`,
          bounds: { x: l.bounds.x, y: l.bounds.y, width: l.bounds.width, height: OPEN_HEADER_BAND }
        });
        continue;
      }
      anchorBoxes.set(l.id, { bounds: l.bounds, title: l.layer.name });
      obstacles.push({ id: l.id, bounds: l.bounds });
    }
    for (const m of layout.modules) {
      if (focusId && m.layerId !== focusId) continue;
      anchorBoxes.set(m.path, { bounds: m.bounds, title: fileBaseName(m.path) });
      obstacles.push({ id: m.path, bounds: m.bounds });
    }
    for (const c of layout.flowChips) {
      if (focusId && c.layerId !== focusId) continue;
      obstacles.push({ id: `flow:${c.layerId}:${c.flowId ?? "more"}`, bounds: c.bounds });
    }
    for (const s of layout.sources) {
      if (s.parentId !== focusId) continue;
      obstacles.push({ id: s.id, bounds: s.bounds });
    }
    if (!focusId) {
      // The system picture's nodes, arrow labels and zone captions are as much in the way as cards.
      for (const n of layout.systemNodes) obstacles.push({ id: `system:${n.node.id}`, bounds: n.bounds });
      for (const l of layout.systemLinks) obstacles.push({ id: `system-label:${l.link.id}`, bounds: l.labelBox });
      for (const z of layout.zones) {
        obstacles.push({ id: `zone-caption:${z.id}`, bounds: { x: z.bounds.x, y: z.bounds.y, width: z.bounds.width, height: ZONE_CAPTION } });
      }
      if (layout.centralFlowChip) obstacles.push({ id: "central-flow", bounds: layout.centralFlowChip.bounds });
    }
    for (const l of layout.layers) {
      // "Starts here", or a journey's step numbers, sit on the top edge of the level's cards.
      if (l.open || l.parentId !== focusId) continue;
      obstacles.push({ id: `entry-mark:${l.id}`, bounds: entryMarkBox(l.bounds) });
    }
    for (const s of layout.sections) {
      if (focusId && s.layerId !== focusId) continue;
      obstacles.push({
        id: `caption:${s.layerId}:${s.kind}`,
        bounds: { x: s.bounds.x, y: s.bounds.y, width: SECTION_CAPTION_WIDTH, height: SECTION_CAPTION_HEIGHT }
      });
    }
    // Walls around the level you are in, so notes stay where the camera looks instead of
    // drifting off past the layer's frame (or past the big picture at the top level).
    const region = focusId
      ? insetBox(layout.focusBounds, FRAME_INSET)
      : insetBox(layout.focusBounds, -TOP_LEVEL_NOTE_MARGIN);
    obstacles.push(...wallsAround(region));
    return { anchorBoxes, obstacles };
  }, [layout, focusId]);
  const openLayers = visibleLayers.filter((l) => l.open);
  const closedLayers = visibleLayers.filter((l) => !l.open);
  // A change to what the whole level does sits in the free band right above its cards, or below.
  const levelNotesBox = useMemo(() => {
    if (projection.levelNotes.length === 0) return null;
    const union = unionBoxes(closedLayers.map((l) => l.bounds));
    if (!union) return null;
    const above = { x: union.x, y: union.y - LEVEL_NOTE_HEIGHT - 8, width: union.width, height: LEVEL_NOTE_HEIGHT };
    const below = { x: union.x, y: union.y + union.height + 14, width: union.width, height: LEVEL_NOTE_HEIGHT };
    const clear = (b: Box) =>
      !sheetGeometry.obstacles.some((o) => !o.id.startsWith("wall") && intersects(boxOf(b), boxOf(o.bounds)));
    return clear(above) ? above : below;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projection.levelNotes.length, layout, focusId, sheetGeometry]);
  // What can be changed on the draft by hand: the real cards on its level and the calls between them
  // that the draft leaves alone (not the cards it removes, splits or merges away).
  const tweakable = useMemo(() => {
    // Only while the draft is shown: comparing with Now changes nothing by hand.
    if (!draft || !onDraftTweak || draft.stale || !showDraft) return null;
    const onLevel = (l: PositionedLayer) =>
      !l.open &&
      (l.parentId ?? ARCHITECTURE_ROOT_ID) === draft.levelId &&
      !isGhostLayerId(l.id) &&
      !projection.faded.has(l.id) &&
      !projection.marks.get(l.id)?.some((m) => m.kind === "remove");
    const cards = closedLayers.filter(onLevel);
    const ids = new Set(cards.map((c) => c.id));
    // A call the draft takes away is not there any more: it can be drawn back.
    const removed = (from: string, to: string) => projection.calls.get(`${from}->${to}`)?.kind === "remove";
    const calls = new Set(
      visibleCalls.flatMap((c) => [
        ...(removed(c.fromId, c.toId) ? [] : [`${c.fromId}->${c.toId}`]),
        ...(c.both && !removed(c.toId, c.fromId) ? [`${c.toId}->${c.fromId}`] : [])
      ])
    );
    const removableCalls = visibleCalls.filter(
      // A two-way arrow is two calls: which one scissors would take away is unclear, so it has none.
      // A call the draft adds can be cut too (that drops it); one it already takes away cannot.
      (c) => !c.both && ids.has(c.fromId) && ids.has(c.toId) && !removed(c.fromId, c.toId)
    );
    return { cards, calls, removableCalls };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, onDraftTweak, showDraft, projection, layout, focusId]);
  // The arrow the card's Uses / Used by points at: a two-way arrow stands for both directions.
  const cardCall = highlightedCall
    ? visibleCalls.find(
        (c) =>
          (c.fromId === highlightedCall.fromId && c.toId === highlightedCall.toId) ||
          (c.both && c.fromId === highlightedCall.toId && c.toId === highlightedCall.fromId)
      )
    : undefined;
  const hoveredCall =
    (hoveredCallId ? visibleCalls.find((c) => c.id === hoveredCallId) : undefined) ?? cardCall;
  const litCallId = hoveredCall?.id ?? null;
  const sectionCaption = {
    flows: t("architecture.sections.flows"),
    modules: t("architecture.sections.modules")
  } as const;

  // An arrow says in words which way it goes ("Storage uses Settings"), then why when that is known.
  // A two-way arrow says both ways, and both reasons.
  const callLabelText = hoveredCall
    ? {
        uses: [
          t("architecture.callUses", { from: nameOfLayer(hoveredCall.fromId), to: nameOfLayer(hoveredCall.toId) }),
          ...(hoveredCall.both
            ? [t("architecture.callUses", { from: nameOfLayer(hoveredCall.toId), to: nameOfLayer(hoveredCall.fromId) })]
            : [])
        ].join(" · "),
        why: callReason(hoveredCall)
      }
    : null;

  const callLabel = useMemo(() => {
    if (!hoveredCall || !callLabelText) return null;
    const obstacles = [
      ...visibleLayers.map((l) =>
        l.open
          ? { x: l.bounds.x, y: l.bounds.y, width: l.bounds.width, height: OPEN_HEADER_BAND }
          : l.bounds
      ),
      ...visibleChips.map((c) => c.bounds),
      ...visibleModules.map((m) => m.bounds),
      ...visibleSources.map((s) => s.bounds)
    ].map((b) => grow(boxOf(b), PLACEMENT_CLEARANCE));
    return placeCallLabel(hoveredCall, callLabelText, obstacles);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredCall, callLabelText?.uses, layout]);

  const neighbours = useMemo<NeighbourPillItem[]>(() => {
    if (!focusId) return [];
    const focus = layout.layers.find((l) => l.id === focusId);
    if (!focus) return [];
    const siblings = layout.layers.filter(
      (l) => l.parentId === focus.parentId && l.id !== focusId && !isGhostLayerId(l.id)
    );
    const callsOut = new Set(focus.layer.calls.map((c) => c.toLayerId));
    const relation = (s: PositionedLayer): "calls" | "calledBy" | "beside" =>
      callsOut.has(s.id)
        ? "calls"
        : s.layer.calls.some((c) => c.toLayerId === focusId)
          ? "calledBy"
          : "beside";
    const rank = { calls: 0, calledBy: 1, beside: 2 } as const;
    // A layer that calls in is already drawn as a way in, with an arrow to where it lands.
    const drawnAsSource = new Set(
      layout.sources
        .filter((s) => s.parentId === focusId)
        .flatMap((s) => [s.source, ...(s.source.members ?? [])].map((m) => m.callerId))
    );
    return siblings
      .filter((s) => !drawnAsSource.has(s.id))
      .map((s) => ({ s, rel: relation(s) }))
      .sort((a, b) => rank[a.rel] - rank[b.rel])
      .slice(0, MAX_NEIGHBOURS)
      .map(({ s, rel }) => ({
        id: s.id,
        title: s.layer.name,
        eyebrow: t(`architecture.relations.${rel}`),
        tooltip: t("architecture.flyTo", { name: s.layer.name })
      }));
  }, [focusId, layout, t]);

  // While dived the outer level recedes behind the dive vignette; the neighbour pills stand for
  // its layers. The vignette is baked into one small static image painted into the root layer: a
  // full-screen CSS gradient costs tens of ms to raster right when the dive's tiles are needed.
  const [backdropUrl, setBackdropUrl] = useState<string | null>(null);
  const theme = useDocumentTheme();
  useEffect(() => {
    if (!focusId) {
      setBackdropUrl(null);
      return;
    }
    const vw = Math.max(1, viewportWidth || window.innerWidth);
    const vh = Math.max(1, viewportHeight || window.innerHeight);
    const canvas = document.createElement("canvas");
    canvas.width = BACKDROP_WIDTH;
    canvas.height = Math.max(40, Math.round((BACKDROP_WIDTH * vh) / vw));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    // The vignette: radial-gradient(ellipse farthest-corner at 50% 50%), as an ellipse squashed
    // from a circle. Its alpha is doubled because the whole backdrop shows at 50% opacity.
    const vignette = theme === "light" ? VIGNETTE_LIGHT : VIGNETTE_DARK;
    ctx.setTransform(1, 0, 0, h / w, 0, 0);
    const gradient = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, (w / 2) * Math.SQRT2);
    gradient.addColorStop(vignette.clearUntil, `rgba(${vignette.rgb}, 0)`);
    gradient.addColorStop(1, `rgba(${vignette.rgb}, ${vignette.edgeAlpha / BACKDROP_OPACITY})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, w);
    setBackdropUrl(canvas.toDataURL());
  }, [focusId, theme, viewportWidth, viewportHeight]);

  const zoomControls = (
    <div
      className="fl-map-zoom-controls fl-glass-surface"
      data-testid="chrome-zoom"
      role="group"
      aria-label={t("architecture.zoomControls")}
    >
      <button
        type="button"
        className="fl-map-zoom-btn"
        onClick={() => zoomBy(1 / 1.32)}
        aria-label={t("architecture.zoomOut")}
        title={t("architecture.zoomOut")}
      >
        <Minus size={13} />
      </button>
      <span ref={zoomReadoutRef} className="fl-zoom-pct-readout">
        100%
      </span>
      <button
        type="button"
        className="fl-map-zoom-btn"
        onClick={() => zoomBy(1.32)}
        aria-label={t("architecture.zoomIn")}
        title={t("architecture.zoomIn")}
      >
        <Plus size={13} />
      </button>
      <button
        type="button"
        className="fl-map-zoom-btn"
        onClick={() => fitFocus(false)}
        aria-label={t("architecture.fitToView")}
        title={t("architecture.fitToView")}
      >
        <Maximize2 size={12} />
      </button>
    </div>
  );

  return (
    <div
      ref={viewportRef}
      className={["fl-world-viewport", "fl-arch-viewport", layout.focusId ? "is-dived-focus" : "", layout.pendingSystem ? "is-awaiting-picture" : ""]
        .filter(Boolean)
        .join(" ")}
      data-testid="world-map"
      data-map-kind="architecture"
      data-focus-layer={layout.focusId ?? "root"}
      data-lit-journey={highlightFlowId ?? undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onContextMenu={handleContextMenu}
    >
      <div className="fl-world-dot-grid" aria-hidden="true" />
      {focusId && (
        <>
          <div
            className="fl-outer-world-backdrop fl-arch-backdrop"
            data-testid="outer-world-backdrop"
            aria-hidden="true"
            style={backdropUrl ? { backgroundImage: `url(${backdropUrl})` } : undefined}
          />
          <NeighbourPillList
            items={neighbours}
            viewportRef={viewportRef}
            onPick={onDive}
            ariaLabel={t("architecture.neighbouringLayers")}
          />
        </>
      )}
      <div
        ref={hintPillRef}
        className="fl-zoom-resistance-pill fl-glass-surface"
        data-testid="zoom-resistance-hint"
        data-active="0"
        style={{ opacity: 0 }}
        aria-live="polite"
      />
      <LevelCaption
        viewportRef={viewportRef}
        focusPath={focusPath}
        focusName={layout.layers.find((l) => l.id === layout.focusId)?.layer.name ?? null}
        gestureRef={zoomGestureRef}
      />

      <div ref={planeRef} className={`fl-world-plane fl-arch-plane${showDraft ? "" : " is-draft-hidden"}`}>
        {zones.map((zone) => (
          <ZoneFrame key={zone.id} zone={zone} />
        ))}

        {!focusId && layout.centralFlowChip && (
          <button
            type="button"
            className={`fl-arch-flow-chip${flowStep ? " is-active" : ""}`}
            data-testid="arch-central-flow"
            title={t("architecture.system.flowChipTitle", { title: layout.centralFlowChip.title })}
            aria-pressed={Boolean(flowStep)}
            style={{
              left: `${layout.centralFlowChip.bounds.x}px`,
              top: `${layout.centralFlowChip.bounds.y}px`,
              width: `${layout.centralFlowChip.bounds.width}px`,
              height: `${layout.centralFlowChip.bounds.height}px`
            }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectElement({ kind: "system-flow", step: 0 });
            }}
          >
            <Play size={13} className="fl-arch-flow-chip-icon fl-flip-rtl" aria-hidden="true" />
            <span className="fl-arch-flow-chip-label" dir="auto">
              {layout.centralFlowChip.title}
            </span>
          </button>
        )}

        {openLayers.map((item) => (
          <OpenLayerFrame
            key={item.id}
            item={item}
            flowCount={flowCountOf(item.layer)}
            selected={selectedLayerId === item.id}
            onSelect={handleSelectLayer}
          />
        ))}

        {visibleSections.map((s) => (
          <span
            key={`${s.layerId}:${s.kind}`}
            className="fl-arch-section-caption"
            style={{ left: `${s.bounds.x}px`, top: `${s.bounds.y}px` }}
          >
            {sectionCaption[s.kind]}
          </span>
        ))}

        {visiblePlaceholders.map((p) => (
          <div
            key={p.layerId}
            className="fl-arch-placeholder"
            data-testid="arch-layer-loading"
            style={{
              left: `${p.bounds.x}px`,
              top: `${p.bounds.y}px`,
              width: `${p.bounds.width}px`,
              height: `${p.bounds.height}px`
            }}
          />
        ))}

        <svg className="fl-world-edges-svg fl-arch-calls" aria-hidden="true">
          <defs>
            {/* One arrow per call state (CSS picks it): calls fade without SVG opacity. */}
            {["flArchArrow", "flArchArrowHot", "flArchArrowDim", "flArchArrowDraft", "flArchArrowDraftRemove", "flArchArrowEntry", "flArchArrowSystem"].map((id) => (
              <marker
                key={id}
                id={id}
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="fl-arch-arrow-head" />
              </marker>
            ))}
          </defs>
          {visibleCalls.map((call) => {
            const onPath = journeyAlong(call, journey?.handoffs);
            return (
              <CallEdge
                key={call.id}
                call={call}
                hovered={litCallId === call.id || callTouches(call, hoveredLayerId)}
                selected={
                  selectedCallId === `${call.fromId}->${call.toId}` ||
                  (call.both && selectedCallId === `${call.toId}->${call.fromId}`)
                }
                dimmed={
                  litCallId
                    ? litCallId !== call.id
                    : hoveredLayerId
                      ? !callTouches(call, hoveredLayerId)
                      : journeyActive && !onPath
                }
                quiet={isQuiet(call)}
                onJourney={onPath}
                onHover={setHoveredCallId}
                onSelect={handleSelectCall}
                draft={projection.calls.get(`${call.fromId}->${call.toId}`)?.kind}
              />
            );
          })}
          {systemLinks.map((item) => (
            <SystemLinkEdge
              key={item.link.id}
              item={item}
              lit={linkLit(item)}
              dimmed={linkDimmed(item)}
            />
          ))}
          {visibleEntryLinks.map((link) => (
            <EntryLinkEdge
              key={link.id}
              link={link}
              state={
                journey?.sourceId === link.sourceId && journey.visits[0] === link.toId
                  ? journeyActive
                    ? "active"
                    : null
                  : journeyActive
                    ? "dimmed"
                    : null
              }
            />
          ))}
        </svg>

        {systemNodes.map((item) => (
          <SystemNodeCard
            key={item.node.id}
            item={item}
            lit={nodeLit(item.node.id)}
            dimmed={nodeDimmed(item.node.id)}
            numbers={flowNumbers.has(item.node.id) ? formatStepNumbers(flowNumbers.get(item.node.id)!) : undefined}
            selected={selected?.kind === "system-node" && selected.id === item.node.id}
            onHover={onSystemHover}
            onSelect={selectSystemNode}
          />
        ))}
        {systemLinks.map((item) => (
          <SystemLinkLabel
            key={item.link.id}
            item={item}
            lit={linkLit(item)}
            dimmed={linkDimmed(item)}
            title={t("architecture.system.linkTitle", { from: systemNameOf(item.link.from), to: systemNameOf(item.link.to), label: item.link.label })}
          />
        ))}

        {visibleSources.map((item) => (
          <SourceChip
            key={item.id}
            item={item}
            nameOf={nameOfLayer}
            active={journeyActive && journey?.sourceId === item.id}
            onPick={handlePickSource}
          />
        ))}

        {closedLayers.map((item) => {
          const ghost = projection.ghosts.get(item.id);
          if (ghost) {
            const delta = ghost.edit.delta;
            return (
              <GhostLayerCard
                key={item.id}
                item={item}
                ghost={ghost}
                sourceName={delta.op === "split-layer" ? (modelIndex.byId.get(delta.layerId)?.name ?? "") : undefined}
                active={activeEditId === ghost.edit.id}
                onDraftMark={onDraftMark}
              />
            );
          }
          return (
            <LayerCard
              key={item.id}
              item={item}
              flowCount={flowCountOf(item.layer)}
              selected={selectedLayerId === item.id}
              onFlow={Boolean(
                journeyActive
                  ? journey?.stepOf.has(item.id)
                  : highlightFlowId && item.layer.flows.includes(highlightFlowId)
              )}
              offJourney={journeyActive && item.parentId === focusId && !journey?.stepOf.has(item.id)}
              entryMark={
                // A walkthrough numbers the cards itself.
                walk || item.parentId !== focusId
                  ? undefined
                  : journeyActive
                    ? journey?.stepOf.get(item.id)
                    : item.entry
                      ? "start"
                      : undefined
              }
              onSelect={handleSelectLayer}
              onDive={onDive}
              onHover={setHoveredLayerId}
              onKeyboardMenu={handleKeyboardMenu}
              draftFaded={projection.faded.has(item.id)}
              draftRemoved={projection.marks.get(item.id)?.some((m) => m.kind === "remove")}
              walkNumbers={
                walk
                  ? formatStepNumbers(walk.numbersByLayer[item.id] ?? []) || undefined
                  : flowNumbers.has(item.id)
                    ? formatStepNumbers(flowNumbers.get(item.id)!)
                    : undefined
              }
              walkActive={walk ? walk.activeLayerId === item.id : onFlowStep(item.id)}
            />
          );
        })}


        {closedLayers.map((item) => {
          const marks = projection.marks.get(item.id);
          return marks ? (
            <DraftMarks
              key={`draft-marks:${item.id}`}
              bounds={item.bounds}
              layerId={item.id}
              marks={marks}
              activeEditId={activeEditId}
              onDraftMark={onDraftMark}
            />
          ) : null;
        })}
        {alsoCounts &&
          closedLayers.map((item) => {
            const count = alsoCounts.get(item.id);
            if (!count || isGhostLayerId(item.id)) return null;
            return (
              <span
                key={`also:${item.id}`}
                className="fl-draft-also-card fl-draft-only"
                data-testid="arch-also-dot"
                data-layer-id={item.id}
                role="img"
                aria-label={t("design.also.cardDot", { count })}
                title={t("design.also.cardDot", { count })}
                style={{ left: `${rtl ? item.bounds.x : item.bounds.x + item.bounds.width}px`, top: `${item.bounds.y}px` }}
              >
                {count}
              </span>
            );
          })}
        {projection.levelNotes.length > 0 && levelNotesBox && (
          <div
            className="fl-draft-level-notes fl-draft-only"
            data-testid="arch-draft-level-notes"
            style={{
              left: `${levelNotesBox.x}px`,
              top: `${levelNotesBox.y}px`,
              width: `${levelNotesBox.width}px`
            }}
          >
            {projection.levelNotes.map(({ edit, what }) => (
              <button
                key={edit.id}
                type="button"
                className={[
                  "fl-draft-tag",
                  "fl-draft-mark",
                  "is-behaviour",
                  edit.kept ? "is-kept" : "",
                  activeEditId === edit.id ? "is-draft-active" : ""
                ]
                  .filter(Boolean)
                  .join(" ")}
                data-testid="arch-draft-level-note"
                data-edit-id={edit.id}
                dir="auto"
                title={edit.summary}
                aria-label={t("design.marks.openReason", { summary: edit.summary })}
                aria-expanded={activeEditId === edit.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onDraftMark?.(edit.id, "open", e.currentTarget);
                }}
                onKeyDown={draftMarkKeyDown(edit.id, onDraftMark)}
              >
                {what}
              </button>
            ))}
          </div>
        )}
        {visibleCalls.map((call) => {
          const marked = projection.calls.get(`${call.fromId}->${call.toId}`);
          if (!marked) return null;
          return (
            <button
              key={`draft-call:${call.id}`}
              type="button"
              className={[
                "fl-draft-call-chip",
                "fl-draft-mark",
                "fl-draft-only",
                `is-${marked.kind}`,
                activeEditId === marked.edit.id ? "is-draft-active" : ""
              ]
                .filter(Boolean)
                .join(" ")}
              data-testid={`arch-draft-call-${marked.kind}`}
              data-edit-id={marked.edit.id}
              data-call={`${call.fromId}->${call.toId}`}
              title={marked.edit.summary}
              aria-label={t("design.marks.openReason", { summary: marked.edit.summary })}
              aria-expanded={activeEditId === marked.edit.id}
              style={{ left: `${call.labelAt.x}px`, top: `${call.labelAt.y}px` }}
              onClick={(e) => {
                e.stopPropagation();
                onDraftMark?.(marked.edit.id, "open", e.currentTarget);
              }}
              onKeyDown={draftMarkKeyDown(marked.edit.id, onDraftMark)}
            >
              {marked.kind === "add" ? <Plus size={12} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
            </button>
          );
        })}
        {tweakable && onDraftTweak && (
          <DraftTweaks
            removableCalls={tweakable.removableCalls}
            cards={tweakable.cards}
            calls={tweakable.calls}
            rtl={rtl}
            onTweak={onDraftTweak}
            onConnectingChange={onDraftConnecting}
          />
        )}
        {visibleChips.map((chip) => {
          const box = {
            left: `${chip.bounds.x}px`,
            top: `${chip.bounds.y}px`,
            width: `${chip.bounds.width}px`,
            height: `${chip.bounds.height}px`
          };
          if (!chip.flowId) {
            return (
              <button
                key={`${chip.layerId}:more`}
                type="button"
                className="fl-arch-flow-chip is-more"
                data-testid="arch-flow-more"
                style={box}
                onClick={(e) => {
                  e.stopPropagation();
                  setAllFlowsLayerIds((prev) => new Set(prev).add(chip.layerId));
                }}
              >
                {t("architecture.allFlows", {
                  count:
                    chip.hiddenCount +
                    (layout.flowChips.filter((c) => c.layerId === chip.layerId).length - 1)
                })}
              </button>
            );
          }
          const scenario = scenarioById.get(chip.flowId);
          if (!scenario) return null;
          const title = sanitizePlainTextLabel(scenario.title);
          const changed = scenario.diffStatus !== "unchanged" || scenario.changedStepsCount > 0;
          return (
            <button
              key={`${chip.layerId}:${chip.flowId}`}
              type="button"
              className={[
                "fl-arch-flow-chip",
                changed ? "is-changed" : "",
                selectedFlowId === chip.flowId ? "is-selected" : ""
              ]
                .filter(Boolean)
                .join(" ")}
              data-testid="arch-flow-chip"
              data-flow-id={chip.flowId}
              data-layer-id={chip.layerId}
              style={box}
              title={title}
              onPointerMove={(e) => {
                // Only a mouse or pen that moves points at a chip. One the map slides under a still
                // pointer (the camera pans after a pick) would light its own journey over the one
                // just picked; the browser reports it at the pointer's last position. A touch has
                // no hover: a finger dragging across a chip is not a preview.
                if (e.pointerType === "touch") return;
                if (e.clientX === pointerAt.current.x && e.clientY === pointerAt.current.y) return;
                if (hoveredFlowId !== chip.flowId) setHoveredFlowId(chip.flowId);
              }}
              onPointerLeave={() => setHoveredFlowId(null)}
              onPointerCancel={() => setHoveredFlowId(null)}
              onClick={(e) => {
                e.stopPropagation();
                // The pick is what is lit now, not a preview left from before.
                setHoveredFlowId(null);
                onSelectElement({ kind: "scenario", id: chip.flowId!, fromLayerId: chip.layerId });
              }}
            >
              <span className="fl-arch-flow-dot" aria-hidden="true" />
              <span className="fl-arch-flow-title" dir="auto">
                {title}
              </span>
            </button>
          );
        })}

        {visibleModules.map((mod) => {
          const node = nodeByFile.get(mod.path);
          const name = fileBaseName(mod.path);
          return (
            <div
              key={`${mod.layerId}:${mod.path}`}
              className={[
                "fl-arch-module",
                diffClass(node?.diffStatus),
                node && selectedNodeId === node.id ? "is-selected" : ""
              ]
                .filter(Boolean)
                .join(" ")}
              data-testid="arch-module"
              data-module-path={mod.path}
              data-layer-id={mod.layerId}
              style={{
                left: `${mod.bounds.x}px`,
                top: `${mod.bounds.y}px`,
                width: `${mod.bounds.width}px`,
                height: `${mod.bounds.height}px`
              }}
            >
              <button
                type="button"
                className="fl-arch-module-main"
                title={mod.path}
                disabled={!node}
                onClick={(e) => {
                  e.stopPropagation();
                  if (node) onSelectElement({ kind: "node", id: node.id });
                }}
              >
                <span className="fl-arch-module-name fl-ltr">{name}</span>
                <span className="fl-arch-module-path fl-ltr">{mod.path}</span>
              </button>
              <button
                type="button"
                className="fl-arch-module-code"
                data-testid="arch-module-code"
                aria-label={t("architecture.openCodeFor", { name })}
                title={t("architecture.viewCode")}
                disabled={!node}
                onClick={(e) => {
                  e.stopPropagation();
                  if (node) onOpenNodeCode(node.id);
                }}
              >
                <Code2 size={13} />
              </button>
            </div>
          );
        })}

        <ArchitectureLayerSheets
          overlays={overlays}
          scopeId={focusId ?? "root"}
          depth={Math.min(focusPath.length, 3) as 0 | 1 | 2 | 3}
          anchorBoxes={sheetGeometry.anchorBoxes}
          obstacles={sheetGeometry.obstacles}
        />

        {hoveredCall && callLabel && callLabelText && (
          <div
            className="fl-arch-call-label"
            data-testid="arch-call-why"
            data-call-from={hoveredCall.fromId}
            data-call-to={hoveredCall.toId}
            data-placed={callLabel.placed ? "1" : "0"}
            title={callLabelText.why ? `${callLabelText.uses}: ${callLabelText.why}` : callLabelText.uses}
            style={{
              left: `${callLabel.left}px`,
              top: `${callLabel.top}px`,
              width: `${callLabel.width}px`,
              height: `${callLabel.height}px`
            }}
          >
            <b className="fl-arch-call-label-uses" dir="auto">{callLabelText.uses}</b>
            {callLabelText.why && (
              <span className="fl-arch-call-label-why" dir="auto">{callLabelText.why}</span>
            )}
          </div>
        )}
      </div>

      {zoomSlot ? createPortal(zoomControls, zoomSlot) : zoomControls}
    </div>
  );
});
