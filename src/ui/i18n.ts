import type {
  ArchitectureLayer,
  ArchNodeKind,
  DiffStatus,
  ImprovementCategory,
  UiLanguage
} from "./types";

const HEBREW_CHAR_REGEX = /[\u0590-\u05FF]/;

export function containsHebrew(text?: string | null): boolean {
  if (!text) {
    return false;
  }
  return HEBREW_CHAR_REGEX.test(text);
}

export function resolveTextDir(
  text?: string | null,
  uiLanguage: UiLanguage = "auto"
): "rtl" | "ltr" | "auto" {
  if (text && containsHebrew(text)) {
    return "rtl";
  }
  if (text && text.trim().length > 0) {
    return "ltr";
  }
  return uiLanguage === "he" ? "rtl" : "auto";
}

export const LAYER_LABELS: Record<
  ArchitectureLayer,
  { en: string; he: string; short: string; accent: string }
> = {
  presentation: {
    en: "Presentation",
    he: "תצוגה (UI)",
    short: "UI",
    accent: "#38bdf8"
  },
  api: {
    en: "API & Routing",
    he: "ממשק API",
    short: "API",
    accent: "#60a5fa"
  },
  application: {
    en: "Application",
    he: "שכבת אפליקציה",
    short: "APP",
    accent: "#818cf8"
  },
  domain: {
    en: "Domain",
    he: "ליבת דומיין",
    short: "DOM",
    accent: "#c084fc"
  },
  infrastructure: {
    en: "Infrastructure",
    he: "תשתית ונתונים",
    short: "INFRA",
    accent: "#34d399"
  },
  shared: {
    en: "Shared",
    he: "משותף",
    short: "SHARED",
    accent: "#94a3b8"
  },
  external: {
    en: "External I/O",
    he: "מערכת חיצונית",
    short: "EXT",
    accent: "#fb923c"
  }
};

export const DIFF_BADGES: Record<
  DiffStatus,
  { label: string; symbol: string; he: string }
> = {
  added: { label: "+ ADDED", symbol: "+", he: "נוסף" },
  modified: { label: "~ MODIFIED", symbol: "~", he: "שונה" },
  removed: { label: "- REMOVED", symbol: "−", he: "הוסר" },
  unchanged: { label: "UNCHANGED", symbol: "·", he: "ללא שינוי" }
};

export const CATEGORY_LABELS: Record<
  ImprovementCategory,
  { en: string; he: string }
> = {
  layer_bypass: {
    en: "Layer Bypass",
    he: "דילוג שכבות ארכיטקטוני"
  },
  high_coupling: {
    en: "High Coupling",
    he: "צימודיות גבוהה"
  },
  circular_dependency: {
    en: "Circular Dependency",
    he: "תלות מעגלית"
  },
  unhandled_external_io: {
    en: "Unhandled External I/O",
    he: "קריאת I/O חיצונית ללא הגנה"
  },
  god_component: {
    en: "Oversized Component",
    he: "רכיב עמוס באחריות"
  },
  missing_tests: {
    en: "Missing Test Coverage",
    he: "כיסוי בדיקות חסר בשינוי"
  },
  ai_architecture: {
    en: "Architecture Opportunity",
    he: "הזדמנות לשיפור תכנוני"
  }
};

export const KIND_LABELS: Record<ArchNodeKind, string> = {
  controller: "Controller",
  service: "Service",
  repository: "Repository",
  interface: "Interface",
  class: "Class",
  record: "Record",
  component: "Component",
  module: "Module",
  external: "External"
};

export interface UiCopy {
  mainFlow: string;
  architecture: string;
  diffFocus: string;
  improvements: string;
  changesQueue: string;
  createPr: string;
  settings: string;
  refresh: string;
  live: string;
  inspectStage: string;
  whatToChange: string;
  whyItMatters: string;
  applyImprovementPr: string;
  addToQueue: string;
  askAi: string;
}

export function getUiCopy(lang: UiLanguage): UiCopy {
  if (lang === "he") {
    return {
      mainFlow: "זרימה מרכזית",
      architecture: "גרף ארכיטקטורה",
      diffFocus: "מיקוד שינויים",
      improvements: "שיפורים",
      changesQueue: "תור שינויים",
      createPr: "החל וצור PR",
      settings: "הגדרות",
      refresh: "רענן",
      live: "חי",
      inspectStage: "חקור רכיבים בשלב ←",
      whatToChange: "מה השינוי המוצע",
      whyItMatters: "למה כדאי לעשות אותו",
      applyImprovementPr: "החל שיפור וצור PR",
      addToQueue: "הוסף לתור השינויים",
      askAi: "שאל על הרכיב"
    };
  }
  return {
    mainFlow: "Main Flow",
    architecture: "Architecture",
    diffFocus: "Diff Focus",
    improvements: "Improvements",
    changesQueue: "Queue",
    createPr: "Apply & PR",
    settings: "Settings",
    refresh: "Refresh",
    live: "Live",
    inspectStage: "Inspect stage →",
    whatToChange: "What to Change · מה השינוי המוצע",
    whyItMatters: "Why It Matters · למה כדאי לעשות אותו",
    applyImprovementPr: "Apply Improvement & Create PR",
    addToQueue: "Add to Change Queue",
    askAi: "Ask AI"
  };
}
