import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { detectSystemLanguage, resolvePreferredLanguage } from "../src/core/language";
import {
  createTranslator,
  detectLanguage,
  LANGUAGE_CODES,
  LANGUAGES,
  matchLanguage,
  stripBidiIsolates
} from "../src/i18n";
import { isPluralForms, type CatalogTree } from "../src/i18n/translator";
import { AGENT_RUN_FAILURES, normalizeAgentRun } from "../src/ui/api";
import { getChromeSafeInsets, getInsetsWithoutPanel } from "../src/ui/chromeSafeZone";
import { I18nProvider, Trans, useT } from "../src/ui/i18n";

function leafPaths(tree: CatalogTree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" || isPluralForms(value)
      ? [`${prefix}${key}`]
      : leafPaths(value, `${prefix}${key}.`)
  );
}

describe("language registry", () => {
  it("maps locale tags, legacy codes and unsupported locales", () => {
    expect(matchLanguage("he-IL")).toBe("he");
    expect(matchLanguage("iw_IL.UTF-8")).toBe("he");
    expect(matchLanguage("en-GB")).toBe("en");
    expect(matchLanguage("fr-FR")).toBeUndefined();
    expect(detectLanguage(["fr-FR", "he"])).toBe("he");
    expect(detectLanguage(["fr-FR"])).toBe("en");
  });

  it("follows the system locale for 'auto' and honours an explicit choice", () => {
    const hebrewSystem = { LANG: "he_IL.UTF-8" } as NodeJS.ProcessEnv;
    expect(detectSystemLanguage(hebrewSystem)).toBe("he");
    expect(resolvePreferredLanguage("auto", hebrewSystem)).toBe("he");
    expect(resolvePreferredLanguage("en", hebrewSystem)).toBe("en");
    expect(detectSystemLanguage({ LANG: "C.UTF-8", LC_ALL: "he_IL" } as NodeJS.ProcessEnv)).toBe("he");
  });

  it("gives every language a full, non-empty catalog with the same keys as English", () => {
    const englishKeys = leafPaths(LANGUAGES.en.catalog).sort();
    for (const code of LANGUAGE_CODES) {
      const t = createTranslator(code);
      expect(leafPaths(LANGUAGES[code].catalog).sort(), code).toEqual(englishKeys);
      for (const key of englishKeys) {
        expect(t.template(key as never, 3).trim().length, `${code} ${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("says every reason a build can stop in plain words, and the client keeps each one", () => {
    // The banner looks the sentence up by the reason's name, so a missing one would only show at run time.
    const englishKeys = new Set(leafPaths(LANGUAGES.en.catalog));
    for (const failure of AGENT_RUN_FAILURES) {
      expect(englishKeys.has(`banners.agentRun.failures.${failure}`), failure).toBe(true);
      expect(normalizeAgentRun({ status: "failed", failure })?.failure).toBe(failure);
    }
  });
});

describe("translator", () => {
  it("chooses Hebrew plural forms, including the dual", () => {
    const t = createTranslator("he");
    expect(t("common.files", { count: 1 })).toBe("קובץ אחד");
    expect(t("common.files", { count: 2 })).toBe("שני קבצים");
    expect(t("common.files", { count: 7 })).toBe("7 קבצים");
    expect(createTranslator("en")("common.files", { count: 1 })).toBe("1 file");
  });

  it("isolates interpolated values in right-to-left languages only", () => {
    const he = createTranslator("he")("architecture.diveInto", { name: "OrderService" });
    expect(he).toBe("צלילה אל \u2068OrderService\u2069");
    expect(stripBidiIsolates(he)).toBe("צלילה אל OrderService");
    expect(createTranslator("en")("architecture.diveInto", { name: "OrderService" })).toBe(
      "Dive into OrderService"
    );
  });

  it("isolates each English run of Hebrew prose, keeping prefix letters and parentheses outside", () => {
    const t = createTranslator("he");
    expect(t("fallback.architecture.integrationsNameWithKinds", { kinds: "MCP, CLI, HTTP" })).toBe(
      "אינטגרציות (\u2068MCP, CLI, HTTP\u2069)"
    );
    // A Hebrew value is not isolated as a whole; only its English runs are.
    const audiences = t.formatList(["סוכני AI ב-MCP", "הטרמינל"]);
    expect(t("fallback.architecture.integrations", { repo: "MoleCode", audiences })).toBe(
      "מאפשרת לעבוד עם \u2068MoleCode\u2069 דרך סוכני \u2068AI\u2069 ב-\u2068MCP\u2069 והטרמינל."
    );
    // A prefix takes a hyphen only before another script.
    expect(t("mapLayers.architecture.moduleChanged", { name: "engine.ts" })).toBe("שינוי ב-\u2068engine.ts\u2069");
    expect(t("mapLayers.architecture.moduleChanged", { name: "מנוע" })).toBe("שינוי במנוע");
  });
});

describe("React localization", () => {
  function Probe() {
    const t = useT();
    return createElement(
      "p",
      { dir: t.dir },
      createElement(Trans, {
        k: "navigator.coach.step1",
        values: { lead: createElement("strong", null, t("navigator.coach.step1Lead")) }
      })
    );
  }

  it("renders translated text in the provider's language with isolated rich values", () => {
    const he = renderToStaticMarkup(
      createElement(I18nProvider, { initialLanguage: "he", children: createElement(Probe) })
    );
    expect(he).toContain('dir="rtl"');
    expect(he).toContain("<bdi><strong>כל כרטיס הוא שכבה אחת</strong></bdi>");

    const en = renderToStaticMarkup(
      createElement(I18nProvider, { initialLanguage: "en", children: createElement(Probe) })
    );
    expect(en).toContain('dir="ltr"');
    expect(en).toContain("Each card is one layer");
  });
});

describe("mirrored chrome safe zone", () => {
  it("moves the navigator band and the docked card band to the opposite sides in RTL", () => {
    const state = { navigatorExpanded: true, rightPanelWidth: 360 };
    const ltr = getChromeSafeInsets(1520, 920, state);
    const rtl = getChromeSafeInsets(1520, 920, { ...state, dir: "rtl" });
    expect(rtl.left).toBe(ltr.right);
    expect(rtl.right).toBe(ltr.left);
    expect(getInsetsWithoutPanel(rtl, 372, "rtl").left).toBe(ltr.right - 372);
    expect(getInsetsWithoutPanel(ltr, 372, "ltr").right).toBe(ltr.right - 372);
  });
});
