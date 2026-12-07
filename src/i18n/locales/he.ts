import { plural } from "../translator";
import type { en } from "./en";
import * as fallback from "./staging/fallback";

/**
 * Hebrew strings, written as an Israeli engineer would write them: gender-neutral, with the
 * technical terms engineers say in English left in English.
 */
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
  app: {
    loading: {
      title: "מכינים את מפת המערכת והשכבות",
      detail: "מנתחים סמלים, שרשראות קריאה ואת היקף ההשפעה של ה-diff…"
    },
    unreachable: {
      title: "אין חיבור לשרת של MoleCode",
      serverDown: "אין גישה לשרת המקומי של MoleCode ({endpoint}).",
      startServer: "יש להפעיל את השרת של MoleCode ולנסות שוב.",
      retryConnection: "לנסות להתחבר שוב",
      exploreDemo: "לעיין בהדגמה אינטראקטיבית"
    },
    errors: {
      switchTarget: "החלפת היעד נכשלה.",
      refresh: "רענון תמונת המצב נכשל.",
      pinChange: "הוספת השינוי לתוכנית נכשלה.",
      agentRun: "הרצת הסוכן נכשלה.",
      connectAccount: "חיבור החשבון נכשל.",
      signOut: "ההתנתקות נכשלה.",
      mergePullRequest: "ה-merge של ה-pull request נכשל."
    },
    agentRun: {
      preparingPr: "מכינים branch ב-worktree ומפעילים את סוכן הקוד…",
      applyingLocal: "מחילים את השינויים המבוקשים על הקוד המקומי…"
    },
    codeSheet: {
      backToFlow: "חזרה לזרימה",
      backToMap: "חזרה למפה"
    },
    conceptQuestion: "איך הפרויקט הזה משתמש ב-{term} ({fullName})?"
  },
  settings: {
    dialogLabel: "הגדרות MoleCode",
    title: "הגדרות",
    subtitle: "מנוע AI, חשבונות Git, תוספים לעורך והעדפות סביבת העבודה",
    verifyConnections: "בדיקת חיבורים",
    closeSettings: "סגירת ההגדרות",
    nav: {
      label: "קטגוריות הגדרות",
      ai: "מנוע AI",
      forges: "Git ו-Pull Requests",
      integrations: "תוספים לעורך ו-MCP",
      preferences: "מראה"
    },
    ai: {
      activeRuntime: "מנוע ה-AI הפעיל",
      verify: "בדיקה",
      chooseProvider: "בחירת ספק AI",
      hideKeys: "הסתרת מפתחות",
      revealKeys: "הצגת מפתחות",
      status: {
        verified: "אומת",
        verifiedWithLatency: "אומת · {latency}ms",
        unreachable: "לא זמין",
        needsSetup: "דורש הגדרה",
        ready: "מוכן",
        staticMode: "מצב סטטי"
      },
      reasons: {
        ready: "זוהה חיבור פעיל ל-AI, מוכן להסברי זרימות, לשאלות ותשובות ול-PR אוטומטיים.",
        staticMode:
          "ניתוח הקוד והזרימות עובד מיד גם בלי AI. לשאלות ותשובות ול-PR אוטומטיים אפשר לחבר ספק AI כאן למטה."
      },
      recommended: "מומלץ",
      readiness: {
        ready: "מוכן",
        auto: "אוטומטי",
        detected: "זוהה",
        cli: "CLI",
        keySet: "מפתח הוגדר",
        apiKey: "מפתח API",
        local: "מקומי",
        configured: "מוגדר",
        template: "תבנית"
      },
      providers: {
        auto: {
          title: "אוטומטי (בלי הגדרות)",
          subtitle: "משתמש בסוכן הקוד או במפתח ה-API הראשון שמחובר במחשב"
        },
        copilot: {
          title: "GitHub Copilot",
          subtitle: "שילוב מובנה עם Copilot CLI ועם סביבת העבודה"
        },
        claude: {
          title: "Claude Code",
          subtitle: "סוכן Claude Code CLI מקומי של Anthropic"
        },
        codex: {
          title: "OpenAI Codex",
          subtitle: "Codex CLI ({command}) ב-worktree מבודד"
        },
        geminiCli: {
          title: "Gemini CLI",
          subtitle: "סוכן Gemini CLI של Google, במצב headless"
        },
        cursor: {
          title: "Cursor Agent",
          subtitle: "ה-agent CLI של Cursor ({command})"
        },
        openai: {
          title: "OpenAI / תואם",
          subtitle: "GPT-4.1, o3, Azure OpenAI או כל chat endpoint תואם v1"
        },
        anthropic: {
          title: "Anthropic API",
          subtitle: "חיבור ישיר ל-Claude Sonnet / Opus עם מפתח API"
        },
        gemini: {
          title: "Google Gemini",
          subtitle: "חיבור ישיר ל-Gemini Pro / Flash עם מפתח API"
        },
        ollama: {
          title: "Ollama (מקומי)",
          subtitle: "מודלים מקומיים, אופליין לגמרי, על localhost:11434"
        },
        custom: {
          title: "סוכן CLI מותאם",
          subtitle: "כל פקודת shell או סוכן פנימי של הארגון"
        },
        aider: {
          title: "Aider",
          subtitle: "Aider ב-worktree, לשינויים בלבד"
        }
      },
      drawers: {
        openai: "OpenAI / endpoint תואם",
        anthropic: "Anthropic Claude API",
        gemini: "Google Gemini API",
        ollama: "Ollama מקומי",
        custom: "פקודת CLI לסוכן מותאם"
      },
      fields: {
        apiKey: "מפתח API",
        model: "מודל",
        baseUrl: "כתובת בסיס",
        geminiApiKey: "מפתח API של Gemini",
        localModel: "מודל מקומי",
        commandTemplate: "תבנית לפקודת shell (תומכת ב-{prompt} או ב-{promptFile})"
      },
      separateAgent: {
        label: "סוכן נפרד לעריכות קוד ב-Pull Requests",
        description:
          "שינויי קוד ב-worktree עוברים לסוכן קוד ייעודי (למשל Codex, Cursor או Aider), והשאלות נשארות במודל הראשי."
      },
      testAgent: "בדיקת הסוכן"
    },
    forges: {
      test: "בדיקה",
      configure: "הגדרה",
      tokenOptional: "Personal Access Token (אופציונלי)",
      status: {
        connected: "מחובר",
        needsSignIn: "נדרשת התחברות",
        notSignedIn: "לא מחובר",
        notConfigured: "לא מוגדר",
        optional: "אופציונלי"
      },
      github: {
        connectedReason: "מחובר ל-{host}: אפשר לבדוק, ליצור ולמזג PR.",
        missingReason:
          "אפשר להתחבר דרך GitHub CLI עם הפקודה {command}, או להוסיף Personal Access Token.",
        hostLabel: "שרת GitHub / Enterprise",
        tokenPlaceholder: "ghp_... או github_pat_..."
      },
      azdo: {
        connectedReason: "מחובר ל-Azure DevOps לצפייה ב-pull requests ולהשוואת branches.",
        missingReason: "נדרש רק לעבודה עם repos ב-dev.azure.com או ב-visualstudio.com.",
        orgUrlLabel: "כתובת ארגון ברירת מחדל",
        patPlaceholder: "PAT של Azure DevOps"
      },
      workflow: {
        heading: "ברירות מחדל ל-Pull Requests",
        draftLabel: "פתיחת PR של הסוכן כטיוטה",
        draftDescription:
          "PR חדשים נפתחים במצב Draft, כך שאפשר לעבור על ה-diff הוויזואלי לפני שמסמנים אותם כ-Ready.",
        azdoMcpLabel: "הפעלת גשר MCP ל-Azure DevOps",
        azdoMcpDescription:
          "מאפשר ל-MCP hosts מקומיים לקרוא שרשורי דיון ו-metadata של pull requests ב-Azure DevOps.",
        branchPrefix: "תחילית ל-branches שנוצרים"
      }
    },
    integrations: {
      changeFailed: "לא ניתן לשנות את האינטגרציה.",
      registeredInAll: "MoleCode נרשם ב-{names}.",
      registeredInSomeThenFailed: "MoleCode נרשם ב-{names}. {error}",
      bannerTitle: "MoleCode בתוך כלי הקוד",
      bannerSummary: plural({
        one: "במחשב נמצאו {detected} מתוך כלי אחד, ו-MoleCode מותקן ב-{installed}. אחרי התקנה יש להפעיל את הכלי מחדש כדי שיטען את MoleCode.",
        other:
          "במחשב נמצאו {detected} מתוך {count} כלים, ו-MoleCode מותקן ב-{installed} מהם. אחרי התקנה יש להפעיל את הכלי מחדש כדי שיטען את MoleCode."
      }),
      installAllDetected: "התקנה בכל הכלים שזוהו",
      toolsLabel: "כלי קוד",
      update: "עדכון",
      install: "התקנה",
      remove: "הסרה",
      copyJson: "העתקת JSON",
      status: {
        installed: "מותקן",
        detected: "זוהה",
        notFound: "לא נמצא"
      },
      tools: {
        copilot: "ה-Canvas של MoleCode בחלונית הצד, וגם כלי {tools}.",
        claudeCode: "שרת MCP ל-Claude Code CLI.",
        codex: "שרת MCP ל-Codex: ה-CLI, התוסף ל-IDE והאפליקציה.",
        cursor: "שרת MCP לסוכן של Cursor ול-CLI שלו.",
        windsurf: "שרת MCP לסוכן Cascade של Windsurf.",
        vscode: "שרת MCP למצב agent ב-VS Code.",
        gemini: "שרת MCP ל-Gemini CLI של Google.",
        claudeDesktop: "שרת MCP לאפליקציית Claude לדסקטופ."
      },
      mcp: {
        heading: "כל MCP host אחר",
        hint: "אפשר להוסיף את השרת הזה להגדרות ה-MCP של ה-host כדי לתת לו את הכלים של MoleCode."
      }
    },
    preferences: {
      themeTitle: "ערכת נושא",
      themes: {
        dark: {
          title: "Obsidian כהה",
          subtitle: "אפור-כחלחל עמוק בניגודיות גבוהה"
        },
        light: {
          title: "Alabaster בהיר",
          subtitle: "בהיר ונקי, כמו נייר באור יום"
        },
        system: {
          title: "לפי המארח / המערכת",
          subtitle: "מסונכרן עם ערכת הנושא של Copilot"
        }
      },
      watcher: {
        label: "מעקב חי אחר שינויים בקבצים",
        description: "הזרימות מתרעננות אוטומטית דרך SSE ברגע שקבצים משתנים בדיסק."
      }
    },
    footer: {
      saved: "השינויים נשמרו",
      saveChanges: "שמירת שינויים"
    },
    externalService: {
      dependencyTitle: "תלות חיצונית: {service}",
      labels: {
        aiProvider: "סביבת AI",
        filesystem: "אחסון בדיסק"
      }
    }
  },
  account: {
    authSource: {
      ghCli: "GitHub CLI",
      gitCredential: "פרטי התחברות של Git",
      token: "token אישי",
      env: "משתני סביבה",
      azCli: "Azure CLI",
      signedOut: "מנותק",
      notConnected: "לא מחובר"
    },
    connectedUser: "משתמש מחובר",
    authenticatedAccount: "חשבון מחובר",
    signedOut: "מנותק",
    notSignedIn: "לא מחובר",
    openProfile: "פתיחת הפרופיל",
    disconnectedHint: {
      github: "אפשר להתחבר כדי לטעון PR פרטיים מ-GitHub ולמזג ישירות.",
      azdo: "אפשר להתחבר כדי לצפות ב-PR וב-branches של Azure DevOps."
    },
    signOut: "התנתקות",
    signIn: "התחברות",
    signInTitle: "זיהוי חשבון שכבר מחובר ב-CLI או ב-Git Credential Manager",
    token: "Token",
    tokenTitle: "התחברות עם Personal Access Token",
    tokenPlaceholder: {
      github: "הדבקת token של GitHub (ghp_... או github_pat_...)",
      azdo: "הדבקת PAT של Azure DevOps…"
    },
    githubHostPlaceholder: "github.com (שרת GHE, אופציונלי)",
    connect: "חיבור",
    menuLabel: "תפריט חשבון והתחברות",
    signedInAs: "מחובר כ-{name} (לחיצה לניהול)",
    accountFallback: "חשבון",
    signInPrompt: "התחברות ל-GitHub או ל-Azure DevOps",
    connected: "מחובר",
    signInShort: "התחברות ל-GitHub / ADO",
    connectPrompt: "חיבור חשבון ל-PR פרטיים",
    summary: "{provider} · {identity}",
    summaryWithMore: plural({
      one: "{provider} ועוד חשבון · {identity}",
      two: "{provider} ועוד שניים · {identity}",
      other: "{provider} ועוד {count} · {identity}"
    }),
    popoverTitle: "חשבונות מחוברים",
    closeMenu: "סגירת תפריט החשבונות"
  },
  omnibar: {
    search: {
      placeholderLong: "חיפוש זרימות, קבצים או מושגים…",
      placeholderMedium: "חיפוש זרימות וקבצים…",
      placeholderShort: "חיפוש…",
      ariaLabel: "חיפוש במפה",
      clear: "ניקוי החיפוש"
    },
    hitKind: {
      flow: "זרימה",
      step: "שלב"
    },
    target: {
      chipTitle: "{target} — מעבר ל-repo, ל-branch או ל-pull request אחר",
      switching: "מחליפים…",
      popoverLabel: "החלפת repo, branch או PR",
      inputPlaceholder: "הדבקת URL של PR מ-GitHub/ADO, branch או base...head",
      load: "טעינה",
      previewHint: "{badge}: {detail}"
    },
    sync: {
      liveTitle: "סנכרון חי פעיל — לחיצה מרעננת את תמונת המצב",
      refresh: "רענון תמונת המצב"
    },
    settings: {
      title: "הגדרות וספקי AI",
      ariaLabel: "פתיחת ההגדרות"
    },
    pr: {
      open: "פתיחת ה-PR",
      merge: "מיזוג ה-PR",
      mergeMethods: {
        squash: "Squash",
        merge: "Merge",
        rebase: "Rebase"
      },
      confirmMerge: "אישור ה-merge",
      merging: "מבצעים merge…"
    },
    tabs: {
      prs: "PR-ים ({count})",
      branches: "branch-ים ({count})",
      working: "מקומי"
    },
    prList: {
      empty: "אין PR-ים פתוחים — אפשר להדביק למעלה URL של כל PR."
    },
    branches: {
      comparingAgainst: "השוואה מול {base}",
      clearBase: "ניקוי ה-base",
      compareAgainst: "השוואה מול {base}…",
      filterPlaceholder: "סינון branch-ים…",
      empty: "אין branch-ים תואמים.",
      head: "head"
    }
  },
  composer: {
    placeholders: {
      ask: {
        long: "אפשר לשאול איך זרימה עובדת, מה השתנה או איפה יושב כלל…",
        medium: "אפשר לשאול איך זרימה עובדת או מה השתנה…",
        short: "שאלה על כל זרימה…",
        minimal: "שאלה…"
      },
      build: {
        long: "תיאור של פיצ׳ר או שינוי ארכיטקטוני שסוכן ה-AI יבנה…",
        medium: "תיאור של פיצ׳ר או שינוי לבנייה…",
        short: "תיאור השינוי…",
        minimal: "תיאור…"
      },
      scopedAsk: {
        long: "אפשר לשאול כל דבר על זה — איך זה עובד, מה יישבר אם ישתנה…",
        medium: "אפשר לשאול כל דבר על זה…",
        short: "שאלה על זה…",
        minimal: "שאלה…"
      },
      scopedBuild: {
        long: "איך זה צריך להשתנות? הסוכן יבנה את השינוי…",
        medium: "איך זה צריך להשתנות…",
        short: "תיאור השינוי…",
        minimal: "תיאור…"
      }
    },
    modes: {
      ask: "שאלה",
      askTitle: "לשאול שאלה",
      build: "בנייה",
      buildTitle: "לתת לסוכן לבנות שינוי"
    },
    buildTargets: {
      groupLabel: "מה הסוכן יעשה עם זה",
      pr: {
        label: "PR",
        submit: "בנייה",
        tooltip: "לבנות ולפתוח pull request"
      },
      local: {
        label: "מקומי",
        submit: "החלה",
        tooltip: "להחיל על הקוד המקומי"
      },
      queue: {
        label: "תור",
        submit: "הוספה לתור",
        tooltip: "להוסיף לתוכנית ולבנות אחר כך"
      }
    },
    scope: {
      clear: "לשאול על כל המערכת במקום על הפריט הזה"
    },
    input: {
      askAboutScope: "שאלה על {label}",
      changeScope: "שינוי ב-{label}",
      askAboutSystem: "שאלה על המערכת",
      describeChange: "תיאור שינוי"
    },
    submit: {
      thinking: "חושב",
      thinkingProgress: "חושב…",
      building: "בונה",
      buildingProgress: "בונה…"
    },
    answer: {
      dismiss: "סגירת התשובה",
      via: "דרך {provider}",
      about: "בנושא: {label}",
      focusedFlow: "הזרימה במוקד: {title}",
      failed: "לא הצלחנו לענות על השאלה."
    }
  },
  contextCard: {
    kinds: {
      layer: "שכבה",
      flow: "זרימה",
      step: "שלב {number}",
      rule: "כלל",
      area: "אזור",
      subflow: "תת-זרימה",
      file: "קובץ",
      method: "מתודה",
      handoff: "העברה",
      suggestion: "הצעה"
    },
    layer: {
      modulesChanged: plural({
        one: "מודול אחד השתנה בשכבה הזו.",
        two: "שני מודולים השתנו בשכבה הזו.",
        other: "{count} מודולים השתנו בשכבה הזו."
      })
    },
    rule: {
      checkedIn: "נבדק ב-{step} לפני שהעבודה ממשיכה.",
      changed: {
        added: "הכלל הזה נוסף בשינוי הזה.",
        modified: "הכלל הזה השתנה בשינוי הזה.",
        removed: "הכלל הזה הוסר בשינוי הזה."
      }
    },
    handoff: {
      title: "העברה",
      sentence: "המקום שבו חלק אחד מעביר את העבודה לחלק הבא."
    },
    card: {
      ariaLabel: "{kind}: {title}",
      close: "סגירת הכרטיס"
    },
    sections: {
      calls: "קריאות",
      callsOut: "קורא אל",
      callsIn: "נקרא על ידי",
      callsOutArrow: "←",
      callsInArrow: "→",
      whatChanged: "מה השתנה",
      why: "למה",
      couldBeBetter: "מה אפשר לשפר"
    },
    actions: {
      diveIn: "לצלול פנימה",
      nothingDeeper: "אין כאן רמה עמוקה יותר",
      viewCode: "לראות את הקוד",
      noSourceFile: "אין קובץ מקור לפריט הזה",
      ask: "לשאול על זה",
      change: "לשנות את זה"
    }
  },
  worldMap: {
    triggerKinds: {
      http_route: "HTTP API",
      cli_command: "CLI",
      mcp_tool: "כלי MCP",
      event_consumer: "זרם אירועים",
      scheduled_job: "משימה מתוזמנת",
      ui_action: "פעולת משתמש",
      orchestrator: "תהליך עבודה"
    },
    decisionKinds: {
      guard: "תנאי מקדים",
      branch: "הסתעפות",
      retry: "ניסיון חוזר",
      loop: "לולאה",
      try_catch: "Try/Catch",
      throw: "חריגה"
    },
    diffBadges: {
      added: "+ נוסף",
      modified: "~ שונה",
      removed: "- הוסר"
    },
    edges: {
      via: "דרך {iface}",
      labelVia: "{label} · דרך {iface}",
      layerBypass: "עקיפת שכבה",
      directLayerBypass: "עקיפת שכבה ישירה",
      serviceContract: "חוזה שירות",
      calls: plural({ one: "קריאה אחת", two: "שתי קריאות", other: "{count} קריאות" }),
      labelWithCalls: plural({
        one: "{label} · קריאה אחת",
        two: "{label} · שתי קריאות",
        other: "{label} · {count} קריאות"
      }),
      flowsTo: "ממשיך אל",
      continuesIn: "המשך ←",
      flowBundle: plural({ one: "זרימה אחת ←", two: "שתי זרימות ←", other: "{count} זרימות ←" }),
      stepHandoff: "{from} ← {to}",
      stepHandoffSummary:
        "שלב {fromOrder} ({fromTitle}) מעביר את הטיפול לשלב {toOrder} ({toTitle})."
    },
    fallbackSubFlows: {
      core: "הליבה של {stage}",
      collaborators: "רכיבים נלווים ל-{stage}",
      role: "שרשרת עיבוד"
    },
    omniboxPreview: {
      emptyBadge: "יעד",
      emptyDetail: "אפשר להדביק כתובת PR מ-GitHub או מ-Azure DevOps, branch, base...head או נתיב",
      githubPr: "GitHub PR #{number}",
      githubPrDetail: "{repo} ב-{host}",
      azdoPr: "Azure DevOps PR #{number}",
      azdoPrDetail: "repo {repo}",
      compareRange: "טווח השוואה",
      branchDiff: "diff בין branches",
      localRepo: "repo מקומי",
      branchRef: "Branch / Ref",
      rangeDetail: "{base} ← {head}"
    },
    outline: {
      entryPoints: "נקודות כניסה",
      background: "ברקע"
    },
    neighbours: {
      eyebrow: "שכנה",
      tooltip: "מעבר לזרימה השכנה: {title}",
      ariaLabel: "זרימות שכנות"
    },
    card: {
      variantPill: "↲ {label}",
      stepCount: plural({ one: "שלב אחד", two: "שני שלבים", other: "{count} שלבים" }),
      diveIntoSubFlow: "כניסה לתת-הזרימה",
      diveIntoFlowSteps: "כניסה לשלבי הזרימה",
      dive: "כניסה",
      inferred: "משוער",
      whatChanged: "מה השתנה:",
      why: "למה:",
      prLink: "PR #{number}",
      prLinkNoNumber: "לפתוח PR"
    },
    step: {
      continuesIn: "ממשיך ב-{title} ←",
      hideDesign: "הסתרת העיצוב",
      rulesAndDesign: "כללים ועיצוב",
      code: "קוד",
      collaborators: "רכיבים קשורים ({count})",
      rulesAndGuards: "כללים ותנאים ({count})"
    },
    region: {
      youAreInside: "נמצאים בתוך",
      collapse: "כיווץ",
      containedSubFlows: "תת-זרימות ({count})",
      subFlowSteps: plural({ one: "שלב אחד ←", two: "שני שלבים ←", other: "{count} שלבים ←" })
    },
    coverage: {
      openCodeFor: "לפתוח את הקוד של {title}",
      moreUnreached: plural({
        one: "+ מודול נוסף מחוץ לזרימות",
        other: "+{count} מודולים נוספים מחוץ לזרימות"
      })
    },
    hints: {
      zoomInToEnter: "עוד קצת זום פנימה כדי להיכנס אל {title}",
      zoomInToInspect: "עוד קצת זום פנימה כדי לבחון את {title}",
      zoomOutToGoUp: "עוד קצת זום החוצה כדי לחזור רמה למעלה",
      zoomOutToJourney: "עוד קצת זום החוצה כדי לחזור לזרימה הזו"
    },
    zoom: {
      controlsAria: "פקדי זום של המפה",
      zoomOutAria: "זום החוצה",
      zoomOut: "זום החוצה",
      zoomInAria: "זום פנימה",
      zoomIn: "זום פנימה",
      fitMap: "התאמה לכל המפה"
    },
    fallbackLayers: {
      newBadge: "+ חדש",
      changedBadge: plural({ one: "~ שינוי אחד", two: "~ שני שינויים", other: "~ {count} שינויים" }),
      addedBadge: "+ נוסף",
      removedBadge: "− הוסר",
      modifiedBadge: "~ שונה",
      plannedBadge: "מתוכנן",
      behavioralUpdate: "שינוי התנהגות בזרימה הזו",
      change: {
        title: "שינויים ב-branch או ב-PR",
        subtitle: "שכבת diff שקופה מעל מפת המערכת",
        badge: "DIFF"
      },
      planned: {
        title: "שינויים מתוכננים",
        subtitle: "הצעות שינוי שממתינות, מעוגנות לזרימות היעד",
        badge: "מתוכנן"
      },
      improvements: {
        title: "שיפורים",
        subtitle: "המלצות על נקודות חמות בארכיטקטורה, על גבי המפה",
        badge: "תובנה"
      },
      journeys: {
        title: "קישורים בין זרימות",
        subtitle: "המשכים מזרימה לזרימה",
        badge: "המשך"
      },
      externalServices: {
        title: "שירותים חיצוניים",
        subtitle: "מסדי נתונים, תורים ו-APIs חיצוניים",
        badge: "I/O"
      },
      coverage: {
        title: "כיסוי וקוד מת",
        subtitle: "מודולים שאף זרימה לא מגיעה אליהם",
        regionTitle: "קוד שאולי מת ({count})",
        regionSubtitle: "{covered}/{total} מודולים מכוסים"
      },
      severity: {
        high: "✦ גבוהה",
        medium: "✦ בינונית",
        opportunity: "✦ הזדמנות"
      }
    }
  },
  microscope: {
    diffBadges: {
      added: "+ חדש",
      modified: "~ שונה",
      removed: "- הוסר"
    },
    empty: {
      title: "אין קוד מקור להצגה",
      body: "אפשר לבחור שלב בזרימה או רכיב במערכת כדי לראות את הקוד המדויק."
    },
    stepsAria: "שלבי הביצוע",
    logicPaneAria: "לוגיקת הביצוע וההחלטות",
    codePaneAria: "קוד המקור וה-diff לפי מספרי השורות האמיתיים",
    riskHotspots: plural({ one: "נקודה חמה אחת", two: "שתי נקודות חמות", other: "{count} נקודות חמות" }),
    behavioralDelta: "שינוי בהתנהגות:",
    collaboratorsAndIo: "רכיבים קשורים ו-I/O חיצוני",
    decisionBlocks: "ביצוע והחלטות ({count})",
    linearExecution: "ביצוע ליניארי בלי הסתעפויות. לחיצה על שורה בקוד מדגישה אותה.",
    linePill: "שורה {line}",
    dataContracts: "חוזי נתונים ({count})",
    contractState: "המצב של {name}",
    roleFallback: "{kind} · {layer}",
    askAi: "לשאול את ה-AI על הלוגיקה הזו",
    steer: "בקשת שינוי",
    unifiedDiff: "diff מאוחד",
    fullSource: "קוד מלא",
    noCode: "לא נשמרו diff או קטע קוד עבור {file}."
  },
  codeSheet: {
    dialogAria: "תצוגת קוד ו-diff",
    closeAria: "סגירת תצוגת הקוד",
    stepCrumb: "שלב {order}: {title}",
    executionCode: "קוד הביצוע",
    allComponents: "כל רכיבי המערכת",
    codeAndDiff: "קוד ו-diff",
    crumbSeparator: "‹"
  },
  banners: {
    agentRun: {
      titleRunning: "הסוכן מבצע שינויים בארכיטקטורה",
      titlePrReadyNumbered: "Pull Request #{number} מוכן",
      titlePrReady: "ה-Pull Request מוכן",
      titleApplied: "השינויים הוחלו בהצלחה",
      titleStopped: "ריצת הסוכן נעצרה",
      viewingPrDiff: "ה-diff החי של ה-PR מוצג בגרף",
      viewPrDiff: "הצגת ה-diff של ה-PR בגרף",
      prOpenedNumbered: "PR #{number} נפתח",
      prOpened: "ה-PR נפתח",
      logs: "לוגים ({count})",
      dismissAria: "סגירת ההודעה של הסוכן"
    },
    system: {
      coverage: "{covered}/{total} מודולים מכוסים"
    }
  },
  concepts: {
    categories: {
      webNetworking: "ווב ורשתות",
      architecture: "ארכיטקטורה",
      gitCodeReview: "Git וסקירת קוד",
      cloudData: "ענן ודאטה",
      aiAgents: "AI וסוכנים",
      reliability: "אמינות"
    },
    tooltip: {
      termAria: "מושג: {term} ({fullName})",
      cta: "לחיצה להסבר מפורט ולדוגמה"
    },
    popup: {
      closeAria: "סגירת חלון המושג",
      meaningHeading: "מה זה אומר, במילים פשוטות",
      exampleHeading: "דוגמה מעשית",
      askAi: "לשאול את ה-AI איך הפרויקט משתמש ב-{term} ←"
    },
    api: {
      shortTip:
        "תפריט מסודר של בקשות שה-frontend או אפליקציה חיצונית יכולים לשלוח לשרת, כדי לקרוא נתונים או להפעיל פעולה.",
      detailedExplanation:
        "API הוא דלפק הקבלה בין שני חלקים של תוכנה. במקום לשלוח יד ישר לקבצים הפנימיים או לדאטהבייס של מודול אחר, חלק אחד שולח בקשה מובנית (למשל \"מה ה-snapshot הנוכחי?\" או \"הנה הזמנה חדשה\") ומקבל בחזרה תשובה מובנית.",
      concreteExample:
        "כש-MoleCode נפתח בדפדפן, הממשק קורא ל-GET /api/snapshot כדי לטעון את תרשים הזרימה, ול-POST /api/ask כששואלים שאלה."
    },
    sse: {
      shortTip: "חיבור חי בכיוון אחד: השרת דוחף לדפדפן עדכון מיידי ברגע שמשהו משתנה.",
      detailedExplanation:
        "בדרך כלל הדפדפן צריך לשאול את השרת שוב ושוב \"השתנה משהו?\". עם Server-Sent Events (SSE) הדפדפן פותח חיבור HTTP קליל אחד ופשוט מקשיב — ברגע שקובץ משתנה בדיסק או שסוכן AI מסיים שלב, השרת דוחף את העדכון מיד.",
      concreteExample:
        "MoleCode פותח את /api/events דרך EventSource, כך שברגע שעורכים קובץ או שסוכן AI יוצר branch, תרשים הזרימה מתעדכן בזמן אמת בלי שום ריענון ידני."
    },
    mcp: {
      shortTip:
        "תקן פתוח (מעין USB-C לסוכני AI) שמאפשר לכלים כמו Claude Code או GitHub Copilot להפעיל כלים מקומיים ולקבל הקשר.",
      detailedExplanation:
        "Model Context Protocol (MCP) נותן לעוזרי קוד מבוססי AI דרך סטנדרטית לגלות כלים חיצוניים ולהריץ אותם בבטחה, באמצעות הודעות מקומיות. במקום לבנות plugin נפרד לכל עוזר AI, שרת MCP אחד מאפשר לכל AI תואם לקרוא את הארכיטקטורה ואת הערות הסקירה המוצמדות.",
      concreteExample:
        "הרצת `npx molecode mcp` חושפת כלים כמו `molecode_summary` ו-`molecode_pending_feedback`, כך ש-Claude Code או Copilot יכולים לבחון את זרימת המערכת ישירות."
    },
    jsonRpc: {
      shortTip:
        "פורמט הודעות פשוט: תוכנה אחת קוראת לפונקציה בתוכנה אחרת בעזרת בקשת JSON קטנה, ומשייכת את התשובה לבקשה לפי ID.",
      detailedExplanation:
        "JSON-RPC הוא פרוטוקול קליל שבו שני תהליכים מדברים דרך standard input/output או socket. לכל בקשה יש שם `method`, `params` ו-`id`, והצד המקבל עונה ב-`{ id, result }`.",
      concreteExample: "תוספים של GitHub Copilot ושרתי MCP מתקשרים דרך stdio בהודעות JSON-RPC 2.0."
    },
    rest: {
      shortTip:
        "הסגנון המקובל בווב לארגון כתובות השרת סביב משאבים, עם GET (קריאה), POST (יצירה או הרצה), PUT (עדכון) ו-DELETE.",
      detailedExplanation:
        "REST API משתמש בכתובות ובפעלים רגילים של HTTP, כך שכל דפדפן, CLI או שירות יכולים לעבוד מולו בצורה צפויה: GET קורא מידע בלי לשנות כלום, ו-POST/PUT/DELETE משנים מצב.",
      concreteExample:
        "מיזוג של Pull Request ב-GitHub שולח `PUT /repos/{owner}/{repo}/pulls/{number}/merge` דרך ה-REST API של GitHub."
    },
    ast: {
      shortTip:
        "ייצוג של קוד המקור כעץ מובנה (מחלקות, פונקציות, קריאות ותנאי if) במקום כטקסט גולמי.",
      detailedExplanation:
        "כש-parser קורא קוד, הוא הופך את הטקסט הגולמי לעץ מובנה של הצהרות, מתודות, imports והסתעפויות של זרימת הבקרה. ניתוח מבני של הקוד מונע התאמות שגויות בתוך הערות או מחרוזות.",
      concreteExample:
        "MoleCode מחלץ מחלקות, מתודות, תנאי `if` וקריאות ל-`SqlConnection` מתוך המבנה האמיתי של הקוד, ומתעלם מטקסט שנמצא בתוך הערות או מחרוזות."
    },
    di: {
      shortTip:
        "מעבירים לרכיב את התלויות שלו מבחוץ (בדרך כלל דרך interface), במקום לכתוב בתוכו `new Database()`.",
      detailedExplanation:
        "ב-Dependency Injection, שירות מבקש ב-constructor חוזה של interface (כמו `ILedgerRepository`), והאפליקציה מחברת את המימוש האמיתי (`SqlLedgerRepository`) בזמן העלייה. כך קל לבדוק את הלוגיקה העסקית ולהחליף מימושים.",
      concreteExample:
        "`OrderOrchestrator` קורא ל-`_ledger.RecordEntry()`, ו-MoleCode עוקב אחרי הקריאה דרך ה-interface ישר עד `SqlLedgerRepository` (`ILedgerRepository → SqlLedgerRepository`)."
    },
    layerBypass: {
      shortTip:
        "קיצור דרך שבו controller של UI או של API מדלג על השכבה העסקית וכותב ישר לדאטהבייס או ל-repository.",
      detailedExplanation:
        "ארכיטקטורה נקייה מפרידה בין הטיפול ב-HTTP/UI, החוקים העסקיים והאחסון בדאטהבייס. כש-controller עוקף את שכבת התזמור וניגש ישר לאחסון, כללי הוולידציה, ה-retries ולוגי ה-audit פשוט לא רצים.",
      concreteExample:
        "אם `CheckoutController` קורא ישירות ל-`SqlLedgerRepository` במקום לעבור דרך `OrderOrchestrator`, MoleCode מסמן את זה כנקודה חמה לשיפור (בסגול)."
    },
    blastRadius: {
      shortTip: "כל הזרימות, הרכיבים והשכנים הקרובים ששינוי בקוד עלול להשפיע עליהם.",
      detailedExplanation:
        "גם שינוי קטן של 5 שורות בשירות משותף יכול להשפיע על שלושה endpoints שקוראים לו ועל שני דאטהבייסים שהוא כותב אליהם. ה-Blast Radius מדגיש גם את הרכיבים שנערכו וגם את מי שקורא להם ואת מי שהם קוראים לו ישירות.",
      concreteExample:
        "הצגה של שינויים בלבד ממקדת את התרשים בשלבים ששונו ובשכנים הישירים שלהם, כך שאפשר לסקור את ההשפעה תוך שניות."
    },
    worktree: {
      shortTip:
        "תיקייה זמנית נפרדת שמקושרת ל-repo, כדי שסוכן AI יוכל לערוך, להריץ בדיקות ולעשות commit ב-branch חדש בלי לגעת בקבצים הפתוחים.",
      detailedExplanation:
        "בדרך כלל, מעבר בין branches ב-Git משנה את כל הקבצים בתיקיית העבודה. `git worktree` יוצר תיקייה צדדית נקייה עם branch משלה, שחולקת את אותה היסטוריית Git, כך שסוכן AI יכול לבנות PR במקביל והתיקייה הראשית נשארת בדיוק כמו שהייתה.",
      concreteExample:
        "כשמפעילים Build ב-MoleCode (עם PR מסומן), הסוכן עורך ומריץ בדיקות בתוך worktree זמני, דוחף branch חדש, פותח את ה-PR ומנקה את התיקייה הזמנית."
    },
    pullRequest: {
      shortTip:
        "סט שינויים מוצע על branch, מוכן לסקירה ויזואלית, לדיון, לבדיקות אוטומטיות ול-merge ל-`main`.",
      detailedExplanation:
        "Pull Request (PR) אורז commits מ-feature branch, כדי שחברי הצוות יוכלו לבדוק מה השתנה בהתנהגות לפני ה-merge לקוד הראשי. אותו דבר כשסוקרים עבודה של סוכן AI.",
      concreteExample:
        "אפשר להדביק ב-MoleCode (`⌘K`) כל קישור ל-PR ב-GitHub או ב-Azure DevOps, לסקור את השינויים בהתנהגות זרימה אחר זרימה ולעשות merge ישר מהסרגל הצדדי."
    },
    dto: {
      shortTip:
        "אובייקט נתונים פשוט (שדות וטיפוסים, בלי לוגיקה כבדה) שמעביר מידע מובנה בצורה נקייה בין שלבים או דרך API.",
      detailedExplanation:
        "DTO מגדיר בדיוק את מבנה הנתונים שחוצים גבול — למשל `OrderRequest` עם `sku`, `amount` ו-`currency` — כך שהצד ששולח והצד שמקבל מסכימים על כל שדה.",
      concreteExample:
        "פתיחה של \"חוקים ועיצוב\" בכרטיס של שלב מציגה את חוזי הנתונים ומדגישה שדות שנוספו או השתנו."
    },
    orchestrator: {
      shortTip:
        "שירות מתאם שמריץ עבודה עסקית מרובת שלבים בסדר הנכון (ולידציה ← בדיקת הונאה ← חיוב ← שמירה).",
      detailedExplanation:
        "במקום ש-controllers או רכיבי UI יקראו ישירות לחמישה שירותים, ה-Orchestrator מחזיק במקום אחד וברור את רצף השלבים, את הטיפול בשגיאות ואת לוגיקת ה-rollback.",
      concreteExample:
        "`OrderOrchestrator` מתאם לפי הסדר את ציון ההונאה, חישוב החשבונית והשמירה ב-ledger ב-SQL."
    },
    sql: {
      shortTip:
        "דאטהבייס רלציוני (כמו PostgreSQL, SQL Server או SQLite) ששומר טבלאות מובנות עם הבטחות טרנזקציה קפדניות של ACID.",
      detailedExplanation:
        "דאטהבייסים של SQL מארגנים את הנתונים בשורות ובטבלאות עם סכמות, אינדקסים וטרנזקציות אטומיות — מושלם ל-ledgers פיננסיים, הזמנות וחשבונות משתמשים, שבהם הנתונים חייבים להישאר עקביים.",
      concreteExample:
        "MoleCode מזהה `SqlConnection`, `DbContext`, `PrismaClient` או `Npgsql` ומסמן את השלב בסמל של דאטהבייס SQL."
    },
    eventHubs: {
      shortTip:
        "זרם אירועים בענן עם throughput גבוה (בדומה ל-Kafka), שמסוגל לקלוט מיליוני אירועי טלמטריה או אירועים עסקיים בשנייה.",
      detailedExplanation:
        "במקום שהמשתמש יחכה עד שמערכות האנליטיקה, בקרת ההונאות והחיוב ירוצו אחת אחרי השנייה, השירות מפרסם אירוע ל-Event Hubs תוך אלפיות שנייה, והצרכנים בהמשך הדרך מעבדים את הזרם כל אחד בקצב שלו.",
      concreteExample:
        "`FraudRiskEngine` מפרסם בזמן אמת טלמטריה על סיכון ב-checkout דרך `EventHubProducerClient`."
    },
    blobStorage: {
      shortTip:
        "אחסון עמיד בענן לקבצים, ל-snapshots של audit, לתמונות ולמסמכים גדולים — במקום שורות בדאטהבייס.",
      detailedExplanation:
        "אחסון Object/Blob (כמו Azure Blob Storage או Amazon S3) שומר קבצים מכל סוג בזול ובאמינות דרך HTTPS, מאורגנים ב-containers או ב-buckets.",
      concreteExample:
        "ארכוב של payloads גולמיים מה-audit של התשלומים ב-container בשם `audit` בעזרת `BlobContainerClient`."
    },
    kusto: {
      shortTip:
        "מנוע אנליטיקה מהיר ללוגים ולטלמטריה, שמתשאלים אותו ב-Kusto Query Language (KQL) על פני מיליארדי אירועים לאורך זמן.",
      detailedExplanation:
        "Kusto (Azure Data Explorer) מאנדקס לוגים, מטריקות ואירועים עסקיים בזמן שהם זורמים, כך שמהנדסים ושירותים יכולים לסנן, לסכם ולזהות חריגות תוך שניות.",
      concreteExample: "`StormEvents | where State == 'TEXAS' | summarize count() by EventType`"
    },
    redis: {
      shortTip:
        "מאגר key-value מהיר במיוחד בזיכרון (פחות מ-1ms), ל-cache של נתונים חמים, ל-rate limiting ולנעילות קצרות.",
      detailedExplanation:
        "קריאה מהדיסק או שאילתת SQL מרוחקת יכולות לקחת 10–50ms. Redis מחזיק ב-RAM נתונים שניגשים אליהם הרבה, כך ששליפות חוזרות מסתיימות בפחות מאלפית שנייה.",
      concreteExample:
        "שמירה של session tokens או idempotency keys ב-Redis עם תפוגה של 15 דקות (`TTL`)."
    },
    cosmosDb: {
      shortTip:
        "דאטהבייס מסמכים מבוזר גלובלית ששומר מסמכי JSON גמישים, עם latency נמוך בקריאה ובכתיבה.",
      detailedExplanation:
        "מאגרי מסמכים או NoSQL כמו Cosmos DB, MongoDB ו-DynamoDB שומרים רשומות בסגנון JSON, מחולקות לפי מפתח במקום joins רלציוניים נוקשים, ומתרחבים אופקית על פני כמה regions.",
      concreteExample:
        "שמירה של קונפיגורציית JSON לכל tenant או של מסמכי עגלת קניות דרך `CosmosClient`."
    },
    keyVault: {
      shortTip:
        "כספת מאובטחת ומוצפנת למפתחות API, לתעודות ול-connection strings, כדי שסודות אף פעם לא יישבו בקוד המקור.",
      detailedExplanation:
        "במקום לכתוב סיסמאות או tokens בקובצי קונפיגורציה, השירותים מזדהים עם managed identity (`DefaultAzureCredential`) ושולפים את הסודות מ-Key Vault בזמן ריצה.",
      concreteExample: "`await secretClient.GetSecretAsync(\"PaymentGatewayApiKey\")`"
    },
    idempotency: {
      shortTip:
        "הבטחה שאם אותה בקשה נשלחת בטעות פעמיים (דאבל-קליק או retry ברשת), הפעולה עצמה מתבצעת רק פעם אחת.",
      detailedExplanation:
        "ברשת, תשובות הולכות לאיבוד כל הזמן. אם לקוח שולח שוב בקשת תשלום עם אותו `Idempotency-Key`, שרת idempotent מזהה את המפתח ומחזיר את הקבלה המקורית, במקום לחייב את הכרטיס פעם שנייה.",
      concreteExample:
        "בדיקה של `IdempotencyKey` לפני שמוסיפים רשומה ל-ledger מונעת חיוב כפול כשיש retry."
    },
    retry: {
      shortTip:
        "ניסיון חוזר אוטומטי אחרי כשל זמני ברשת או חריגה ממגבלת קצב (429 / 503), אחרי המתנה קצרה, במקום להיכשל מיד.",
      detailedExplanation:
        "קריאות בענן נתקעות לפעמים ל-100ms או נתקלות ב-rate limit (`HTTP 429`). עם exponential backoff ממתינים `200ms`, `400ms`, `800ms` בין ניסיון לניסיון, כך שתקלות רגעיות נפתרות מעצמן בלי להציף את השירות שבצד השני.",
      concreteExample:
        "עד 3 ניסיונות חוזרים מול API חיצוני לבדיקת הונאה כשמתקבל `HTTP 429`, ורק אז מציגים שגיאה."
    },
    webhook: {
      shortTip:
        "התראת HTTP POST ששירות חיצוני שולח לכתובת בשרת שלנו בכל פעם שקורה אירוע (כמו \"התשלום הצליח\" או \"נפתח PR\").",
      detailedExplanation:
        "במקום לשאול את Stripe או את GitHub כל דקה אם קרה משהו, רושמים אצלם כתובת callback (`/webhooks/stripe`), והם שולחים POST עם ה-payload של האירוע ברגע שהוא קורה.",
      concreteExample:
        "GitHub שולח webhook מסוג `pull_request.synchronize` בכל פעם שנדחפים commits חדשים ל-PR."
    },
    cli: {
      shortTip:
        "פקודת טרמינל (`npx molecode`, `git`, `gh`) שרצה ישירות מה-shell, ואפשר להפעיל אותה גם מאוטומציות ומסוכני AI.",
      detailedExplanation:
        "כלי CLI מקבלים flags וארגומנטים כטקסט (`molecode --port 4200`) ומחזירים exit codes ופלט מובנה, ולכן קל ומהיר לשלב אותם — גם למפתחים וגם לסוכני AI.",
      concreteExample:
        "הרצה של `npx molecode` בכל repo של Git מפעילה את השרת המקומי ופותחת את סביבת העבודה הוויזואלית והאינטראקטיבית."
    },
    sdk: {
      shortTip:
        "ספרייה רשמית של פונקציות ומחלקות עם טיפוסים (`@microsoft/copilot-sdk`, `@azure/storage-blob`) שעוטפת את הפרוטוקול הגולמי של הפלטפורמה.",
      detailedExplanation:
        "במקום לבנות ידנית HTTP headers, retries או הודעות JSON-RPC גולמיות, ה-SDK נותן פונקציות מוכנות (`joinSession()`, `createCanvas()`) עם טיפוסי TypeScript.",
      concreteExample:
        "MoleCode משתמש ב-`@microsoft/copilot-sdk/extension` כדי לרשום את ה-Canvas שלו בחלונית הצד של GitHub Copilot."
    },
    pat: {
      shortTip:
        "token סודי עם הרשאות מוגבלות, שנוצר ב-GitHub או ב-Azure DevOps ומאפשר לכלים להזדהות מול APIs בשם המשתמש, בלי הסיסמה.",
      detailedExplanation:
        "בניגוד לסיסמה של החשבון כולו, אפשר להגביל PAT להרשאות מסוימות (כמו `repo` או `Code Read & Write`) ולבטל אותו בכל רגע.",
      concreteExample:
        "MoleCode משתמש אוטומטית בהתחברות שכבר קיימת ב-CLI של `gh` או ב-Git Credential Manager, כך שכמעט אף פעם לא צריך להדביק PAT ידנית."
    },
    oauth: {
      shortTip:
        "ההתחברות המאובטחת של \"Sign in with GitHub / Microsoft\", שנותנת לאפליקציה access token מוגבל בהרשאות בלי לחשוף את הסיסמה.",
      detailedExplanation:
        "ב-OAuth מאשרים את הגישה בדף של הספק בדפדפן, והאפליקציה מקבלת token קצר-מועד שמוגבל רק להרשאות שאושרו.",
      concreteExample:
        "`gh auth login` משתמש בהתחברות OAuth מסוג device כדי לשמור token של GitHub בצורה מאובטחת ב-keychain של מערכת ההפעלה."
    },
    telemetry: {
      shortTip:
        "אותות תפעוליים חיים (זמני תגובה, שיעורי שגיאות ו-traces של אירועים) שהקוד פולט בזמן ריצה, כדי לראות איך הוא מתנהג ב-production.",
      detailedExplanation:
        "טלמטריה עונה על השאלה \"האם המערכת בריאה עכשיו, ולמה הבקשה הזו הייתה איטית?\", בעזרת אירועים מובנים, היסטוגרמות של latency ומזהי בקשה שעוברים בין שירותים.",
      concreteExample:
        "הזרמה של ה-latency של ציון ההונאה ושל תוצאות ההחלטה ל-Azure Event Hubs או ל-OpenTelemetry."
    },
    websocket: {
      shortTip:
        "חיבור קבוע ודו-כיווני, שבו גם הדפדפן וגם השרת יכולים לשלוח הודעות הלוך ושוב בכל רגע.",
      detailedExplanation:
        "SSE מזרים עדכונים חיים בכיוון אחד, מהשרת לדפדפן, על HTTP רגיל. WebSockets משדרגים את החיבור לצינור דו-כיווני מלא, בשביל אפליקציות מרובות משתתפים או צ'אט חי.",
      concreteExample:
        "סמנים משותפים בזמן אמת ולוחות ציור שיתופיים מזרימים קואורדינטות דרך WebSocket."
    }
  },
  architecture: {
    counts: {
      modules: plural({ one: "מודול אחד", two: "שני מודולים", other: "{count} מודולים" }),
      flows: plural({ one: "זרימה אחת", two: "שתי זרימות", other: "{count} זרימות" }),
      layers: plural({ one: "שכבה אחת", two: "שתי שכבות", other: "{count} שכבות" })
    },
    overlays: {
      change: {
        count: plural({ one: "{count} השתנה", other: "{count} השתנו" }),
        title: "מודולים שהשתנו"
      },
      planned: {
        count: plural({ one: "{count} מתוכנן", other: "{count} מתוכננים" }),
        title: "שינויים מתוכננים"
      },
      improvements: {
        count: plural({ one: "{count} נקודה חמה", other: "{count} נקודות חמות" }),
        title: "נקודות חמות לשיפור"
      },
      coverage: {
        count: plural({ one: "{count} ללא זרימה", other: "{count} ללא זרימה" }),
        title: "מודולים שאף זרימה לא מגיעה אליהם"
      }
    },
    diveInto: "צלילה אל {name}",
    diveIn: "צלילה פנימה",
    hintZoomInToEnter: "ממשיכים להגדיל כדי להיכנס אל {name}",
    hintZoomOutToGoUp: "ממשיכים להקטין כדי לעלות שכבה",
    relations: {
      calls: "נקראת מכאן",
      calledBy: "קוראת לכאן",
      beside: "שכנה"
    },
    flyTo: "מעבר אל {name}",
    neighbouringLayers: "שכבות שכנות",
    zoomControls: "שליטה בזום של המפה",
    zoomOut: "הקטנה",
    zoomIn: "הגדלה",
    fitToView: "התאמה לתצוגה",
    sections: {
      flows: "זרימות",
      modules: "מודולים"
    },
    allFlows: plural({ one: "זרימה אחת", two: "שתי הזרימות", other: "כל {count} הזרימות" }),
    openCodeFor: "פתיחת הקוד של {name}",
    viewCode: "הצגת הקוד",
    sheets: {
      kinds: {
        change: "שינויים",
        planned: "מתוכנן",
        improvements: "שיפורים",
        coverage: "קוד מת"
      },
      addedBadge: "+ נוסף",
      removedBadge: "− הוסר",
      what: "מה",
      why: "למה",
      moreItems: "ועוד {count}"
    }
  },
  navigator: {
    overlayShort: {
      change: "שינויים",
      planned: "מתוכנן",
      improvements: "שיפורים",
      coverage: "קוד מת",
      journeys: "מסעות",
      externalServices: "חיצוני"
    },
    coach: {
      label: "איך המפה עובדת",
      title: "איך לחקור את הקוד",
      dismiss: "סגירת המדריך",
      step1Lead: "כל כרטיס הוא שכבה אחת",
      step1: "{lead} בקוד, והחיצים מראים איזו שכבה קוראת לאיזו.",
      step2Lead: "צלילה פנימה:",
      step2: "{lead} לחיצה כפולה על שכבה, או הגדלה לתוכה.",
      step3Lead: "שכבות זכוכית",
      step3: "בכל רמה אפשר להדליק {lead} כמו {changes}.",
      gotIt: "הבנתי"
    },
    youAreHere: "המיקום שלך",
    changed: "השתנה",
    fewer: "פחות",
    showAll: "הכול ({count})",
    architectureLayers: "שכבות הארכיטקטורה",
    systemLayers: "שכבות המערכת",
    glassLabel: "זכוכית: {name}",
    opacityLabel: "שקיפות: {name}",
    peekingBase: "מוצג הבסיס",
    compareWithBase: "השוואה לבסיס",
    agentRunning: "ה-agent עובד…",
    runPlanned: plural({
      one: "להריץ שינוי מתוכנן אחד ← PR",
      other: "להריץ {count} שינויים מתוכננים ← PR"
    }),
    whereYouAreLabel: "המיקום שלך: {path}",
    whereYouAre: "המיקום שלך",
    howToExplore: "איך לנווט",
    closePanel: "סגירת חלונית הניווט",
    data: "נתונים",
    repositoryFallback: "הריפו",
    pathSeparator: " ‹ "
  },
  api: {
    errors: {
      requestFailed: "הבקשה נכשלה ({status})"
    },
    ask: {
      noResponse: "הספק לא החזיר תשובה.",
      demoAnswer:
        "הרכיב מרכז את זרימת האימות והביצוע עבור {element}: קריאה נכנסת עוברת דרך שכבת התיאום, מפעילה בדיקת סיכון סינכרונית ומתעדת רשומות מאוזנות לפני פנייה לשער התשלומים החיצוני."
    },
    agentRun: {
      completed: "הושלם",
      working: "בעבודה…",
      demo: {
        openedPr: "נפתח PR #{number} והמפה החיה עברה ל-diff של ה-PR",
        appliedLocally: "השינויים הוחלו בהצלחה על הקוד המקומי",
        createdWorktree: "נוצר branch מבודד ב-worktree: {branch}",
        executedChanges: plural({
          one: "הסוכן ביצע שינויים בקובץ אחד",
          two: "הסוכן ביצע שינויים בשני קבצים",
          other: "הסוכן ביצע שינויים ב-{count} קבצים"
        }),
        verifiedBuild: "ה-build ובדיקות היחידה עברו",
        createdPr: "נוצר pull request #{number} ב-GitHub",
        syncedLocal: "השינויים סונכרנו לעותק המקומי"
      }
    },
    merge: {
      demoMerged: "ה-PR #{number} מוזג ({method}).",
      merged: "ה-pull request מוזג."
    },
    aiTest: {
      demoVerified: "החיבור למודל אומת והתקבלה תשובה מובנית.",
      ok: "ספק ה-AI ענה כמו שצריך.",
      rejected: "הספק דחה את פרטי ההתחברות.",
      unverified: "לא ניתן לאמת את החיבור ל-AI — כדאי לבדוק את הרשת או את השרת."
    },
    forgeTest: {
      demoGithub: "מחובר ל-{host} (הרשאות repo ו-PR פעילות).",
      demoAzdo: "מחובר ל-{org} דרך Git Credential Manager.",
      ok: "ההתחברות לשירות ה-Git אומתה.",
      missing: "אין התחברות לשירות ה-Git.",
      unverified: "לא ניתן לבדוק את פרטי ההתחברות — כדאי לנסות שוב."
    },
    integrations: {
      registeredIn: "MoleCode נרשם ב-{name}.",
      removedFrom: "MoleCode הוסר מ-{name}.",
      installedFor: "האינטגרציה של MoleCode הותקנה עבור {tool}.",
      removedFor: "האינטגרציה של MoleCode הוסרה מ-{tool}."
    }
  },
  fallback: fallback.he
};
