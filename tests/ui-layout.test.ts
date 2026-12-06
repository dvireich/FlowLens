import { describe, expect, it } from "vitest";
import { normalizeSettings, normalizeSnapshot } from "../src/ui/api";
import { createDemoSnapshot } from "../src/ui/demoData";
import {
  aggregateParallelEdges,
  ARCH_CARD_WIDTH,
  buildArchitectureGraph,
  buildMainFlowGraph,
  computeBlastRadiusNodeIds,
  countLayeredEdgeCrossings,
  estimateArchCardHeight,
  filterArchitectureElements,
  getEdgeVisualPresentation,
  getNodeConnections,
  getNodeVisualMeta,
  getStageVisualMeta,
  minimizeColumnCrossings,
  parseOmniboxPreview,
  selectOptimalHandles,
  selectPreviewMembers,
  STAGE_CARD_WIDTH
} from "../src/ui/layout";
import type { ArchNode, FlowLensSnapshot } from "../src/ui/types";

describe("FlowLens UI Layout, Filtering & Badge Contracts", () => {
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
      parseOmniboxPreview("https://github.com/dvireich/FlowLens/pull/128")
    ).toEqual({
      kind: "github-pr",
      badge: "GitHub PR #128",
      detail: "dvireich/FlowLens on github.com"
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

    expect(parseOmniboxPreview("C:\\Repositories\\FlowLens").kind).toBe(
      "local-path"
    );
    expect(parseOmniboxPreview("feat/new-ui").kind).toBe("branch");
  });

  it("normalizes partial or empty API responses gracefully without throwing", () => {
    const normalized: FlowLensSnapshot = normalizeSnapshot({});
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
});
