import { describe, expect, it } from "vitest";
import { askDeepQuestion } from "../src/ui/api.js";
import { indexAnswerLinks } from "../src/ui/answerLinks.js";
import { parseAnswerMarkdown, parseInline } from "../src/ui/answerMarkdown.js";
import type { MoleCodeSnapshot } from "../src/ui/types.js";

describe("An answer's markdown", () => {
  it("reads paragraphs, lists, quotes, headings and code into blocks", () => {
    const blocks = parseAnswerMarkdown(
      [
        "### Orders",
        "It saves the order",
        "and then charges the card.",
        "",
        "- first **Orders** checks it",
        "  and keeps going",
        "- then `placeOrder` saves it",
        "",
        "3. three",
        "4. four",
        "",
        "> **Question:** where?",
        "",
        "```ts",
        "export const a = 1;",
        "```"
      ].join("\n")
    );
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "list", "list", "quote", "code"]);
    expect(blocks[1]).toEqual({ kind: "paragraph", inline: [{ kind: "text", text: "It saves the order and then charges the card." }] });
    const bullets = blocks[2] as Extract<(typeof blocks)[number], { kind: "list" }>;
    expect(bullets.ordered).toBe(false);
    expect(bullets.items[0]).toEqual([
      { kind: "text", text: "first " },
      { kind: "strong", children: [{ kind: "text", text: "Orders" }] },
      { kind: "text", text: " checks it and keeps going" }
    ]);
    expect(bullets.items[1]![1]).toEqual({ kind: "code", text: "placeOrder" });
    expect(blocks[3]).toMatchObject({ kind: "list", ordered: true, start: 3 });
    expect(blocks[5]).toEqual({ kind: "code", language: "ts", text: "export const a = 1;" });
  });

  it("never makes HTML: tags stay words, links keep only their text, snake_case stays whole", () => {
    expect(parseInline('<img src=x onerror="alert(1)"> and <b>bold</b>')).toEqual([
      { kind: "text", text: '<img src=x onerror="alert(1)"> and <b>bold</b>' }
    ]);
    expect(parseInline("see [the docs](javascript:alert(1)) now")).toEqual([{ kind: "text", text: "see the docs now" }]);
    expect(parseInline("calls save_order_now and _stays_")).toEqual([
      { kind: "text", text: "calls save_order_now and " },
      { kind: "em", children: [{ kind: "text", text: "stays" }] }
    ]);
  });

  it("keeps a heading's own #, a backtick inside a longer code span, and emphasis around code", () => {
    expect(parseAnswerMarkdown("### C#\n## Title ##")).toEqual([
      { kind: "heading", inline: [{ kind: "text", text: "C#" }] },
      { kind: "heading", inline: [{ kind: "text", text: "Title" }] }
    ]);
    expect(parseInline("`` a`b ``!")).toEqual([{ kind: "code", text: "a`b" }, { kind: "text", text: "!" }]);
    expect(parseInline("**a `b**` c**")).toEqual([
      { kind: "strong", children: [{ kind: "text", text: "a " }, { kind: "code", text: "b**" }, { kind: "text", text: " c" }] }
    ]);
    expect(parseInline("**a `` b**c `` d**")).toEqual([
      { kind: "strong", children: [{ kind: "text", text: "a " }, { kind: "code", text: "b**c" }, { kind: "text", text: " d" }] }
    ]);
    expect(parseInline("*a **b** c*")).toEqual([
      { kind: "em", children: [{ kind: "text", text: "a " }, { kind: "strong", children: [{ kind: "text", text: "b" }] }, { kind: "text", text: " c" }] }
    ]);
  });

  it("reads private-use characters in an answer as nothing, never as code it set aside", () => {
    expect(parseInline("a \uE0007\uE001 b `c`")).toEqual([{ kind: "text", text: "a 7 b " }, { kind: "code", text: "c" }]);
  });

  it("reads a long answer full of unclosed markers at once, not in time that grows with its square", () => {
    const started = performance.now();
    for (const marker of ["__a ", "**a ", "*a ", "`a "]) parseAnswerMarkdown(marker.repeat(6000));
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("Names in an answer that are on the map", () => {
  const layer = (id: string, name: string, children: unknown[] = []) => ({ id, name, children });
  const snapshot = {
    nodes: [
      { id: "n-orders", name: "placeOrder", displayName: "Place an order", filePath: "src/domain/orders.ts", startLine: 1, endLine: 10, methods: [] },
      {
        id: "n-refund",
        name: "refundOrder",
        displayName: "Refund an order",
        filePath: "src/domain/orders.ts",
        startLine: 11,
        endLine: 40,
        methods: [{ id: "m-refund", name: "refund", startLine: 12, endLine: 20 }]
      },
      { id: "n-a", name: "Shared", filePath: "src/a/shared.ts" },
      { id: "n-b", name: "Shared", filePath: "src/b/shared.ts" }
    ],
    architecture: { layers: [layer("l-orders", "Orders", [layer("l-pricing", "Pricing")]), layer("l-data", "Data")] }
  } as unknown as MoleCodeSnapshot;
  const linkFor = indexAnswerLinks(snapshot);

  it("links layers by name and modules by code name, path (with lines) or file name", () => {
    expect(linkFor("Orders", "bold")).toEqual({ kind: "layer", id: "l-orders", label: "Orders" });
    expect(linkFor("pricing", "bold")).toEqual({ kind: "layer", id: "l-pricing", label: "Pricing" });
    expect(linkFor("placeOrder", "code")).toEqual({ kind: "node", id: "n-orders", label: "Place an order" });
    // A cited line opens the part and method it is in, shown by the map's name for that part.
    expect(linkFor("src/domain/orders.ts:12-40", "code")).toEqual({
      kind: "node",
      id: "n-refund",
      label: "Refund an order",
      line: 12,
      methodId: "m-refund"
    });
    expect(linkFor("orders.ts", "code")?.id).toBe("n-orders");
    // A line no part of the file holds opens nothing rather than the wrong code.
    expect(linkFor("src/domain/orders.ts:400", "code")).toBeUndefined();
  });

  it("links nothing for a name two different things share, or a word that isn't on the map", () => {
    expect(linkFor("Shared", "code")).toBeUndefined();
    expect(linkFor("shared.ts", "code")).toBeUndefined();
    expect(linkFor("Billing", "bold")).toBeUndefined();
  });

  it("never takes a bold name for code or a code name for a layer", () => {
    expect(linkFor("placeOrder", "bold")).toBeUndefined();
    expect(linkFor("Orders", "code")).toBeUndefined();
  });
});

describe("A question asked from a map", () => {
  it("names the map that asked, not the one put on screen since, and drops an answer about another reading", async () => {
    const urls: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response('{"type":"stage","stage":"map"}\n{"type":"answer","answer":"ok","provider":"copilot","referencedFiles":[]}\n', {
        status: 200,
        headers: { "X-MoleCode-Analysis": "reading-2" }
      });
    }) as typeof fetch;
    const req = { question: "Where is the order saved?", elementType: "stage" as const, elementId: "system" };
    try {
      await expect(askDeepQuestion(req, { from: { snapshotId: "map-1", analysis: "reading-1" } })).rejects.toMatchObject({
        kind: "moved"
      });
      expect(urls[0]).toBe("/api/ask?snapshot=map-1");
      await expect(askDeepQuestion(req, { from: { snapshotId: "map-2", analysis: "reading-2" } })).resolves.toMatchObject({
        answer: "ok"
      });
      // The map was read again (same target) while the answer was written: it is no longer about it.
      await expect(
        askDeepQuestion(req, { from: { snapshotId: "map-2", analysis: "reading-2", shownAnalysis: () => "reading-3" } })
      ).rejects.toMatchObject({ kind: "moved" });
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});