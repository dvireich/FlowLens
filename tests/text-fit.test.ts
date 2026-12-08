import { describe, expect, it } from "vitest";
import { fitLabel, fitSentences } from "../src/core/text-fit.js";

describe("Fitting model-written text into its limits", () => {
  it("shortens an over-long English name at a whole word and drops a dangling joining word", () => {
    expect(fitLabel("Factory agent publication and distribution", { min: 2, max: 40 })).toBe("Factory agent publication");
  });

  it("shortens an over-long Hebrew name at a whole word, never inside one", () => {
    const name = "פרסום סוכני המפעל והפצתם לכל הסביבות של הלקוחות";
    const fitted = fitLabel(name, { min: 2, max: 40 })!;
    expect(fitted.length).toBeLessThanOrEqual(40);
    expect(name.startsWith(fitted)).toBe(true);
    expect(name.split(" ")).toEqual(expect.arrayContaining(fitted.split(" ")));
  });

  it("gives up rather than keep a stump when the only cut would lose most of the name", () => {
    expect(fitLabel("Authentication-and-authorization-for-every-factory-host", { min: 2, max: 40 })).toBeNull();
  });

  it("keeps whole sentences of a purpose that runs past the limit", () => {
    const purpose = `Saves and loads orders. ${"It also keeps a long history of every change ".repeat(6)}.`;
    expect(fitSentences(purpose, 10, 240)).toBe("Saves and loads orders.");
  });
});
