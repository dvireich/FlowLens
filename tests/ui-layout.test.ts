import { describe, expect, it } from "vitest";
import { normalizeSettings, normalizeSnapshot } from "../src/ui/api";
import { placeContextCard, resolveContextCard } from "../src/ui/contextCard";
import { formatPlaceHash, parsePlaceHash, placeContextMenu } from "../src/ui/mapContextMenu";
import { computeRevealDelta } from "../src/ui/springCamera";
import { createDemoSnapshot } from "../src/ui/demoData";
import {
  aggregateParallelEdges,
  ARCH_CARD_WIDTH,
  buildArchitectureGraph,
  buildMainFlowGraph,
  buildScenarioOverviewGraph,
  buildScenarioSpineGraph,
  buildSemanticZoomGraph,
  computeBlastRadiusNodeIds,
  countLayeredEdgeCrossings,
  estimateArchCardHeight,
  estimateScenarioCardHeight,
  estimateScenarioStepHeight,
  filterArchitectureElements,
  getEdgeVisualPresentation,
  getNodeConnections,
  getNodeVisualMeta,
  getStageVisualMeta,
  humanizeArchTitle,
  minimizeColumnCrossings,
  parseOmniboxPreview,
  resolveSemanticZoomLevel,
  SCENARIO_CARD_WIDTH,
  SCENARIO_STEP_COMPACT_WIDTH,
  SCENARIO_STEP_EXPANDED_WIDTH,
  selectOptimalHandles,
  selectPreviewMembers,
  STAGE_CARD_WIDTH
} from "../src/ui/layout";
import { parseTrueDiffLines } from "../src/ui/components/PrecisionMicroscopeView";
import { segmentTextWithConcepts } from "../src/ui/concepts";
import {
  detectSyntaxLanguage,
  splitMarkdownCodeBlocks,
  tokenizeCodeLines,
  tokenizeUnifiedDiffRows
} from "../src/ui/syntaxHighlight";
import type { ArchNode, MoleCodeSnapshot, FlowScenario } from "../src/ui/types";
import { getChromeBarGeometry, getChromeSafeInsets } from "../src/ui/chromeSafeZone";
import { groupJourneys } from "../src/ui/systemOutline";

import { createSpringCameraController } from "../src/ui/springCamera";
import { computeWorldMapLayout } from "../src/ui/worldLayoutEngine";
import { createLayoutWorkerSession } from "../src/ui/layoutWorker";

describe("MoleCode UI Layout, Filtering & Badge Contracts", () => {
  it("lays out Main Flow stages in non-overlapping left-to-right order with improvement and pin metadata", () => {
    const snapshot = createDemoSnapshot();
    const { nodes, edges } = buildMainFlowGraph(snapshot, {
      selectedStageId: "stage-ingress",
      highlightHotspots: true
    });

    expect(nodes).toHaveLength(4);
    expect(edges).toHaveLength(3);

    // Stages progress monotonically from left to right
    for (let i = 1; i < nodes.length; i += 1) {
      const prevRightEdge = nodes[i - 1].position.x + STAGE_CARD_WIDTH;
      expect(nodes[i].position.x).toBeGreaterThan(prevRightEdge + 40);
    }

    const ingressNode = nodes.find((n) => n.id === "stage-ingress");
    expect(ingressNode?.data.isSelected).toBe(true);
    expect(ingressNode?.data.meta.hasImprovements).toBe(true);
    expect(ingressNode?.data.meta.highestSeverity).toBe("high");
    expect(ingressNode?.data.meta.pinnedCount).toBe(1);
  });

  it("synthesizes sequential stage edges when mainFlow.edges is empty", () => {
    const snapshot = createDemoSnapshot();
    snapshot.mainFlow.edges = [];

    const { nodes, edges } = buildMainFlowGraph(snapshot);
    expect(nodes).toHaveLength(4);
    expect(edges).toHaveLength(3);
    expect(edges[0].source).toBe("stage-ingress");
    expect(edges[0].target).toBe("stage-orchestration");
  });

  it("computes Architecture Dagre layout in both LR and TB directions without overlapping cards", () => {
    const snapshot = createDemoSnapshot();
    const lr = buildArchitectureGraph(
      snapshot,
      { viewMode: "architecture" },
      { direction: "LR" }
    );
    const tb = buildArchitectureGraph(
      snapshot,
      { viewMode: "architecture" },
      { direction: "TB" }
    );

    expect(lr.nodes).toHaveLength(snapshot.nodes.length);
    expect(tb.nodes).toHaveLength(snapshot.nodes.length);

    // Ensure no two positioned nodes overlap in LR layout
    for (let i = 0; i < lr.nodes.length; i += 1) {
      for (let j = i + 1; j < lr.nodes.length; j += 1) {
        const a = lr.nodes[i];
        const b = lr.nodes[j];
        const hA = estimateArchCardHeight(a.data.node);
        const hB = estimateArchCardHeight(b.data.node);

        const xOverlap =
          a.position.x < b.position.x + ARCH_CARD_WIDTH &&
          a.position.x + ARCH_CARD_WIDTH > b.position.x;
        const yOverlap =
          a.position.y < b.position.y + hB &&
          a.position.y + hA > b.position.y;

        expect(xOverlap && yOverlap).toBe(false);
      }
    }
  });

  it("filters Blast Radius to changed components and their immediate 1-hop callers/callees while excluding distant unchanged nodes", () => {
    const snapshot = createDemoSnapshot();

    // Add an isolated 2-hop unchanged component connected only to unchanged ILedgerRepository
    const distantUnchanged: ArchNode = {
      id: "node-distant-archiver",
      name: "ColdStorageArchiver",
      kind: "service",
      language: "csharp",
      layer: "infrastructure",
      filePath: "src/Infrastructure/ColdStorageArchiver.cs",
      startLine: 1,
      endLine: 40,
      diffStatus: "unchanged",
      inBlastRadius: false,
      summary: "Unrelated nightly cold storage job.",
      implementsInterfaces: [],
      fields: [],
      methods: [],
      improvementIds: []
    };
    snapshot.nodes.push(distantUnchanged);
    snapshot.edges.push({
      id: "edge-distant-unchanged",
      source: "node-distant-archiver",
      target: "node-ledger-interface",
      kind: "imports",
      diffStatus: "unchanged"
    });

    const blastIds = computeBlastRadiusNodeIds(snapshot.nodes, snapshot.edges);
    expect(blastIds.has("node-checkout-controller")).toBe(true);
    expect(blastIds.has("node-fraud-evaluator")).toBe(true);
    expect(blastIds.has("node-settlement-policy")).toBe(true); // 1-hop callee of modified OrderOrchestrator
    expect(blastIds.has("node-distant-archiver")).toBe(false); // 2-hop unchanged excluded

    const filtered = filterArchitectureElements(snapshot, {
      viewMode: "blast-radius"
    });
    const ids = filtered.nodes.map((n) => n.id);
    expect(ids).toContain("node-settlement-policy");
    expect(ids).not.toContain("node-distant-archiver");
  });

  it("supports Stage drill-down, Layer filtering, Hotspot filtering, and Search queries", () => {
    const snapshot = createDemoSnapshot();

    const stageFocused = filterArchitectureElements(snapshot, {
      viewMode: "architecture",
      focusedStageId: "stage-orchestration"
    });
    expect(stageFocused.nodes.map((n) => n.id).sort()).toEqual([
      "node-fraud-evaluator",
      "node-legacy-rule-checker",
      "node-order-orchestrator"
    ]);

    const infraOnly = filterArchitectureElements(snapshot, {
      viewMode: "architecture",
      activeLayers: ["infrastructure"]
    });
    expect(infraOnly.nodes.map((n) => n.id).sort()).toEqual([
      "node-sql-ledger-repo",
      "node-stripe-gateway"
    ]);

    const hotspotsOnly = filterArchitectureElements(snapshot, {
      viewMode: "architecture",
      onlyImprovements: true
    });
    expect(hotspotsOnly.nodes.map((n) => n.id)).toContain(
      "node-checkout-controller"
    );
    expect(hotspotsOnly.nodes.map((n) => n.id)).toContain("node-stripe-gateway");
    expect(hotspotsOnly.nodes.map((n) => n.id)).not.toContain(
      "node-settlement-policy"
    );

    const searchByInterface = filterArchitectureElements(snapshot, {
      viewMode: "architecture",
      searchQuery: "ipaymentgateway"
    });
    expect(searchByInterface.nodes.map((n) => n.id)).toEqual([
      "node-stripe-gateway"
    ]);
  });

  it("prioritizes changed members and caps card preview list for zero visual clutter", () => {
    const noisyNode: ArchNode = {
      id: "node-noisy",
      name: "BigService",
      kind: "service",
      language: "typescript",
      layer: "application",
      filePath: "src/big.ts",
      startLine: 1,
      endLine: 200,
      diffStatus: "modified",
      inBlastRadius: true,
      summary: "Service with many members",
      implementsInterfaces: [],
      fields: [
        { name: "unchangedField", typeName: "string", line: 3, diffStatus: "unchanged" },
        { name: "addedField", typeName: "number", line: 4, diffStatus: "added" }
      ],
      methods: [
        {
          id: "m1",
          name: "alphaUnchanged",
          signature: "alphaUnchanged()",
          startLine: 10,
          endLine: 15,
          diffStatus: "unchanged",
          callsInternal: [],
          callsExternal: []
        },
        {
          id: "m2",
          name: "betaModified",
          signature: "betaModified()",
          startLine: 20,
          endLine: 30,
          diffStatus: "modified",
          callsInternal: [],
          callsExternal: []
        },
        {
          id: "m3",
          name: "gammaRemoved",
          signature: "gammaRemoved()",
          startLine: 35,
          endLine: 40,
          diffStatus: "removed",
          callsInternal: [],
          callsExternal: []
        },
        {
          id: "m4",
          name: "deltaUnchanged",
          signature: "deltaUnchanged()",
          startLine: 45,
          endLine: 50,
          diffStatus: "unchanged",
          callsInternal: [],
          callsExternal: []
        }
      ],
      improvementIds: []
    };

    const preview = selectPreviewMembers(noisyNode, 4);
    expect(preview.items).toHaveLength(4);
    expect(preview.hiddenCount).toBe(2);
    expect(preview.items[0].diffStatus).toBe("added");
    expect(preview.items[1].diffStatus).toBe("modified");
    expect(preview.items[2].diffStatus).toBe("removed");
  });

  it("maps diff colors, DI viaInterface labels, violet improvements, and pinned note badges accurately", () => {
    const snapshot = createDemoSnapshot();
    const addedNode = snapshot.nodes.find((n) => n.id === "node-fraud-evaluator")!;
    const removedNode = snapshot.nodes.find(
      (n) => n.id === "node-legacy-rule-checker"
    )!;
    const controllerNode = snapshot.nodes.find(
      (n) => n.id === "node-checkout-controller"
    )!;

    const addedMeta = getNodeVisualMeta(
      addedNode,
      snapshot.improvements,
      snapshot.pinnedChanges
    );
    expect(addedMeta.diffBadgeLabel).toBe("+ ADDED");
    expect(addedMeta.diffColor).toBe("#10b981");
    expect(addedMeta.hasImprovements).toBe(true);

    const removedMeta = getNodeVisualMeta(
      removedNode,
      snapshot.improvements,
      snapshot.pinnedChanges
    );
    expect(removedMeta.diffBadgeLabel).toBe("- REMOVED");
    expect(removedMeta.isRemoved).toBe(true);

    const controllerMeta = getNodeVisualMeta(
      controllerNode,
      snapshot.improvements,
      snapshot.pinnedChanges
    );
    expect(controllerMeta.pinnedCount).toBe(1);
    expect(controllerMeta.highestSeverity).toBe("high");

    const stageMeta = getStageVisualMeta(
      snapshot.mainFlow.stages[0],
      snapshot.improvements,
      snapshot.pinnedChanges
    );
    expect(stageMeta.hasImprovements).toBe(true);
    expect(stageMeta.pinnedCount).toBe(1);

    const diEdge = snapshot.edges.find((e) => e.id === "edge-orch-fraud")!;
    const diPres = getEdgeVisualPresentation(diEdge);
    expect(diPres.stroke).toBe("#10b981");
    expect(diPres.animated).toBe(true);
    expect(diPres.isDiResolved).toBe(true);
    expect(diPres.label).toContain("via IFraudRiskEvaluator");

    const connections = getNodeConnections(
      "node-order-orchestrator",
      snapshot.nodes,
      snapshot.edges
    );
    expect(connections.inboundCallers).toHaveLength(1);
    expect(connections.inboundCallers[0].peerName).toBe("CheckoutController");
    expect(connections.outboundCalls.length).toBeGreaterThanOrEqual(4);
  });

  it("parses GitHub PRs, Azure DevOps PRs, compare ranges, local paths, and branches in the Omnibox", () => {
    expect(
      parseOmniboxPreview("https://github.com/dvireich/MoleCode/pull/128")
    ).toEqual({
      kind: "github-pr",
      badge: "GitHub PR #128",
      detail: "dvireich/MoleCode on github.com"
    });

    expect(
      parseOmniboxPreview(
        "https://dev.azure.com/contoso/Payments/_git/OrderPulse/pullrequest/904"
      )
    ).toEqual({
      kind: "azdo-pr",
      badge: "Azure DevOps PR #904",
      detail: "Repository OrderPulse"
    });

    expect(
      parseOmniboxPreview(
        "https://contoso.visualstudio.com/Payments/_git/OrderPulse/pullrequest/77"
      ).kind
    ).toBe("azdo-pr");

    expect(parseOmniboxPreview("main...feat/violet-cards")).toEqual({
      kind: "compare",
      badge: "Branch Diff",
      detail: "main → feat/violet-cards"
    });

    expect(parseOmniboxPreview("C:\\Repositories\\MoleCode").kind).toBe(
      "local-path"
    );
    expect(parseOmniboxPreview("feat/new-ui").kind).toBe("branch");
  });

  it("normalizes partial or empty API responses gracefully without throwing", () => {
    const normalized: MoleCodeSnapshot = normalizeSnapshot({});
    expect(normalized.nodes).toEqual([]);
    expect(normalized.edges).toEqual([]);
    expect(normalized.mainFlow.stages).toEqual([]);
    expect(normalized.improvements).toEqual([]);
    expect(normalized.pinnedChanges).toEqual([]);
    expect(normalized.target.availableBranches).toEqual([]);
    expect(normalized.target.openPullRequests).toEqual([]);

    const settings = normalizeSettings(null, normalized);
    expect(settings.ai.understandingProvider).toBe("auto");
    expect(settings.forges.githubHost).toBe("github.com");
  });

  it("aggregates parallel (source, target) edges, eliminates crossings via barycenter + swap, and routes skip/backward ports cleanly", () => {
    const parallel = aggregateParallelEdges([
      {
        id: "e1",
        source: "A",
        target: "B",
        kind: "imports",
        label: "imports",
        diffStatus: "unchanged"
      },
      {
        id: "e2",
        source: "A",
        target: "B",
        kind: "calls",
        label: "SubmitOrder()",
        diffStatus: "added",
        viaInterface: "IOrderService",
        isResolvedFromInterface: true
      },
      {
        id: "e3",
        source: "A",
        target: "B",
        kind: "calls",
        label: "CancelOrder()",
        diffStatus: "modified"
      }
    ]);

    expect(parallel).toHaveLength(1);
    expect(parallel[0].aggregatedCount).toBe(3);
    expect(parallel[0].diffStatus).toBe("added");
    expect(parallel[0].viaInterface).toBe("IOrderService");
    expect(parallel[0].label).toContain("3 calls");

    // Tangled 3-column graph where inverted ordering creates 4 crossings, while optimal ordering has 0 crossings
    const tangledCols = [
      ["u1", "u2", "u3"],
      ["m3", "m1", "m2"],
      ["v2", "v3", "v1"]
    ];
    const untangleEdges = [
      { source: "u1", target: "m1" },
      { source: "u2", target: "m2" },
      { source: "u3", target: "m3" },
      { source: "m1", target: "v1" },
      { source: "m2", target: "v2" },
      { source: "m3", target: "v3" }
    ];

    const crossingsBefore = countLayeredEdgeCrossings(tangledCols, untangleEdges);
    expect(crossingsBefore).toBeGreaterThanOrEqual(3);

    const untangled = minimizeColumnCrossings(tangledCols, untangleEdges);
    const crossingsAfter = countLayeredEdgeCrossings(untangled, untangleEdges);
    expect(crossingsAfter).toBe(0);

    // Multi-handle port routing: obstructed skip-column edge routes via bottom->bottom arc instead of cutting across middle card
    const boxes = [
      { id: "c0", col: 0, x: 0, y: 0, width: 344, height: 200, centerX: 172, centerY: 100 },
      { id: "c1", col: 1, x: 560, y: 0, width: 344, height: 200, centerX: 732, centerY: 100 },
      { id: "c2", col: 2, x: 1120, y: 0, width: 344, height: 200, centerX: 1292, centerY: 100 }
    ];
    const skipPorts = selectOptimalHandles({
      sourceBox: boxes[0],
      targetBox: boxes[2],
      allBoxes: boxes,
      direction: "LR",
      edgeIndex: 0
    });
    expect(skipPorts.sourceHandle).toBe("source-bottom");
    expect(skipPorts.targetHandle).toBe("target-bottom");

    const backPorts = selectOptimalHandles({
      sourceBox: boxes[2],
      targetBox: boxes[0],
      allBoxes: boxes,
      direction: "LR",
      edgeIndex: 0
    });
    expect(backPorts.sourceHandle).toBe("source-bottom");
    expect(backPorts.targetHandle).toBe("target-bottom");
  });

  it("arranges >4 Main Flow stages into a 2-row snake grid for legible zoom and filters noisy skip-to-external links by default", () => {
    const snap = createDemoSnapshot();
    snap.mainFlow.stages = [
      { ...snap.mainFlow.stages[0], id: "s1", order: 1, layer: "presentation" },
      { ...snap.mainFlow.stages[1], id: "s2", order: 2, layer: "api" },
      { ...snap.mainFlow.stages[2], id: "s3", order: 3, layer: "application" },
      { ...snap.mainFlow.stages[3], id: "s4", order: 4, layer: "domain" },
      { ...snap.mainFlow.stages[3], id: "s5", order: 5, layer: "infrastructure" },
      { ...snap.mainFlow.stages[3], id: "s6", order: 6, layer: "external" }
    ];
    snap.mainFlow.edges = [
      { id: "e12", sourceStageId: "s1", targetStageId: "s2", label: "call", diffStatus: "unchanged", underlyingEdgeIds: [] },
      { id: "e23", sourceStageId: "s2", targetStageId: "s3", label: "call", diffStatus: "unchanged", underlyingEdgeIds: [] },
      { id: "e34", sourceStageId: "s3", targetStageId: "s4", label: "call", diffStatus: "unchanged", underlyingEdgeIds: [] },
      { id: "e45", sourceStageId: "s4", targetStageId: "s5", label: "call", diffStatus: "unchanged", underlyingEdgeIds: [] },
      { id: "e56", sourceStageId: "s5", targetStageId: "s6", label: "io", diffStatus: "unchanged", underlyingEdgeIds: [] },
      { id: "e26-noisy", sourceStageId: "s2", targetStageId: "s6", label: "noisy ext", diffStatus: "unchanged", underlyingEdgeIds: [] },
      { id: "e36-noisy", sourceStageId: "s3", targetStageId: "s6", label: "noisy ext", diffStatus: "unchanged", underlyingEdgeIds: [] }
    ];

    const compact = buildMainFlowGraph(snap, { showAllLinks: false });
    expect(compact.nodes).toHaveLength(6);
    const distinctYs = new Set(compact.nodes.map((n) => n.position.y));
    expect(distinctYs.size).toBe(2);
    expect(compact.hiddenLinksCount).toBe(2);
    expect(compact.edges.some((e) => e.id === "e26-noisy")).toBe(false);

    const expanded = buildMainFlowGraph(snap, { showAllLinks: true });
    expect(expanded.edges.some((e) => e.id === "e26-noisy")).toBe(true);
  });

  it("supports 3-level Google-Maps Semantic Zoom (macro <-> subflow <-> component) with hysteresis and spatially anchored territories", () => {
    // Verify hysteresis prevents threshold flicker
    expect(resolveSemanticZoomLevel(0.38, "macro")).toBe("macro");
    expect(resolveSemanticZoomLevel(0.45, "macro")).toBe("macro");
    expect(resolveSemanticZoomLevel(0.49, "macro")).toBe("subflow");
    expect(resolveSemanticZoomLevel(0.44, "subflow")).toBe("subflow");
    expect(resolveSemanticZoomLevel(0.4, "subflow")).toBe("macro");
    expect(resolveSemanticZoomLevel(0.87, "subflow")).toBe("component");
    expect(resolveSemanticZoomLevel(0.81, "component")).toBe("component");
    expect(resolveSemanticZoomLevel(0.76, "component")).toBe("subflow");

    const snap = createDemoSnapshot();
    const l1 = buildSemanticZoomGraph(snap, "macro");
    const l2 = buildSemanticZoomGraph(snap, "subflow");
    const l3 = buildSemanticZoomGraph(snap, "component");

    expect(l1.nodes.every((n) => n.type === "stageFlow")).toBe(true);
    expect(l2.nodes.some((n) => n.type === "stageContainer")).toBe(true);
    expect(l2.nodes.some((n) => n.type === "subFlow")).toBe(true);
    expect(l3.nodes.some((n) => n.type === "archComponent")).toBe(true);

    // Stage world territories stay 100% anchored in-place across L1, L2, and L3!
    for (const [stageId, b1] of l1.stageBounds.entries()) {
      expect(l2.stageBounds.get(stageId)).toEqual(b1);
      expect(l3.stageBounds.get(stageId)).toEqual(b1);
    }

    // Verify zero L3 component bounding-box overlaps inside anchored territories
    const compNodes = l3.nodes.filter((n) => n.type === "archComponent");
    for (let i = 0; i < compNodes.length; i += 1) {
      for (let j = i + 1; j < compNodes.length; j += 1) {
        const a = compNodes[i];
        const b = compNodes[j];
        const hA = estimateArchCardHeight(a.data.node as ArchNode);
        const hB = estimateArchCardHeight(b.data.node as ArchNode);
        const xOverlap =
          a.position.x < b.position.x + ARCH_CARD_WIDTH &&
          a.position.x + ARCH_CARD_WIDTH > b.position.x;
        const yOverlap =
          a.position.y < b.position.y + hB &&
          a.position.y + hA > b.position.y;
        expect(xOverlap && yOverlap).toBe(false);
      }
    }

    expect(
      humanizeArchTitle({
        name: "SqlLedgerRepository",
        kind: "repository",
        layer: "infrastructure"
      })
    ).toBe("SQL Ledger Persistence");
  });

  it("builds non-overlapping Scenario Rung 1, Rung 2 (compact), and Rung 3 (expanded) graphs with zero foo() edge syntax and fallback synthesis", () => {
    const snap = createDemoSnapshot();

    // Rung 1: Complete Google-Maps World Map (canonical journey rank order, unreached group included, zero overlaps)
    const r1 = buildScenarioOverviewGraph(snap);
    const r1FlowNodes = r1.nodes.filter((n) => n.type === "scenarioCard");
    expect(r1FlowNodes.length).toBe(r1.scenarios.length);
    expect(r1.nodes.some((n) => n.type === "unreachedGroup")).toBe(true);

    for (let i = 0; i < r1FlowNodes.length; i += 1) {
      for (let j = i + 1; j < r1FlowNodes.length; j += 1) {
        const a = r1FlowNodes[i];
        const b = r1FlowNodes[j];
        const bA = r1.regionBounds.get(
          (a.data as { scenario: { id: string } }).scenario.id
        )!;
        const bB = r1.regionBounds.get(
          (b.data as { scenario: { id: string } }).scenario.id
        )!;
        const xOverlap = bA.x < bB.x + bB.width && bA.x + bA.width > bB.x;
        const yOverlap = bA.y < bB.y + bB.height && bA.y + bA.height > bB.y;
        expect(xOverlap && yOverlap).toBe(false);
      }
    }

    // Verify "Highlight Changes" (`onlyChanged: true`) is a non-destructive overlay (never hides unchanged flows!)
    const rOverlay = buildScenarioOverviewGraph(snap, { onlyChanged: true });
    expect(
      rOverlay.nodes.filter((n) => n.type === "scenarioCard").length
    ).toBe(r1.scenarios.length);

    // Verify in-place flow expansion keeps all sibling flows on the map with zero region overlap
    const rExpanded = buildScenarioOverviewGraph(
      snap,
      {},
      { expandedFlowIds: new Set(["scen-realtime-checkout"]) }
    );
    expect(
      rExpanded.nodes.filter((n) => n.type === "scenarioCard").length
    ).toBe(r1.scenarios.length);
    expect(
      rExpanded.nodes.filter((n) => n.type === "scenarioStep").length
    ).toBe(4);

    // Rung 2: Compact Causal Spine (2-row snake for 4 steps, zero overlaps, zero foo() edge labels)
    const r2 = buildScenarioSpineGraph(snap, "scen-realtime-checkout", {
      expanded: false,
      playheadStepId: "step-fraud-scoring"
    });
    expect(r2.nodes).toHaveLength(4);
    expect(r2.edges).toHaveLength(3);
    expect(
      r2.nodes.find((n) => n.id === "step:step-fraud-scoring")?.data
        .isPlayheadActive
    ).toBe(true);

    for (const edge of r2.edges) {
      const labelText = typeof edge.label === "string" ? edge.label : "";
      expect(labelText).not.toMatch(/\(\)/);
    }

    for (let i = 0; i < r2.nodes.length; i += 1) {
      for (let j = i + 1; j < r2.nodes.length; j += 1) {
        const a = r2.nodes[i];
        const b = r2.nodes[j];
        const hA = estimateScenarioStepHeight(
          a.data.step,
          false,
          a.data.collaborators.length
        );
        const hB = estimateScenarioStepHeight(
          b.data.step,
          false,
          b.data.collaborators.length
        );
        const xOverlap =
          a.position.x < b.position.x + SCENARIO_STEP_COMPACT_WIDTH &&
          a.position.x + SCENARIO_STEP_COMPACT_WIDTH > b.position.x;
        const yOverlap =
          a.position.y < b.position.y + hB &&
          a.position.y + hA > b.position.y;
        expect(xOverlap && yOverlap).toBe(false);
      }
    }

    // Rung 3: Expanded Decisions, Collaborators & Data Contracts (zero overlaps, DI badges resolved)
    const r3 = buildScenarioSpineGraph(snap, "scen-realtime-checkout", {
      expanded: true
    });
    expect(r3.nodes).toHaveLength(4);
    const fraudStepNode = r3.nodes.find(
      (n) => n.id === "step:step-fraud-scoring"
    );
    expect(
      fraudStepNode?.data.collaborators.some((c) =>
        c.diBadge?.includes("IFraudRiskEvaluator")
      )
    ).toBe(true);

    for (let i = 0; i < r3.nodes.length; i += 1) {
      for (let j = i + 1; j < r3.nodes.length; j += 1) {
        const a = r3.nodes[i];
        const b = r3.nodes[j];
        const hA = estimateScenarioStepHeight(
          a.data.step,
          true,
          a.data.collaborators.length
        );
        const hB = estimateScenarioStepHeight(
          b.data.step,
          true,
          b.data.collaborators.length
        );
        const xOverlap =
          a.position.x < b.position.x + SCENARIO_STEP_EXPANDED_WIDTH &&
          a.position.x + SCENARIO_STEP_EXPANDED_WIDTH > b.position.x;
        const yOverlap =
          a.position.y < b.position.y + hB &&
          a.position.y + hA > b.position.y;
        expect(xOverlap && yOverlap).toBe(false);
      }
    }

    // Fallback scenario synthesis when backend snapshot omits scenarios
    const legacySnap = normalizeSnapshot({
      ...snap,
      scenarios: undefined
    });
    expect(legacySnap.scenarios?.length).toBeGreaterThanOrEqual(1);
    expect(legacySnap.scenarios?.[0].steps.length).toBe(4);
  });

  it("parses unified git diff headers into true oldLine and newLine file numbers", () => {
    const hunk = [
      "@@ -10,4 +15,5 @@ public async Task ExecuteAsync()",
      "   var a = 1;",
      "-  var legacy = true;",
      "+  var guard = CheckRisk();",
      "+  if (!guard) return;",
      "   var b = 2;",
      "   return;"
    ].join("\n");

    const parsed = parseTrueDiffLines(hunk);
    expect(parsed[0]).toMatchObject({
      kind: "hunk",
      oldLine: null,
      newLine: null
    });
    expect(parsed[1]).toMatchObject({
      kind: "context",
      oldLine: 10,
      newLine: 15
    });
    expect(parsed[2]).toMatchObject({
      kind: "del",
      oldLine: 11,
      newLine: null
    });
    expect(parsed[3]).toMatchObject({
      kind: "add",
      oldLine: null,
      newLine: 16
    });
    expect(parsed[4]).toMatchObject({
      kind: "add",
      oldLine: null,
      newLine: 17
    });
    expect(parsed[5]).toMatchObject({
      kind: "context",
      oldLine: 12,
      newLine: 18
    });
    expect(parsed[6]).toMatchObject({
      kind: "context",
      oldLine: 13,
      newLine: 19
    });
  });

  it("tokenizes TS/TSX, C#, Python, SQL, and unified diffs with multi-line comment state and safe XSS-free text preservation", () => {
    expect(detectSyntaxLanguage("src/ui/App.tsx")).toBe("typescript");
    expect(detectSyntaxLanguage("Controllers/CheckoutController.cs")).toBe(
      "csharp"
    );
    expect(detectSyntaxLanguage("workers/fraud_job.py")).toBe("python");
    expect(detectSyntaxLanguage("queries/ledger.sql")).toBe("sql");
    expect(detectSyntaxLanguage("powershell")).toBe("shell");

    // 1. TSX with multi-line block comment, JSX tags, generics & angle brackets
    const tsxLines = [
      "/* Multi-line header",
      "   still inside comment */",
      'export async function View<T>(amt: number) {',
      '  if (amt <= 0) return <Alert msg="<script>&" />;',
      "}"
    ];
    const tsxTokens = tokenizeCodeLines(tsxLines, "src/View.tsx");
    expect(tsxTokens[0].every((t) => t.kind === "comment")).toBe(true);
    expect(tsxTokens[1].every((t) => t.kind === "comment")).toBe(true);
    expect(
      tsxTokens[2].some((t) => t.kind === "keyword" && t.text === "export")
    ).toBe(true);
    expect(
      tsxTokens[2].some((t) => t.kind === "control" && t.text === "async")
    ).toBe(true);
    expect(
      tsxTokens[2].some((t) => t.kind === "function" && t.text === "View")
    ).toBe(true);
    expect(
      tsxTokens[3].some((t) => t.kind === "jsx-tag" && t.text === "Alert")
    ).toBe(true);
    // Exact round-trip text preservation (no HTML escaping mutations or lost chars)
    expect(tsxTokens.map((row) => row.map((t) => t.text).join("")).join("\n")).toBe(
      tsxLines.join("\n")
    );

    // 2. C# attributes, Task<T>, decimal suffixes & control flow
    const csLines = [
      '[HttpPost("/api/checkout")]',
      "public async Task<OrderInvoice> SubmitCheckout(decimal amount = 5000m)",
      "{",
      '    if (amount <= 0) throw new ArgumentException("Invalid");',
      "}"
    ];
    const csTokens = tokenizeCodeLines(csLines, "CheckoutController.cs");
    expect(
      csTokens[0].some((t) => t.kind === "decorator" && t.text === "[HttpPost")
    ).toBe(true);
    expect(
      csTokens[1].some((t) => t.kind === "type" && t.text === "OrderInvoice")
    ).toBe(true);
    expect(
      csTokens[1].some((t) => t.kind === "number" && t.text === "5000m")
    ).toBe(true);

    // 3. Python triple-quoted docstring across lines + def/elif
    const pyLines = [
      "def score_risk(amount: float):",
      '    """',
      "    Multi-line docstring",
      '    """',
      "    if amount > 100:",
      "        return True"
    ];
    const pyTokens = tokenizeCodeLines(pyLines, "risk.py");
    expect(
      pyTokens[0].some((t) => t.kind === "keyword" && t.text === "def")
    ).toBe(true);
    expect(pyTokens[2].every((t) => t.kind === "string")).toBe(true);
    expect(
      pyTokens[5].some((t) => t.kind === "constant" && t.text === "True")
    ).toBe(true);

    // 4. Unified diff rows retain full syntax tokens across context, del, and add rows
    const diffRows = parseTrueDiffLines(
      [
        "@@ -4,3 +4,4 @@",
        " public class CheckoutController {",
        "-    public void OldCall() {}",
        '+    public async Task Submit(string sku = "pro") {}'
      ].join("\n")
    );
    const diffTokens = tokenizeUnifiedDiffRows(
      diffRows,
      "CheckoutController.cs"
    );
    expect(
      diffTokens[2].some((t) => t.kind === "function" && t.text === "OldCall")
    ).toBe(true);
    expect(
      diffTokens[3].some((t) => t.kind === "control" && t.text === "async")
    ).toBe(true);
    expect(
      diffTokens[3].some((t) => t.kind === "string" && t.text === '"pro"')
    ).toBe(true);

    // 5. Markdown fenced code block splitter for AI Q&A answers
    const segments = splitMarkdownCodeBlocks(
      "הסבר קצר:\n```csharp\nawait _fraudEngine.EvaluateRisk(sku);\n```\nסיום."
    );
    expect(segments).toHaveLength(3);
    expect(segments[1]).toEqual({
      kind: "code",
      languageHint: "csharp",
      content: "await _fraudEngine.EvaluateRisk(sku);"
    });
  });

  it("matches inline Concept terms (API, SSE, MCP, Layer Bypass) on strict word boundaries and resolves Google-Maps LOD hysteresis", () => {
    const segs = segmentTextWithConcepts("HTTP Server · Local API & SSE");
    const matchedTerms = segs
      .filter((s) => s.kind === "concept")
      .map((s) => s.text);
    expect(matchedTerms).toEqual(["API", "SSE"]);

    // Never match substrings inside ordinary words ("rapid", "passed", "prism")
    const cleanWords = segmentTextWithConcepts(
      "A rapid check passed through the prism cleanly."
    );
    expect(cleanWords.some((s) => s.kind === "concept")).toBe(false);

    // Multi-word concepts
    const multiSegs = segmentTextWithConcepts(
      "Uses Dependency Injection to avoid a Layer Bypass on Pull Requests."
    );
    const multiTerms = multiSegs
      .filter((s) => s.kind === "concept")
      .map((s) => (s.kind === "concept" ? s.concept.id : ""));
    expect(multiTerms).toEqual(["di", "layer-bypass", "pull-request"]);

    // Spring camera rubber-band pan clamping keeps content visible even after 50 wheel notches
    let latestState = { x: 80, y: 80, zoom: 1 };
    const cam = createSpringCameraController({
      initial: latestState,
      onApplyFrame: (st) => {
        latestState = st;
      }
    });
    cam.setContentBounds({ x: 0, y: 0, width: 1200, height: 800 }, 1440, 900);
    for (let i = 0; i < 50; i += 1) {
      cam.panBy(-200, -200);
    }
    // Even after -10,000px of attempted panning, rubber-band clamp keeps content inside viewport
    expect(latestState.x).toBeGreaterThan(-1100);
    expect(latestState.y).toBeGreaterThan(-700);
    cam.dispose();
  });

  it("computes non-overlapping worldLayoutEngine regions and routes orthogonal edges around intermediate obstacles", () => {
    const snap = createDemoSnapshot();
    const scenarios = snap.scenarios ?? [];
    // Link scenario 0 -> scenario 2 across columns to test obstacle-avoiding orthogonal routing
    if (scenarios.length >= 3) {
      scenarios[0]!.continuesInto = [scenarios[2]!.id];
      scenarios[2]!.calledFrom = [scenarios[0]!.id];
    }

    const overviewLayout = computeWorldMapLayout({
      scenarios,
      nodes: snap.nodes,
      edges: snap.edges,
      coverageItemCount: 2,
      expandedFlowIds: [],
      expandedDesignStepIds: []
    });

    expect(overviewLayout.regions).toHaveLength(scenarios.length);

    // Zero collision-box intersections in overview (including 2.5D stack overhang!)
    for (let i = 0; i < overviewLayout.regions.length; i += 1) {
      for (let j = i + 1; j < overviewLayout.regions.length; j += 1) {
        const a = overviewLayout.regions[i]!.collisionBounds;
        const b = overviewLayout.regions[j]!.collisionBounds;
        const ox = a.x < b.x + b.width && a.x + a.width > b.x;
        const oy = a.y < b.y + b.height && a.y + b.height > b.y;
        expect(ox && oy).toBe(false);
      }
    }

    // Zero collision-box intersections after diving into a flow + expanding step design
    const divedLayout = computeWorldMapLayout({
      scenarios,
      nodes: snap.nodes,
      edges: snap.edges,
      coverageItemCount: 2,
      expandedFlowIds: [scenarios[0]!.id],
      expandedDesignStepIds: [scenarios[0]!.steps[0]!.id]
    });

    for (let i = 0; i < divedLayout.regions.length; i += 1) {
      for (let j = i + 1; j < divedLayout.regions.length; j += 1) {
        const a = divedLayout.regions[i]!.collisionBounds;
        const b = divedLayout.regions[j]!.collisionBounds;
        const ox = a.x < b.x + b.width && a.x + a.width > b.x;
        const oy = a.y < b.y + b.height && a.y + b.height > b.y;
        expect(ox && oy).toBe(false);
      }
    }

    // Every routed journey edge avoids all non-endpoint region boxes!
    for (const edge of divedLayout.edges.filter((e) => e.kind === "journey")) {
      for (const reg of divedLayout.regions) {
        if (
          reg.scenario.id === edge.sourceId ||
          reg.scenario.id === edge.targetId
        ) {
          continue;
        }
        const box = reg.bounds;
        for (let k = 0; k < edge.points.length - 1; k += 1) {
          const p1 = edge.points[k]!;
          const p2 = edge.points[k + 1]!;
          const minX = Math.min(p1.x, p2.x);
          const maxX = Math.max(p1.x, p2.x);
          const minY = Math.min(p1.y, p2.y);
          const maxY = Math.max(p1.y, p2.y);
          const hit =
            maxX > box.x + 1 &&
            minX < box.x + box.width - 1 &&
            maxY > box.y + 1 &&
            minY < box.y + box.height - 1;
          expect(hit).toBe(false);
        }
      }
    }
  });

  it("layout worker replies only with what changed, and its diffs add up to the full layout", () => {
    const snap = createDemoSnapshot();
    const scenarios = snap.scenarios ?? [];
    const handle = createLayoutWorkerSession();
    const overview = { expandedFlowIds: [], expandedDesignStepIds: [] };
    const merged = new Map<string, { x: number; y: number; width: number; height: number }>();
    const apply = (reply: ReturnType<typeof handle>) => {
      for (const rg of reply!.changedRegions) merged.set(rg.scenarioId, rg.bounds);
      return reply!;
    };

    const first = apply(
      handle({
        kind: "init",
        seq: 1,
        base: { scenarios, nodes: snap.nodes, edges: snap.edges, coverageItemCount: 0 },
        delta: overview
      })
    );
    expect(first.changedRegions).toHaveLength(scenarios.length);

    // A hover prefetch hydrates one flow with code: the geometry is unchanged, so nothing is sent.
    const hydrated = {
      ...scenarios[0]!,
      steps: scenarios[0]!.steps.map((st) => ({ ...st, codeSnippet: "return 1;" }))
    };
    const afterHydration = apply(
      handle({ kind: "patch", seq: 2, scenarios: { upserts: [hydrated] }, delta: overview })
    );
    expect(afterHydration.changedRegions).toHaveLength(0);
    expect(afterHydration.edges).toBeUndefined();

    const dived = { expandedFlowIds: [scenarios[0]!.id], expandedDesignStepIds: [] };
    const afterDive = apply(handle({ kind: "patch", seq: 3, delta: dived }));
    expect(afterDive.changedRegions.map((r) => r.scenarioId)).toContain(scenarios[0]!.id);

    const direct = computeWorldMapLayout({
      scenarios: [hydrated, ...scenarios.slice(1)],
      nodes: snap.nodes,
      edges: snap.edges,
      coverageItemCount: 0,
      ...dived
    });
    expect(afterDive.order).toEqual(direct.regions.map((r) => r.scenario.id));
    for (const region of direct.regions) {
      expect(merged.get(region.scenario.id)).toEqual(region.bounds);
    }
  });
});

describe("Chrome safe zones & the Where-you-are outline", () => {
  it("reserves map space only for chrome that is actually showing", () => {
    expect(getChromeSafeInsets(1520, 920)).toEqual({ top: 76, right: 16, bottom: 76, left: 16 });
    // The coach strip pushes the map down; once the outline opens the coach moves into its band.
    expect(getChromeSafeInsets(1520, 920, { coachOpen: true }).top).toBe(152);
    expect(getChromeSafeInsets(700, 900, { coachOpen: true }).top).toBe(200);
    expect(
      getChromeSafeInsets(1520, 920, { coachOpen: true, navigatorExpanded: true })
    ).toEqual({ top: 76, right: 16, bottom: 76, left: 368 });
    expect(getChromeSafeInsets(820, 900, { navigatorExpanded: true }).left).toBe(328);
  });

  it("gives the top bar everything right of the navigator pill, to the bottom bar's margin", () => {
    expect(getChromeBarGeometry(1520)).toEqual({ left: 324, width: 1180 });
    expect(getChromeBarGeometry(820)).toEqual({ left: 284, width: 520 });
  });

  it("reserves the working line's band under the top row, above the coach and the open outline", () => {
    expect(getChromeSafeInsets(1520, 920, { workingLineOpen: true }).top).toBe(128);
    expect(getChromeSafeInsets(1520, 920, { workingLineOpen: true, coachOpen: true }).top).toBe(204);
    expect(getChromeSafeInsets(1520, 920, { workingLineOpen: true, navigatorExpanded: true }).top).toBe(128);
  });

  it("groups top-level flows into entry points and background work", () => {
    const flow = (id: string, triggerKind: FlowScenario["triggerKind"], extra: Partial<FlowScenario> = {}) =>
      ({ id, rank: 1, triggerKind, title: id, calledFrom: [], ...extra }) as unknown as FlowScenario;
    const groups = groupJourneys([
      flow("ui", "ui_action"),
      flow("cli", "cli_command"),
      flow("http-called-by-cli", "http_route", { calledFrom: ["cli"] }),
      flow("worker", "event_consumer"),
      flow("variant", "ui_action", { parentFlowId: "ui" })
    ]);
    expect(groups.map((g) => [g.label, g.flows.map((f) => f.id)])).toEqual([
      ["Entry points", ["ui", "cli"]],
      ["Background", ["http-called-by-cli", "worker"]]
    ]);
  });
});

describe("Single contextual card", () => {
  const insets = { top: 76, right: 16, bottom: 76, left: 16 };
  const viewport = { width: 1520, height: 920 };
  const card = { width: 360, height: 300 };

  it("anchors at the right of the safe zone when the selected item is elsewhere", () => {
    const placed = placeContextCard({
      viewport,
      insets,
      card,
      avoid: { x: 100, y: 200, width: 280, height: 120 }
    });
    expect(placed).toMatchObject({ side: "right", left: 1144, top: 76, maxHeight: 768 });
  });

  it("moves off the selected item: right-bottom first, then the left column", () => {
    const underTopRight = placeContextCard({
      viewport,
      insets,
      card,
      avoid: { x: 1200, y: 120, width: 200, height: 100 }
    });
    expect(underTopRight).toMatchObject({ side: "right", top: 844 - 300 });

    const tallOnRight = placeContextCard({
      viewport,
      insets,
      card,
      avoid: { x: 1200, y: 100, width: 200, height: 700 }
    });
    expect(tallOnRight).toMatchObject({ side: "left", left: 16 });
  });

  it("docks at the left in a right-to-left interface and moves to the right column only when it must", () => {
    const docked = placeContextCard({ viewport, insets, card, preferredSide: "left" });
    expect(docked).toMatchObject({ side: "left", left: 16, top: 76 });

    const tallOnLeft = placeContextCard({
      viewport,
      insets,
      card,
      preferredSide: "left",
      avoid: { x: 100, y: 100, width: 200, height: 700 }
    });
    expect(tallOnLeft).toMatchObject({ side: "right", left: 1144 });
  });

  it("stays above the bottom chrome it is given", () => {
    const placed = placeContextCard({
      viewport,
      insets,
      card: { width: 360, height: 2000 },
      bottomLimit: 700
    });
    expect(placed.maxHeight).toBe(700 - 76);
  });

  it("tells a flow's name, one sentence, what changed and why, and scopes actions to it", () => {
    const snapshot = createDemoSnapshot();
    const flow = (snapshot.scenarios ?? []).find(
      (s) => s.behavioralDiffSummary && s.changeRationale
    ) ?? (snapshot.scenarios ?? [])[0]!;
    const model = resolveContextCard(snapshot, { kind: "scenario", id: flow.id })!;
    expect(model.title.length).toBeGreaterThan(0);
    expect(model.sentence).toMatch(/[.!?]$/);
    expect(model.sentence.split(/[.!?](?:\s|$)/).filter(Boolean)).toHaveLength(1);
    if (flow.behavioralDiffSummary) expect(model.whatChanged).toBe(flow.behavioralDiffSummary);
    if (flow.changeRationale) expect(model.why).toBe(flow.changeRationale);
    expect(model.scope).toMatchObject({ targetType: "stage", targetId: flow.id, label: model.title });
    // On the architecture map a flow opens as code; only the flow map dives into it.
    expect(model.canDive).toBe(false);
    expect(
      resolveContextCard({ ...snapshot, architecture: undefined }, { kind: "scenario", id: flow.id })!
        .canDive
    ).toBe(true);
  });

  it("an open card reserves its width plus a gap as a right inset, and releases it when closed", () => {
    expect(getChromeSafeInsets(1520, 920, { rightPanelWidth: 360 }).right).toBe(16 + 360 + 12);
    expect(getChromeSafeInsets(1520, 920, { rightPanelWidth: 360, navigatorExpanded: true }).right).toBe(388);
    expect(getChromeSafeInsets(1520, 920, { rightPanelWidth: 0 }).right).toBe(16);
  });

  it("reveals a rect with the smallest pan, aligning oversized rects to the start edge", () => {
    const safe = { left: 16, top: 76, right: 1116, bottom: 844 };
    expect(computeRevealDelta({ x: 100, y: 200, width: 300, height: 100 }, safe)).toEqual({ dx: 0, dy: 0 });
    expect(computeRevealDelta({ x: 1000, y: 200, width: 300, height: 100 }, safe)).toEqual({ dx: -184, dy: 0 });
    expect(computeRevealDelta({ x: -50, y: 800, width: 300, height: 100 }, safe)).toEqual({ dx: 66, dy: -56 });
    expect(computeRevealDelta({ x: 400, y: 200, width: 1500, height: 100 }, safe)).toEqual({ dx: -384, dy: 0 });
  });

  it("resolves a rule inside a step to its step's code location", () => {
    const snapshot = createDemoSnapshot();
    const flow = (snapshot.scenarios ?? []).find((s) => s.steps.some((st) => st.decisions.length > 0))!;
    const step = flow.steps.find((st) => st.decisions.length > 0)!;
    const rule = step.decisions[0]!;
    const model = resolveContextCard(snapshot, {
      kind: "rule",
      scenarioId: flow.id,
      stepId: step.id,
      ruleId: rule.id
    })!;
    expect(model.kindLabel).toBe("Rule");
    expect(model.scope).toMatchObject({ filePath: step.filePath, line: rule.line || step.startLine });
  });
});

describe("map context menu placement", () => {
  const viewport = { width: 1520, height: 920 };
  const insets = { top: 76, right: 16, bottom: 76, left: 16 };
  const menu = { width: 248, height: 300 };

  it("opens at the pointer toward the reading direction", () => {
    expect(placeContextMenu({ pointer: { x: 600, y: 300 }, menu, viewport, insets, dir: "ltr" })).toMatchObject({ left: 600, top: 300, side: "end" });
    expect(placeContextMenu({ pointer: { x: 600, y: 300 }, menu, viewport, insets, dir: "rtl" })).toMatchObject({ left: 352, top: 300, side: "end" });
  });

  it("flips sideways and upwards instead of leaving the safe zone", () => {
    const ltr = placeContextMenu({ pointer: { x: 1450, y: 800 }, menu, viewport, insets, dir: "ltr" });
    expect(ltr).toMatchObject({ left: 1450 - 248, top: 500, side: "start" });
    const rtl = placeContextMenu({ pointer: { x: 60, y: 300 }, menu, viewport, insets, dir: "rtl" });
    expect(rtl).toMatchObject({ left: 60, side: "start" });
  });

  it("clamps a menu taller than the safe zone and caps its height", () => {
    const p = placeContextMenu({ pointer: { x: 400, y: 500 }, menu: { width: 248, height: 2000 }, viewport, insets, dir: "ltr" });
    expect(p.top).toBe(insets.top + 4);
    expect(p.maxHeight).toBe(viewport.height - insets.top - insets.bottom - 8);
  });

  it("keeps an open menu in place when it grows, moving up only as far as it must", () => {
    const pointer = { x: 600, y: 700 };
    const current = placeContextMenu({ pointer, menu, viewport, insets, dir: "ltr" });
    expect(current.top).toBe(400);
    const grown = placeContextMenu({ pointer, menu: { width: 248, height: 320 }, viewport, insets, dir: "ltr", current });
    expect(grown).toMatchObject({ left: 600, top: 400, side: "end" });
    const tall = placeContextMenu({ pointer, menu: { width: 248, height: 600 }, viewport, insets, dir: "ltr", current });
    expect(tall.top).toBe(920 - 76 - 4 - 600);
  });
});

describe("links to a place on the map", () => {
  it("round-trips the dive path and the selected layer, and ignores other hashes", () => {
    const hash = formatPlaceHash({ focus: ["layer:core", "layer:core/a b"], select: "layer:x" });
    expect(parsePlaceHash(hash)).toEqual({ focus: ["layer:core", "layer:core/a b"], select: "layer:x" });
    expect(parsePlaceHash("#focus=")).toEqual({ focus: [] });
    expect(parsePlaceHash("#section-2")).toBeNull();
  });
});

describe("level captions", () => {
  it("say inside, back to a layer, or back to the whole system, and nothing for a jump across", async () => {
    const { captionKindOf } = await import("../src/ui/components/LevelCaption");
    expect(captionKindOf([], ["engine"])).toBe("in");
    expect(captionKindOf(["engine"], ["engine", "parsing"])).toBe("in");
    expect(captionKindOf(["engine", "parsing"], ["engine"])).toBe("up");
    expect(captionKindOf(["engine", "parsing"], [])).toBe("top");
    expect(captionKindOf(["engine", "parsing"], ["engine", "layout"])).toBeNull();
    expect(captionKindOf(["engine"], ["ui", "map"])).toBeNull();
  });
});