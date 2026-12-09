import { describe, expect, it } from "vitest";
import { fitLabel, fitSentences, readableId, tidyLabel } from "../src/core/text-fit.js";

describe("Fitting model-written text into its limits", () => {
  it("tidies a label's whitespace, quotes and trailing punctuation without touching its words", () => {
    expect(tidyLabel('  "Order   storage."  ')).toBe("Order storage");
    expect(tidyLabel("Users'")).toBe("Users'");
    expect(tidyLabel("שלב א'")).toBe("שלב א'");
  });

  it("spells a kebab-case id out in words", () => {
    expect(readableId("order-refund-notification")).toBe("Order refund notification");
  });

  it("ignores direction marks copied from right-to-left text", () => {
    expect(tidyLabel("\u200F\"אחסון הזמנות\"\u200F")).toBe("אחסון הזמנות");
    expect(fitSentences(`שומר הזמנות.\u200F ${"וגם שומר את כל ההיסטוריה של כל שינוי ".repeat(8)}.`, 5, 240)).toBe("שומר הזמנות.");
  });

  it("shortens an over-long name to its head before a separator, or to the part up to its closing bracket", () => {
    expect(fitLabel("Orders & billing — placing orders, charging customers and sending invoices", { min: 2, max: 40 })).toBe(
      "Orders & billing"
    );
    expect(fitLabel("Integrations (CLI, HTTP) that run terminal commands and serve web requests", { min: 2, max: 40 })).toBe(
      "Integrations (CLI, HTTP)"
    );
  });

  it("leaves an over-long name with no separator to the model rather than dropping words, in Hebrew too", () => {
    expect(fitLabel("Order refund notification and settlement batches", { min: 2, max: 40 })).toBeNull();
    expect(fitLabel("שליחת התראות על החזרי הזמנות ותיאום ההתחשבנות מול כל הספקים", { min: 2, max: 40 })).toBeNull();
  });

  it("keeps whole sentences of a purpose that runs past the limit", () => {
    const purpose = `Saves and loads orders. ${"It also keeps a long history of every change ".repeat(6)}.`;
    expect(fitSentences(purpose, 10, 240)).toBe("Saves and loads orders.");
  });

  it("never cuts a sentence at a comma, where the rest may be the condition that matters", () => {
    const purpose = `Releases the funds to the seller, but only after ${"the buyer confirms delivery and the dispute window closes ".repeat(5)}.`;
    expect(fitSentences(purpose, 10, 240)).toBeNull();
  });

  it("does not take an abbreviation for the end of a sentence", () => {
    const purpose = `Handles orders from the storefront e.g. carts and refunds ${"and sends them on to the warehouse ".repeat(8)}.`;
    expect(fitSentences(purpose, 10, 240)).toBeNull();
    const initials = `Routes orders to the U.S. Postal Service after ${"the buyer pays and the warehouse packs them ".repeat(6)}.`;
    expect(fitSentences(initials, 10, 240)).toBeNull();
  });
});
