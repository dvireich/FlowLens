import { describe, expect, it } from "vitest";
import { workingLineOwner } from "../src/ui/workingLine.js";

describe("The one working line", () => {
  it("speaks for one thing at a time, in order: target, running build, reading, a finished build, the read", () => {
    const cases: Array<[Parameters<typeof workingLineOwner>[0], ReturnType<typeof workingLineOwner>]> = [
      [{ targetLoading: true, run: "running", read: "reading" }, "target"],
      [{ targetLoading: false, run: "running", read: "failed" }, "run"],
      [{ targetLoading: false, run: "succeeded", read: "reading" }, "read"],
      [{ targetLoading: false, run: "failed", read: "reading" }, "read"],
      // A finished build keeps its line until it is closed, over a failed read: it is the only place with its pull request, or Retry.
      [{ targetLoading: false, run: "succeeded", read: "failed" }, "run"],
      [{ targetLoading: false, run: "failed", read: "failed" }, "run"],
      [{ targetLoading: false, run: "succeeded", read: "unavailable" }, "run"],
      [{ targetLoading: false, run: "failed" }, "run"],
      [{ targetLoading: false, read: "failed" }, "read"],
      [{ targetLoading: false, read: "unavailable" }, null],
      [{ targetLoading: false }, null]
    ];
    for (const [state, owner] of cases) expect([state, workingLineOwner(state)]).toEqual([state, owner]);
  });
});
