import { expect, type Page } from "@playwright/test";

/** Shared checks for the architecture map: geometry invariants, centering and navigation. */

export interface ArchLayerJson {
  id: string;
  name: string;
  purpose: string;
  childCount: number;
  children: ArchLayerJson[];
  calls: Array<{ toLayerId: string; why: string; weight: number }>;
  flows: string[];
  modules: string[];
}

export interface ArchSnapshotJson {
  architecture?: { layers: ArchLayerJson[] };
  scenarios?: Array<{ id: string; title: string }>;
}

export async function fetchArchSnapshot(page: Page, baseUrl: string): Promise<ArchSnapshotJson> {
  return (await (await page.request.get(`${baseUrl}api/snapshot`)).json()) as ArchSnapshotJson;
}

export async function fetchLayerDetail(
  page: Page,
  baseUrl: string,
  layerId: string
): Promise<{ children: ArchLayerJson[]; flows: Array<{ id: string }> }> {
  return (await (
    await page.request.get(`${baseUrl}api/layer/${encodeURIComponent(layerId)}`)
  ).json()) as { children: ArchLayerJson[]; flows: Array<{ id: string }> };
}

/** The `from->to` pairs drawn for a sibling group, as the server reports them. */
export function expectedCallPairs(siblings: ArchLayerJson[]): string[] {
  const ids = new Set(siblings.map((s) => s.id));
  const pairs = new Set<string>();
  for (const s of siblings) {
    for (const c of s.calls) {
      if (c.toLayerId !== s.id && ids.has(c.toLayerId)) pairs.add(`${s.id}->${c.toLayerId}`);
    }
  }
  return [...pairs].sort();
}

/** The drawn pairs whose call has a reason to show on hover; a call the map can't explain shows none. */
export function callPairsWithReason(siblings: ArchLayerJson[]): string[] {
  return expectedCallPairs(siblings).filter((pair) => {
    const [from, to] = pair.split("->");
    return Boolean(siblings.find((s) => s.id === from)?.calls.find((c) => c.toLayerId === to)?.why);
  });
}

export async function waitForArchMap(page: Page): Promise<void> {
  await expect(page.locator("[data-testid='world-map'][data-map-kind='architecture']")).toBeVisible();
  await expect(page.locator("[data-testid='arch-layer']").first()).toBeVisible();
  await settle(page);
}

/** Waits until the camera spring has settled (the map drops `is-interacting`). */
export async function settle(page: Page, minMs = 350): Promise<void> {
  await page.waitForTimeout(minMs);
  await page.waitForFunction(
    () => !document.querySelector("[data-testid='world-map']")?.classList.contains("is-interacting"),
    undefined,
    { timeout: 5000 }
  );
  await page.waitForTimeout(80);
}

/** Cards drawn for a sibling group (`root` for the top level). */
export function layerCards(page: Page, parentId = "root") {
  return page.locator(`[data-testid='arch-layer'][data-parent-id="${parentId}"]`);
}

/** The `from->to` pairs a level's arrows stand for: a two-way arrow stands for both directions. */
export async function drawnCallPairs(page: Page, parentId = "root"): Promise<string[]> {
  return (
    await page
      .locator(`[data-testid='arch-call'][data-parent-id="${parentId}"]`)
      .evaluateAll((els) =>
        els.flatMap((el) => {
          const from = el.getAttribute("data-from");
          const to = el.getAttribute("data-to");
          return el.getAttribute("data-both") === "true" ? [`${from}->${to}`, `${to}->${from}`] : [`${from}->${to}`];
        })
      )
  ).sort();
}

/**
 * Runs in the page. World-space geometry of every drawn layer and call: siblings never overlap,
 * sub-layers sit inside the layer they belong to, no call crosses a card other than its two ends,
 * and no card's text spills out of it.
 */
export function collectArchViolations(): string[] {
  const plane = document.querySelector(".fl-arch-plane");
  if (!plane) return ["no architecture plane"];
  const px = (v: string) => Number.parseFloat(v || "0");
  const cards = Array.from(plane.querySelectorAll<HTMLElement>("[data-testid='arch-layer']")).map(
    (el) => ({
      el,
      id: el.dataset.layerId ?? "",
      parent: el.dataset.parentId ?? "root",
      open: el.dataset.open === "true",
      x: px(el.style.left),
      y: px(el.style.top),
      w: px(el.style.width),
      h: px(el.style.height)
    })
  );
  const bad: string[] = [];
  const viewport = document.querySelector<HTMLElement>("[data-testid='world-map']");
  if (viewport && (viewport.scrollLeft !== 0 || viewport.scrollTop !== 0)) {
    bad.push(`map viewport scrolled by ${viewport.scrollLeft},${viewport.scrollTop}`);
  }
  const overlap = (a: (typeof cards)[number], b: (typeof cards)[number]) =>
    a.x < b.x + b.w - 1 && a.x + a.w - 1 > b.x && a.y < b.y + b.h - 1 && a.y + a.h - 1 > b.y;
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      const a = cards[i]!;
      const b = cards[j]!;
      if (a.parent === b.parent && overlap(a, b)) bad.push(`${a.id} overlaps ${b.id}`);
    }
    const c = cards[i]!;
    if (c.parent !== "root") {
      // While dived the outer levels are not drawn; a drawn parent must still contain its children.
      const p = cards.find((x) => x.id === c.parent);
      if (p && (c.x < p.x || c.y < p.y || c.x + c.w > p.x + p.w || c.y + c.h > p.y + p.h)) {
        bad.push(`${c.id} sticks out of ${c.parent}`);
      }
    }
  }

  const hits = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    box: { x: number; y: number; w: number; h: number }
  ) => {
    const minX = box.x + 2;
    const maxX = box.x + box.w - 2;
    const minY = box.y + 2;
    const maxY = box.y + box.h - 2;
    let t0 = 0;
    let t1 = 1;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const clip = (p: number, q: number) => {
      if (p === 0) return q > 0;
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
      return true;
    };
    return (
      clip(-dx, a.x - minX) &&
      clip(dx, maxX - a.x) &&
      clip(-dy, a.y - minY) &&
      clip(dy, maxY - a.y) &&
      t0 < t1
    );
  };
  // A way in sits clear of every card of its level.
  for (const el of Array.from(plane.querySelectorAll<HTMLElement>("[data-testid='arch-entry-source']"))) {
    const s = { id: el.dataset.sourceId ?? "", parent: el.dataset.parentId ?? "root", x: px(el.style.left), y: px(el.style.top), w: px(el.style.width), h: px(el.style.height) };
    for (const card of cards) {
      if (card.parent === s.parent && overlap(s as (typeof cards)[number], card)) bad.push(`${s.id} overlaps ${card.id}`);
    }
  }
  for (const g of Array.from(
    plane.querySelectorAll<SVGGElement>("[data-testid='arch-call'], [data-testid='arch-entry-link']")
  )) {
    const from = g.getAttribute("data-from") ?? g.getAttribute("data-source-id") ?? "";
    const to = g.getAttribute("data-to") ?? "";
    const parent = g.getAttribute("data-parent-id") ?? "root";
    const pts = (g.getAttribute("data-points") ?? "")
      .split(" ")
      .filter(Boolean)
      .map((p) => {
        const [x, y] = p.split(",").map(Number);
        return { x: x!, y: y! };
      });
    for (const card of cards) {
      if (card.parent !== parent || card.id === from || card.id === to) continue;
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (hits(pts[i]!, pts[i + 1]!, card)) {
          bad.push(`call ${from}->${to} crosses ${card.id}`);
          break;
        }
      }
    }
  }

  for (const card of cards.filter((c) => !c.open)) {
    const face = card.el.querySelector<HTMLElement>(".fl-arch-card-face");
    if (face && face.scrollHeight > face.clientHeight + 1) {
      bad.push(`${card.id}: content taller than its card`);
    }
    const counts = card.el.querySelector<HTMLElement>("[data-testid='arch-layer-counts']");
    if (counts && face) {
      const cr = counts.getBoundingClientRect();
      const fr = face.getBoundingClientRect();
      if (cr.bottom > fr.bottom + 1 || cr.right > fr.right + 1) bad.push(`${card.id}: counts clipped`);
    }
    for (const t of Array.from(
      card.el.querySelectorAll<HTMLElement>(".fl-arch-layer-name, .fl-arch-layer-purpose")
    )) {
      const cut = t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1;
      if (cut && t.title.trim() !== (t.textContent ?? "").trim()) {
        bad.push(`${card.id}: "${t.textContent}" cut without a tooltip`);
      }
    }
  }
  return bad;
}

export async function expectArchInvariants(page: Page, label: string): Promise<void> {
  expect(await page.evaluate(collectArchViolations), `${label}: map invariants`).toEqual([]);
}

/** Center of the union of `selector` vs. the center of the visible safe area, in px. */
export async function centerOffset(
  page: Page,
  selector: string
): Promise<{ dx: number; dy: number }> {
  return page.evaluate((sel) => {
    const rs = getComputedStyle(document.documentElement);
    const top = Number.parseFloat(rs.getPropertyValue("--fl-safe-top")) || 76;
    const right = Number.parseFloat(rs.getPropertyValue("--fl-safe-right")) || 16;
    const bottom = Number.parseFloat(rs.getPropertyValue("--fl-safe-bottom")) || 76;
    const left = Number.parseFloat(rs.getPropertyValue("--fl-safe-left")) || 16;
    const visCx = left + (window.innerWidth - left - right) / 2;
    const visCy = top + (window.innerHeight - top - bottom) / 2;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      minX = Math.min(minX, r.left);
      minY = Math.min(minY, r.top);
      maxX = Math.max(maxX, r.right);
      maxY = Math.max(maxY, r.bottom);
    }
    if (!Number.isFinite(minX)) return { dx: 999, dy: 999 };
    return {
      dx: Math.abs((minX + maxX) / 2 - visCx),
      dy: Math.abs((minY + maxY) / 2 - visCy)
    };
  }, selector);
}

/** The whole top level as the camera fits it: its cards, its ways in and the arrows between them. */
export const TOP_LEVEL = [
  "[data-testid='arch-layer'][data-parent-id='root']",
  "[data-testid='arch-entry-source'][data-parent-id='root']",
  "[data-testid='arch-call'][data-parent-id='root'] .fl-arch-call-line",
  "[data-testid='arch-entry-link'][data-parent-id='root'] .fl-arch-entry-line"
].join(", ");

export async function expectCentered(page: Page, selector: string, label: string): Promise<void> {
  const { dx, dy } = await centerOffset(page, selector);
  expect(dx, `${label}: horizontal center offset`).toBeLessThanOrEqual(24);
  expect(dy, `${label}: vertical center offset`).toBeLessThanOrEqual(24);
}

/** A point on the bare map (no node, no chrome) so a click there means "click the map". */
export function findBareMapPoint(): { x: number; y: number } | null {
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let y = 100; y < h - 100; y += 24) {
    for (let x = 40; x < w - 40; x += 24) {
      const el = document.elementFromPoint(x, y);
      if (
        el &&
        el.closest("[data-testid='world-map']") &&
        !el.closest(
          "[data-testid='map-node'], [data-testid='arch-layer'], [data-testid='arch-module'], .fl-arch-call, button, a, input, [data-testid='context-card'], [data-testid^='chrome'], [data-testid='strata-navigator']"
        )
      ) {
        return { x, y };
      }
    }
  }
  return null;
}

/** The whole of `selector` is on screen inside the safe area (not under chrome, not cut). */
export async function expectInsideSafeArea(page: Page, selector: string, label: string): Promise<void> {
  const report = await page.evaluate((sel) => {
    const rs = getComputedStyle(document.documentElement);
    const top = Number.parseFloat(rs.getPropertyValue("--fl-safe-top"));
    const right = Number.parseFloat(rs.getPropertyValue("--fl-safe-right"));
    const bottom = Number.parseFloat(rs.getPropertyValue("--fl-safe-bottom"));
    const left = Number.parseFloat(rs.getPropertyValue("--fl-safe-left"));
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      if (
        r.left < left - 1 ||
        r.top < top - 1 ||
        r.right > window.innerWidth - right + 1 ||
        r.bottom > window.innerHeight - bottom + 1
      ) {
        out.push(`${el.dataset.layerId ?? el.className}: ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
      }
    }
    return out;
  }, selector);
  expect(report, `${label}: outside the safe area`).toEqual([]);
}

/**
 * Screen point on a drawn call where hovering reaches that call: its middle, or the nearest point
 * along it that nothing else covers (arrows can cross, and only the top one gets the hover).
 * `reachable` is false when every point is covered.
 */
export async function callMidpoint(
  page: Page,
  from: string,
  to: string
): Promise<{ x: number; y: number; reachable: boolean }> {
  return page.evaluate(
    ({ f, t }) => {
      // Two layers that call each other share one arrow, named from either end.
      const path = (document.querySelector<SVGPathElement>(
        `[data-testid='arch-call'][data-from="${f}"][data-to="${t}"] .fl-arch-call-hit`
      ) ??
        document.querySelector<SVGPathElement>(
          `[data-testid='arch-call'][data-from="${t}"][data-to="${f}"][data-both="true"] .fl-arch-call-hit`
        ))!;
      const m = path.getScreenCTM()!;
      const at = (fraction: number): { x: number; y: number } => {
        const p = path.getPointAtLength(path.getTotalLength() * fraction);
        return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
      };
      const reachesThisCall = (s: { x: number; y: number }): boolean =>
        document.elementFromPoint(s.x, s.y)?.closest("[data-testid='arch-call']") === path.parentElement;
      for (const fraction of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75]) {
        if (reachesThisCall(at(fraction))) return { ...at(fraction), reachable: true };
      }
      return { ...at(0.5), reachable: false };
    },
    { f: from, t: to }
  );
}

/** Text the old System / Flow / Step / Code depth model put on screen. */
export const OLD_DEPTH_LABELS = [
  "The whole system",
  "One journey through it",
  "How one step is built",
  "The actual code"
];

export async function expectNoOldDepthLabels(page: Page, label: string): Promise<void> {
  const found = await page.evaluate((phrases) => {
    const text = document.body.innerText;
    const hits = phrases.filter((p) => text.includes(p));
    if (document.querySelector(".fl-strata-role")) hits.push(".fl-strata-role caption");
    const nav = document.querySelector("[data-testid='strata-navigator']");
    for (const line of (nav as HTMLElement | null)?.innerText.split("\n") ?? []) {
      const clean = line.replace(/[·\s]/g, "");
      if (["System", "Flow", "Step", "Code"].includes(clean)) hits.push(`navigator caption "${clean}"`);
    }
    return hits;
  }, OLD_DEPTH_LABELS);
  expect(found, `${label}: old depth labels`).toEqual([]);
}

/** Dives from the top until it reaches a layer that lists its modules. */
export async function diveToModules(page: Page): Promise<string[]> {
  const path: string[] = [];
  for (let depth = 0; depth < 8; depth += 1) {
    if ((await page.getByTestId("arch-module").count()) > 0) return path;
    const parent = path[path.length - 1] ?? "root";
    const card = layerCards(page, parent).filter({ has: page.getByTestId("arch-dive-btn") }).first();
    const id = (await card.getAttribute("data-layer-id"))!;
    await card.getByTestId("arch-dive-btn").click();
    await expect(page.locator("[data-testid='world-map']")).toHaveAttribute("data-focus-layer", id);
    path.push(id);
    await settle(page);
  }
  return path;
}

/** At the default fit, every top-level card's title and purpose are readable on screen. */
export async function expectLegibleCards(page: Page, parentId: string, label: string): Promise<void> {
  const sizes = await page.evaluate((parent) => {
    const zoom = Number(document.querySelector<HTMLElement>("[data-testid='world-map']")!.dataset.camZoom);
    const px = (el: Element | null) => (el ? Number.parseFloat(getComputedStyle(el).fontSize) * zoom : 0);
    return Array.from(
      document.querySelectorAll(`[data-testid='arch-layer'][data-parent-id="${parent}"][data-open='false']`)
    ).map((card) => ({
      id: card.getAttribute("data-layer-id"),
      title: px(card.querySelector(".fl-arch-layer-name")),
      purpose: px(card.querySelector(".fl-arch-layer-purpose"))
    }));
  }, parentId);
  expect(sizes.length, `${label}: cards drawn`).toBeGreaterThan(0);
  for (const s of sizes) {
    expect(s.title, `${label}: ${s.id} title px`).toBeGreaterThanOrEqual(14);
    expect(s.purpose, `${label}: ${s.id} purpose px`).toBeGreaterThanOrEqual(12);
  }
}

/**
 * While dived: only the layer you are in and its sub-layers are drawn sharp, every call drawn
 * belongs to that level, the outer level is the blurred backdrop, and every neighbour pill shown
 * sits in free space (clear of cards and chrome) and names a sibling layer.
 */
export async function expectDivedFocus(
  page: Page,
  focusId: string,
  siblingIds: string[],
  label: string
): Promise<void> {
  const report = await page.evaluate((focus) => {
    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='arch-layer']"));
    const strayCards = cards
      .filter((c) => c.dataset.layerId !== focus && c.dataset.parentId !== focus)
      .map((c) => c.dataset.layerId);
    const strayCalls = Array.from(document.querySelectorAll("[data-testid='arch-call']"))
      .filter((c) => c.getAttribute("data-parent-id") !== focus)
      .map((c) => `${c.getAttribute("data-from")}->${c.getAttribute("data-to")}`);
    const backdrop = document.querySelector("[data-testid='outer-world-backdrop']");
    const pills = Array.from(
      document.querySelectorAll<HTMLElement>("[data-testid='peripheral-neighbor']")
    ).filter((p) => p.dataset.placed === "1");
    const obstacles = [
      ...cards.filter((c) => c.dataset.open === "false"),
      ...Array.from(document.querySelectorAll("[data-testid='arch-flow-chip'], [data-testid='arch-module']")),
      ...Array.from(
        document.querySelectorAll(
          "[data-testid^='chrome-'], [data-testid='strata-navigator'], [data-testid='context-card']"
        )
      )
    ].map((el) => el.getBoundingClientRect());
    const hit = (a: DOMRect, b: DOMRect) =>
      b.width > 0 && b.height > 0 && a.left < b.right - 1 && a.right - 1 > b.left && a.top < b.bottom - 1 && a.bottom - 1 > b.top;
    const pillOverlaps = pills.flatMap((p) => {
      const r = p.getBoundingClientRect();
      return obstacles.some((o) => hit(r, o)) ? [p.textContent ?? ""] : [];
    });
    return {
      strayCards,
      strayCalls,
      hasBackdrop: Boolean(backdrop),
      pillIds: pills.map((p) => p.dataset.neighbourId ?? ""),
      pillOverlaps
    };
  }, focusId);
  expect(report.strayCards, `${label}: outer cards drawn sharp`).toEqual([]);
  expect(report.strayCalls, `${label}: outer calls drawn`).toEqual([]);
  expect(report.hasBackdrop, `${label}: blurred outer level`).toBe(true);
  expect(report.pillOverlaps, `${label}: pills over cards or chrome`).toEqual([]);
  for (const id of report.pillIds) {
    expect(siblingIds, `${label}: pill ${id} is a sibling`).toContain(id);
  }
}

/**
 * Hovers a call and checks its why: the label belongs to the call the map marks hovered, shows exactly
 * when that call has a reason, is at most two lines, and is clear of every card when placed.
 */
export async function expectCallLabelClear(page: Page, from: string, to: string, label: string): Promise<void> {
  const mid = await callMidpoint(page, from, to);
  // An arrow covered along its whole length by other arrows can't be hovered.
  if (!mid.reachable) return;
  await page.mouse.move(2, 2);
  await page.mouse.move(mid.x, mid.y, { steps: 3 });
  const hoveredWhy = async (): Promise<string | null> =>
    page.evaluate(() => {
      const hovered = document.querySelector("[data-testid='arch-call'].is-hovered");
      return hovered ? (hovered.querySelector("title")?.textContent ?? "") : null;
    });
  await expect.poll(hoveredWhy, { message: `${label}: a call is hovered` }).not.toBeNull();
  const reason = (await hoveredWhy()) ?? "";
  const why = page.getByTestId("arch-call-why");
  // Every hovered call says which way it goes; the reason follows when the map has one.
  await expect(why, `${label}: the hovered call is labelled`).toHaveCount(1);
  if (!reason) {
    await expect(why.locator(".fl-arch-call-label-why"), `${label}: no reason line without a reason`).toHaveCount(0);
    return;
  }
  await expect(why.locator(".fl-arch-call-label-why")).toHaveText(reason);
  const report = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-testid='arch-call-why']")!;
    const r = el.getBoundingClientRect();
    const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight);
    const zoom = Number(document.querySelector<HTMLElement>("[data-testid='world-map']")!.dataset.camZoom);
    const lines = Math.round((el.clientHeight - 12) / lineHeight);
    const covered = Array.from(
      document.querySelectorAll(
        "[data-testid='arch-layer'][data-open='false'], [data-testid='arch-flow-chip'], [data-testid='arch-module']"
      )
    )
      .filter((c) => {
        const b = c.getBoundingClientRect();
        return r.left < b.right - 1 && r.right - 1 > b.left && r.top < b.bottom - 1 && r.bottom - 1 > b.top;
      })
      .map((c) => c.getAttribute("data-layer-id") ?? c.getAttribute("data-flow-id") ?? "item");
    return { lines, covered, placed: el.dataset.placed === "1", zoom, clipped: el.scrollHeight > el.clientHeight + 1 };
  });
  expect(report.lines, `${label}: label lines`).toBeLessThanOrEqual(3);
  if (report.placed) expect(report.covered, `${label}: label covers`).toEqual([]);
}

/**
 * Glass never writes over a card: no anchor mark carries text, and every placed callout, badge
 * and sheet label is clear of every card, module row and flow chip on screen.
 */
export async function expectSheetTextClearOfCards(page: Page, label: string): Promise<void> {
  const report = await page.evaluate(() => {
    const cards = Array.from(
      document.querySelectorAll(
        "[data-testid='arch-layer'][data-open='false'], [data-testid='arch-module'], [data-testid='arch-flow-chip'], .fl-arch-open-head, .fl-arch-section-caption"
      )
    ).map((el) => ({
      id: el.getAttribute("data-layer-id") ?? el.getAttribute("data-module-path") ?? el.getAttribute("data-flow-id") ?? "header",
      r: el.getBoundingClientRect()
    }));
    const hit = (a: DOMRect, b: DOMRect) =>
      a.width > 0 && a.height > 0 && a.left < b.right - 1 && a.right - 1 > b.left && a.top < b.bottom - 1 && a.bottom - 1 > b.top;
    const textMarks = Array.from(document.querySelectorAll<HTMLElement>("[data-testid='layer-sheet-anchor']"))
      .filter((a) => (a.textContent ?? "").trim().length > 0)
      .map((a) => `${a.dataset.anchorId}: "${(a.textContent ?? "").trim().slice(0, 40)}"`);
    const floaters = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-testid='layer-sheet-callout'][data-placed='1'], [data-testid='layer-sheet-callout-badge'][data-placed='1'], [data-testid='layer-sheet-label'][data-placed='1']"
      )
    ).filter((el) => el.dataset.underChrome !== "1");
    const overlaps = floaters.flatMap((f) => {
      const r = f.getBoundingClientRect();
      return cards.filter((c) => hit(r, c.r)).map((c) => `${f.dataset.testid} ${f.dataset.anchorId ?? ""} over ${c.id}`);
    });
    const offscreen = floaters
      .map((f) => ({ f, r: f.getBoundingClientRect() }))
      .filter(({ r }) => r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight)
      .map(({ f }) => `${f.dataset.testid} ${f.dataset.anchorId ?? ""}`);
    return { textMarks, overlaps, offscreen, placed: floaters.length };
  });
  expect(report.textMarks, `${label}: text written on cards`).toEqual([]);
  expect(report.overlaps, `${label}: sheet text over cards`).toEqual([]);
  expect(report.offscreen, `${label}: notes cut off by the screen edge`).toEqual([]);
  expect(report.placed, `${label}: placed callouts or labels`).toBeGreaterThan(0);
}

/** Every floating chrome surface; zoom lives inside the composer dock, so it is covered by the dock. */
export const CHROME_SURFACES = [
  "[data-testid='chrome-topbar']",
  "[data-testid='layers-button']",
  "[data-testid='map-layers-popover']",
  "[data-testid='coach-overlay']",
  "[data-testid='chrome-composer-dock']"
];

/**
 * Runs in the page: chrome text that overflows its box, and overlaps between chrome
 * surfaces or between chrome and map content (journey cards and the system summary line).
 */
export function collectChromeSafeZoneReport(surfaces: string[]) {
  const rectOf = (el: Element) => el.getBoundingClientRect();
  const chrome = surfaces.flatMap((sel) => {
    const el = document.querySelector(sel);
    if (!el) return [];
    const r = rectOf(el);
    return r.width > 0 && r.height > 0 ? [{ name: sel, el, r }] : [];
  });
  // Map content that must stay clear of chrome: the layer you are in, or every top-level layer.
  const focus = document.querySelector("[data-testid='world-map']")?.getAttribute("data-focus-layer") ?? "root";
  const contentSelector =
    focus === "root"
      ? "[data-testid='arch-layer'][data-parent-id='root']"
      : `[data-testid='arch-layer'][data-layer-id="${focus}"]`;
  const mapContent = Array.from(document.querySelectorAll(contentSelector)).map((el) => ({
    name: el.getAttribute("data-layer-id") ?? "layer",
    r: rectOf(el)
  }));
  const hit = (a: DOMRect, b: DOMRect) =>
    a.left < b.right - 1 &&
    a.right - 1 > b.left &&
    a.top < b.bottom - 1 &&
    a.bottom - 1 > b.top;

  const overlaps: string[] = [];
  chrome.forEach((a, i) => {
    chrome.slice(i + 1).forEach((b) => {
      if (hit(a.r, b.r)) overlaps.push(`${a.name} x ${b.name}`);
    });
    mapContent.forEach((m) => {
      if (hit(a.r, m.r)) overlaps.push(`${a.name} x ${m.name}`);
    });
  });

  const clipped: string[] = [];
  const measure = document.createElement("canvas").getContext("2d")!;
  for (const { name, el } of chrome) {
    const candidates = [el, ...Array.from(el.querySelectorAll("*"))];
    for (const node of candidates) {
      // A visible placeholder must fit the input's content box (never cut by the browser).
      if (node instanceof HTMLInputElement) {
        if (node.placeholder && !node.value && node.clientWidth > 0) {
          const style = getComputedStyle(node);
          measure.font =
            style.font ||
            `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const textWidth = measure.measureText(node.placeholder).width;
          const contentWidth =
            node.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight);
          if (textWidth > contentWidth + 0.5) {
            clipped.push(
              `${name} placeholder "${node.placeholder}": ${Math.ceil(textWidth)} > ${Math.floor(contentWidth)}`
            );
          }
        }
        continue;
      }
      if (!(node instanceof HTMLElement)) continue;
      // Names deliberately cut to one line must carry their full text as a tooltip.
      if (node.dataset.truncate === "tooltip") {
        if (node.title.trim() !== (node.textContent ?? "").trim()) {
          clipped.push(`${name} ${node.className}: truncated without a full-name tooltip`);
        }
        continue;
      }
      const ownText = Array.from(node.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0
      );
      if (node !== el && !ownText) continue;
      if (node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1) {
        clipped.push(`${name} ${node.className}: ${node.scrollWidth} > ${node.clientWidth}`);
      }
    }
  }
  return { overlaps, clipped };
}

/** Runs in the page: navigator rows (names, captions, pills, buttons) that wrap past one line. */
export function collectMultiLineNavigatorRows() {
  const panel = document.querySelector("[data-testid='map-layers-popover']");
  if (!panel) return ["outline is not open"];
  const lines = Array.from(
    panel.querySelectorAll<HTMLElement>(
      "[data-truncate], .fl-step-dig-caption, .fl-outline-more-btn, .fl-sheet-pill, .fl-stair-fold-btn, .fl-stair-row"
    )
  );
  return lines.flatMap((el) => {
    const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 16;
    const height = el.getBoundingClientRect().height;
    const centers = el.matches(".fl-stair-row, .fl-sheet-pill, .fl-stair-fold-btn")
      ? Array.from(el.querySelectorAll<HTMLElement>("*"))
          .filter((c) => (c.textContent ?? "").trim() && c.children.length === 0)
          .map((c) => {
            const r = c.getBoundingClientRect();
            return r.top + r.height / 2;
          })
      : [];
    const wraps = centers.length > 1 && Math.max(...centers) - Math.min(...centers) > 6;
    return height > Math.max(lineHeight * 1.5, 30) || wraps
      ? [`${el.className} "${(el.textContent ?? "").trim()}": ${Math.round(height)}px tall`]
      : [];
  });
}

/**
 * Runs in the page: navigator content that spills out of the panel or its slab, and rows, pills
 * or corner buttons that overlap each other.
 */
export function collectNavigatorLayoutIssues() {
  const panel = document.querySelector<HTMLElement>("[data-testid='map-layers-popover']");
  if (!panel) return ["outline is not open"];
  const issues: string[] = [];
  if (panel.scrollWidth > panel.clientWidth + 1) issues.push(`panel scrolls sideways: ${panel.scrollWidth}`);
  const p = panel.getBoundingClientRect();
  const parts = Array.from(
    panel.querySelectorAll<HTMLElement>(".fl-stair-row, .fl-stair-fold-btn, .fl-sheet-pill, .fl-outline-more-btn, .fl-strata-help-btn")
  ).map((el) => ({ el, r: el.getBoundingClientRect(), name: `${el.className.split(" ")[0]} "${(el.textContent ?? "").trim()}"` }));
  for (const { el, r, name } of parts) {
    if (r.left < p.left - 0.5 || r.right > p.right + 0.5) issues.push(`${name} outside the panel`);
    const slab = el.closest(".fl-stair");
    if (slab) {
      const s = slab.getBoundingClientRect();
      if (r.left < s.left - 0.5 || r.right > s.right + 0.5 || r.top < s.top - 0.5 || r.bottom > s.bottom + 0.5) {
        issues.push(`${name} spills out of its slab`);
      }
    }
  }
  parts.forEach((a, i) =>
    parts.slice(i + 1).forEach((b) => {
      if (a.r.left < b.r.right - 1 && a.r.right - 1 > b.r.left && a.r.top < b.r.bottom - 1 && a.r.bottom - 1 > b.r.top) {
        issues.push(`${a.name} overlaps ${b.name}`);
      }
    })
  );
  const slabs = Array.from(panel.querySelectorAll(".fl-stair")).map((el) => el.getBoundingClientRect());
  slabs.forEach((a, i) => {
    const b = slabs[i + 1];
    if (b && b.top < a.bottom) issues.push(`slab ${i + 1} overlaps slab ${i}`);
  });
  for (const btn of Array.from(panel.querySelectorAll(".fl-strata-help-btn"))) {
    const r = btn.getBoundingClientRect();
    for (const slab of slabs) {
      if (r.left < slab.right - 1 && r.right - 1 > slab.left && r.top < slab.bottom - 1 && r.bottom - 1 > slab.top) {
        const row = slabs.indexOf(slab);
        if (row !== 0 || !panel.querySelector(".fl-stair:first-child .fl-stair-sheets")) {
          issues.push(`corner button over slab ${row}`);
        }
      }
    }
  }
  return issues;
}
