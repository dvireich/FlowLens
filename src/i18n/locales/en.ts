import { plural } from "../translator";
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

/** English strings: the source catalog every other language is typed against. */
export const en = {
  common: {
    close: "Close",
    cancel: "Cancel",
    save: "Save",
    back: "Back",
    retry: "Retry",
    loading: "Loading…",
    copy: "Copy",
    copied: "Copied",
    open: "Open",
    more: "More",
    less: "Less",
    showMore: "Show more",
    showLess: "Show less",
    dismiss: "Dismiss",
    unknown: "Unknown",
    none: "None",
    files: plural({ one: "{count} file", other: "{count} files" }),
    items: plural({ one: "{count} item", other: "{count} items" })
  },
  language: {
    sectionTitle: "Explanation language",
    sectionHint:
      "The interface and every AI explanation use this language. Code, file paths and identifiers always stay as written.",
    systemDefault: "Match my system",
    systemDefaultHint: "Currently {language}",
    switchedTo: "Language switched to {language}"
  },
  labels: {
    layers: {
      presentation: "Presentation",
      api: "API & Routing",
      application: "Application",
      domain: "Domain",
      infrastructure: "Infrastructure",
      shared: "Shared",
      external: "External I/O"
    },
    diff: {
      added: "Added",
      modified: "Modified",
      removed: "Removed",
      unchanged: "Unchanged"
    },
    improvementCategories: {
      layer_bypass: "Layer Bypass",
      high_coupling: "High Coupling",
      circular_dependency: "Circular Dependency",
      unhandled_external_io: "Unhandled External I/O",
      god_component: "Oversized Component",
      missing_tests: "Missing Test Coverage",
      ai_architecture: "Architecture Opportunity"
    },
    nodeKinds: {
      controller: "Controller",
      service: "Service",
      repository: "Repository",
      interface: "Interface",
      class: "Class",
      record: "Record",
      component: "Component",
      module: "Module",
      external: "External"
    }
  },
  app: app.en,
  settings: settings.en,
  account: account.en,
  omnibar: omnibar.en,
  composer: composer.en,
  contextCard: contextCard.en,
  worldMap: worldMap.en,
  microscope: microscope.en,
  codeSheet: codeSheet.en,
  banners: banners.en,
  concepts: concepts.en,
  architecture: architecture.en,
  navigator: navigator.en,
  api: api.en,
  fallback: fallback.en
};
