import { plural } from "../translator";
import type { en } from "./en";
import * as account from "./staging/account";
import * as api from "./staging/api";
import * as app from "./staging/app";
import * as architecture from "./staging/architecture";
import * as banners from "./staging/banners";
import * as codeSheet from "./staging/codeSheet";
import * as composer from "./staging/composer";
import * as concepts from "./staging/concepts";
import * as contextCard from "./staging/contextCard";
import * as fallback from "./staging/fallback";
import * as microscope from "./staging/microscope";
import * as navigator from "./staging/navigator";
import * as omnibar from "./staging/omnibar";
import * as settings from "./staging/settings";
import * as worldMap from "./staging/worldMap";

/** Hebrew strings. Technical terms engineers say in English stay in English. */
export const he: typeof en = {
  common: {
    close: "סגירה",
    cancel: "ביטול",
    save: "שמירה",
    back: "חזרה",
    retry: "ניסיון חוזר",
    loading: "בטעינה…",
    copy: "העתקה",
    copied: "הועתק",
    open: "פתיחה",
    more: "עוד",
    less: "פחות",
    showMore: "הצגת עוד",
    showLess: "הצגת פחות",
    dismiss: "הסתרה",
    unknown: "לא ידוע",
    none: "אין",
    files: plural({ one: "קובץ אחד", two: "שני קבצים", other: "{count} קבצים" }),
    items: plural({ one: "פריט אחד", two: "שני פריטים", other: "{count} פריטים" })
  },
  language: {
    sectionTitle: "שפת ההסברים",
    sectionHint:
      "הממשק וכל ההסברים של ה-AI יוצגו בשפה הזו. קוד, נתיבי קבצים ומזהים נשארים תמיד כמו שהם.",
    systemDefault: "לפי הגדרות המערכת",
    systemDefaultHint: "כרגע: {language}",
    switchedTo: "שפת הממשק: {language}"
  },
  labels: {
    layers: {
      presentation: "תצוגה",
      api: "API וניתוב",
      application: "אפליקציה",
      domain: "דומיין",
      infrastructure: "תשתית",
      shared: "משותף",
      external: "מערכות חיצוניות"
    },
    diff: {
      added: "נוסף",
      modified: "שונה",
      removed: "הוסר",
      unchanged: "ללא שינוי"
    },
    improvementCategories: {
      layer_bypass: "עקיפת שכבה",
      high_coupling: "צימוד גבוה",
      circular_dependency: "תלות מעגלית",
      unhandled_external_io: "קריאה חיצונית ללא הגנה",
      god_component: "רכיב עמוס מדי",
      missing_tests: "חסרות בדיקות",
      ai_architecture: "הזדמנות לשיפור הארכיטקטורה"
    },
    nodeKinds: {
      controller: "Controller",
      service: "Service",
      repository: "Repository",
      interface: "ממשק",
      class: "מחלקה",
      record: "Record",
      component: "רכיב",
      module: "מודול",
      external: "חיצוני"
    }
  },
  app: app.he,
  settings: settings.he,
  account: account.he,
  omnibar: omnibar.he,
  composer: composer.he,
  contextCard: contextCard.he,
  worldMap: worldMap.he,
  microscope: microscope.he,
  codeSheet: codeSheet.he,
  banners: banners.he,
  concepts: concepts.he,
  architecture: architecture.he,
  navigator: navigator.he,
  api: api.he,
  fallback: fallback.he
};
