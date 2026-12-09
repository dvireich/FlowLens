import { plural } from "../translator";
import type { en } from "./en";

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
        other: "במחשב נמצאו {detected} מתוך {count} כלים, ו-MoleCode מותקן ב-{installed} מהם. אחרי התקנה יש להפעיל את הכלי מחדש כדי שיטען את MoleCode."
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
      chipTitle: "{target} — מעבר ל-repo, לתיקייה, ל-branch או ל-pull request אחר",
      switching: "מחליפים…",
      popoverLabel: "החלפת repo, תיקייה, branch או PR",
      inputPlaceholder: "הדבקת URL של PR, branch, base...head או נתיב לתיקייה",
      load: "טעינה",
      previewHint: "{badge}: {detail}",
      folderBadge: "תיקייה"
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
      working: "מקומי",
      recent: "אחרונים ({count})"
    },
    local: {
      workingTree: "עץ העבודה של {repo}",
      reloadFolder: "טעינה מחדש של {repo}",
      pathLabel: "נתיב ל-repo או לתיקייה",
      pathPlaceholder: "C:\\code\\my-app או ~/code/my-app",
      open: "פתיחה",
      browse: "עיון…",
      hint: "כל תיקייה מתאימה. ב-repo של git רואים גם את ה-branch-ים, השינויים וה-PR-ים.",
      recentTitle: "תיקיות מקומיות אחרונות"
    },
    browser: {
      label: "בחירת תיקייה",
      up: "תיקייה אחת למעלה",
      home: "תיקיית הבית",
      openThis: "פתיחת התיקייה הזו",
      gitTag: "git",
      empty: "אין כאן תיקיות.",
      loading: "טוענים…",
      close: "סגירת העיון בתיקיות"
    },
    recent: {
      empty: "עוד לא נפתח כלום. repo-ים, תיקיות, branch-ים ו-PR-ים שתפתחו יופיעו כאן.",
      folderTag: "תיקייה"
    },
    staleBuild:
      "MoleCode עודכן, אבל החלון הזה עדיין מריץ את הגרסה הקודמת. כדי לסיים את העדכון צריך לסגור אותו ולפתוח שוב.",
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
  targets: {
    loading: {
      title: "פותחים את {target}",
      phases: {
        resolving: "מאתרים את המאגר",
        reading: "קוראים את הקבצים",
        comparing: "בודקים מה השתנה",
        analysing: "מבינים איך החלקים מתחברים",
        drawing: "מציירים את המפה"
      }
    },
    errors: {
      pathNotFound: "לא מצאנו את {path}. כדאי לבדוק את הנתיב ולנסות שוב.",
      notADirectory: "{path} הוא קובץ. צריך לבחור תיקייה.",
      notGitRepository:
        "{path} היא תיקייה רגילה, ולכן אין בה branch-ים, השוואות או pull request-ים.",
      notReadable: "ל-MoleCode אין הרשאה לקרוא את {path}.",
      emptyTarget: "לא נמצא ב-{path} קוד ש-MoleCode יודע לקרוא. המפה הנוכחית נשארת."
    }
  },
  workingLine: {
    count: "{done} מתוך {total}",
    countOpen: "{done} עד עכשיו",
    remaining: "עוד כ-{seconds} שניות",
    remainingMinutes: "עוד כ-{minutes} דקות",
    retry: "לנסות שוב",
    stop: "לעצור",
    dismiss: "סגירה"
  },
  composer: {
    placeholders: {
      ask: {
        long: "אפשר לשאול איך זרימה עובדת, מה השתנה או איפה יושב כלל…",
        medium: "אפשר לשאול איך זרימה עובדת או מה השתנה…",
        short: "שאלה על כל זרימה…",
        minimal: "שאלה…"
      },
      change: {
        long: "איך הרמה הזו צריכה להשתנות? למשל לפצל שכבה או להוסיף שכבה חדשה…",
        medium: "איך הרמה הזו צריכה להשתנות…",
        short: "תיאור השינוי…",
        minimal: "תיאור…"
      },
      scopedAsk: {
        long: "אפשר לשאול כל דבר על זה — איך זה עובד, מה יישבר אם ישתנה…",
        medium: "אפשר לשאול כל דבר על זה…",
        short: "שאלה על זה…",
        minimal: "שאלה…"
      },
      scopedChange: {
        long: "איך זה צריך להשתנות? למשל לפצל לשניים ולשמור על ה-API…",
        medium: "איך זה צריך להשתנות…",
        short: "תיאור השינוי…",
        minimal: "תיאור…"
      }
    },
    modes: {
      ask: "שאלה",
      askTitle: "לשאול שאלה",
      build: "שינוי",
      buildTitle: "לתאר שינוי בעיצוב ולראות אותו מצויר על המפה לפני שבונים"
    },
    scope: {
      clear: "לשאול על כל המערכת במקום על הפריט הזה",
      thisLevel: "הרמה הזו",
      thisLevelHint: "השינוי נוגע לכל הרמה שעל המסך. אפשר לבחור שכבה או קריאה כדי לכוון אליה.",
      pointed: "{label}",
      clearPoint: "לשנות את כל הרמה במקום"
    },
    input: {
      askAboutScope: "שאלה על {label}",
      changeScope: "איך לשנות את {label}",
      askAboutSystem: "שאלה על המערכת",
      describeChange: "איך הרמה הזו צריכה להשתנות"
    },
    submit: {

      draft: "שרטוט השינוי",
      updateDraft: "עדכון הטיוטה",
      drafting: "משרטטים…",
      stop: "עצירה",
      stopHint: "לעצור את שרטוט הטיוטה"
    },
    answer: {
      region: "תשובה",
      dismiss: "סגירת התשובה",
      dismissHint: "סגירה (Esc)",
      via: "דרך {provider}",
      fromTheMap: "נכתב מהמפה, בלי AI",
      about: "בנושא: {label}",
      focusedFlow: "הזרימה במוקד: {title}",
      thinking: "חושב על השאלה שלך",
      stages: {
        sending: "שולח את השאלה",
        map: "קורא מה המפה יודעת",
        mapAbout: "קורא מה המפה יודעת על {label}",
        asking: "שואל את {provider}",
        fallback: "עונה ממה שהמפה יודעת"
      },
      ready: "התשובה מוכנה",
      noAnswer: "הפעם לא התקבלה תשובה",
      failures: {
        offline: "אין חיבור ל-MoleCode. כדאי לבדוק שהוא עדיין פועל ולנסות שוב.",
        server: "משהו השתבש בזמן הכתיבה של התשובה. אפשר לנסות שוב.",
        moved: "MoleCode קרא את הקוד מחדש בזמן השאלה. אפשר לשאול שוב כדי לקבל תשובה על המפה שמוצגת עכשיו.",
        gone: "מה ששאלת עליו כבר לא נמצא במפה. אפשר לבחור אותו שוב במפה שמוצגת עכשיו ואז לשאול."
      },
      stopped: "נעצר",
      stoppedHint: "אפשר לשאול שוב מתי שרוצים",
      showLayer: "הצגת {name} במפה",
      openModule: "פתיחת {name}"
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
      call: "קריאה",
      suggestion: "הצעה",
      systemFlow: "איך בקשה עוברת במערכת"
    },
    systemFlow: {
      sentence: plural({ one: "שלב אחד מההתחלה ועד הסוף, כפי שהוא בקוד.", two: "שני שלבים מההתחלה ועד הסוף, כל אחד כפי שהוא בקוד.", other: "{count} שלבים מההתחלה ועד הסוף, כל אחד כפי שהוא בקוד." }),
      steps: "שלב אחר שלב",
      stepTitle: "שלב {number}: {from} אל {to}",
      code: "הקוד שעושה את זה",
      previous: "השלב הקודם",
      next: "השלב הבא"
    },
    systemNode: {
      actor: "מתחיל עבודה במערכת.",
      store: "המקום שבו המערכת שומרת מידע.",
      external: "שירות מחוץ לקוד הזה שהמערכת פונה אליו.",
      usedBy: "הקוד שמשתמש בו"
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
    call: {
      sentence: "כאן שכבה אחת נעזרת בשנייה.",
      which: "איזו קריאה"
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
      uses: "משתמשת ב-",
      usedBy: "משמשת את",
      whatChanged: "מה השתנה",
      why: "למה",
      couldBeBetter: "מה אפשר לשפר"
    },
    explanation: {
      howItWorks: "איך היא עובדת",
      owns: "על מה היא אחראית",
      avoids: "מה היא משאירה לאחרים",
      parts: "החלקים שלה",
      notes: "כדאי לדעת",
      writing: "כותב הסבר מלא יותר",
      writingPhase: plural({
        one: "קורא את הקוד של המודול שלה",
        two: "קורא את הקוד של שני המודולים שלה",
        other: "קורא את הקוד של {count} המודולים שלה"
      }),
      waitingTurn: "ממתין לתורו: קודם קריאת המפה עצמה או הסבר אחר",
      shortNoAi: "גרסה קצרה: אין AI מוגדר, אז זה מה שהמפה עצמה יודעת.",
      shortFailed: "גרסה קצרה: ה-AI לא הצליח לכתוב הסבר מלא יותר הפעם.",
      retry: "לנסות שוב",
      openPart: "להציג את {name} במפה",
      openModule: "לראות את הקוד של {name}",
      moreParts: plural({ one: "עוד חלק אחד", two: "עוד שני חלקים", other: "עוד {count} חלקים" })
    },
    actions: {
      diveIn: "לצלול פנימה",
      nothingDeeper: "אין כאן רמה עמוקה יותר",
      viewCode: "לראות את הקוד",
      noSourceFile: "אין קובץ מקור לפריט הזה",
      ask: "לשאול על זה",
      change: "לשנות את זה",
      walk: "סיור מודרך"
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
      localRepo: "repo או תיקייה מקומיים",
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
      building: "בונים את השינוי",
      prReadyNumbered: "PR #{number} מוכן",
      prReady: "ה-PR מוכן",
      appliedLocally: "השינוי נמצא בעותק המקומי שלך",
      savedOnBranch: "השינוי נשמר ב-branch חדש",
      stopped: "הבנייה נעצרה",
      phases: {
        preparing: "מכינים עותק של הקוד…",
        changing: "הסוכן משנה את הקוד…",
        checking: "בודקים את השינויים…",
        publishing: "פותחים את ה-PR…"
      },
      failures: {
        nothingChanged: "הסוכן סיים בלי לשנות אף שורת קוד.",
        agent: "סוכן הקוד נעצר לפני שסיים.",
        git: "MoleCode לא הצליח להכין או לשמור את העותק של הקוד.",
        draft: "הטיוטה כבר לא מתאימה למפה.",
        destination: "אין במאגר שלך branch שאפשר לפתוח אליו pull request.",
        prNotOpened: "השינוי נשמר ב-branch חדש, אבל לא הצלחנו לפתוח את ה-pull request. בפרטים כתוב למה.",
        prMoved: "ה-pull request קיבל commits חדשים אחרי שבדקת את הטיוטה, ולכן לא נבנה כלום. אפשר לפתוח את ה-pull request שוב כדי לראות אותם, לעבור על הטיוטה ואז לבנות.",
        prUnverified: "MoleCode לא הצליח לבדוק את ה-commit האחרון של ה-pull request, ולכן לא נבנה כלום. כדאי לבדוק את החיבור למאגר ולנסות שוב. pull request מ-fork אפשר לבדוק רק ב-GitHub.",
        outOfScope: plural({ one: "הסוכן שינה את {parts}, שהשארתם מחוץ לבנייה, ולכן שום דבר לא פורסם. אפשר לאפשר לבנייה לשנות את החלק הזה ב'משפיע גם על', או לתאר את השינוי אחרת, ואז לבנות שוב.", other: "הסוכן שינה את {parts}, שהשארתם מחוץ לבנייה, ולכן שום דבר לא פורסם. אפשר לאפשר לבנייה לשנות את החלקים האלה ב'משפיע גם על', או לתאר את השינוי אחרת, ואז לבנות שוב." }),
        outOfScopeLocal: plural({ one: "{parts} השתנה בזמן שהסוכן עבד, והשארתם אותו מחוץ לבנייה. השינויים עדיין נמצאים בקוד שבמחשב שלכם, אז כדאי לעבור עליהם ולבטל את מה שלא רציתם.", other: "{parts} השתנו בזמן שהסוכן עבד, והשארתם אותם מחוץ לבנייה. השינויים עדיין נמצאים בקוד שבמחשב שלכם, אז כדאי לעבור עליהם ולבטל את מה שלא רציתם." }),
        busy: "בנייה אחרת עדיין רצה. כדאי לחכות שתסתיים.",
        unknown: "משהו השתבש לפני שהבנייה הסתיימה."
      },
      showingChanges: "השינויים שלו מוצגים על המפה.",
      intoDefault: "הוא נפתח אל {branch}, כי ה-branch שעבדת עליו לא נמצא במאגר: ה-pull request כולל גם את ה-commits של ה-branch הזה.",
      showChanges: "הצגת השינויים שלו",
      openPr: "פתיחת ה-PR",
      retry: "לנסות שוב",
      details: "פרטים",
      hideDetails: "הסתרת הפרטים",
      dismissAria: "סגירה"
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
        "אם `CheckoutController` קורא ישירות ל-`SqlLedgerRepository` במקום לעבור דרך `OrderOrchestrator`, MoleCode מציג את זה בשכבת השיפורים."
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
      }
    },
    diveInto: "צלילה אל {name}",
    diveIn: "צלילה פנימה",
    hintZoomInToEnter: "ממשיכים להגדיל כדי להיכנס אל {name}",
    hintZoomOutToGoUp: "ממשיכים להקטין כדי לעלות שכבה",
    levelCaption: {
      in: "בתוך {name}",
      up: "חזרה אל {name}",
      top: "חזרה אל כל המערכת"
    },
    relations: {
      calls: "משמשת כאן",
      calledBy: "משתמשת בזו",
      beside: "שכנה"
    },
    flyTo: "מעבר אל {name}",
    system: {
      kinds: {
        actor: "מתחיל את העבודה",
        store: "שומר נתונים",
        external: "שירות חיצוני"
      },
      nodeTitle: "{kind}: {name}",
      zoneTitle: "רץ בתוך {name}",
      linkTitle: "{from} ← {to}: {label}",
      flowChipTitle: "לעקוב אחרי {title} שלב אחר שלב"
    },
    entry: {
      startsHere: "מתחיל כאן",
      from: "מתוך {name}",
      more: plural({ one: "עוד כניסה אחת", two: "עוד שתי כניסות", other: "עוד {count} כניסות" }),
      moreTitle: "מתחיל גם מ: {names}",
      outsideTitle: "שום דבר בקוד לא אומר איך הרמה הזו מתחילה, ולכן היא מתחילה במקום שאף שכבה בה לא קוראת אליו",
      sources: {
        http_route: "בקשת API",
        ui_action: "משתמש במסך",
        cli_command: "פקודה בטרמינל",
        mcp_tool: "עוזר AI",
        event_consumer: "הודעה נכנסת",
        scheduled_job: "תזמון",
        orchestrator: "הפעלת האפליקציה",
        outside: "מבחוץ"
      },
      sourceTitle: plural({
        one: "כאן מתחילה הרמה הזו: {label}, מסע אחד. הצגתו",
        two: "כאן מתחילה הרמה הזו: {label}, שני מסעות. הצגת העיקרי",
        other: "כאן מתחילה הרמה הזו: {label}, {count} מסעות. הצגת העיקרי"
      }),
      callerTitle: "{name} קוראת לרמה הזו מכאן. בחירת {name}",
      step: "שלב {count} במסע"
    },
    callUses: "{from} משתמשת ב-{to}",
    reading: {
      title: "קוראים את {repo} בעזרת AI",
      phase: plural({
        one: "מבינים מה הקובץ שלו עושה",
        two: "מבינים איך שני הקבצים שלו מתחברים",
        other: "מבינים איך {count} הקבצים שלו מתחברים זה לזה"
      }),
      waitNote: "המפה תופיע ברגע שה-AI יבין את החלקים האמיתיים של {repo}, כדי שלא תראו ניחוש.",
      revising: "משפרים את הטיוטה (סבב {attempt} מתוך {max})",
      showRough: "להציג מפה גסה בינתיים",
      longer: "זה לוקח יותר זמן מהרגיל, והמפה תופיע ברגע שתהיה מוכנה",
      roughMeanwhile: "מפה גסה בינתיים, והשמות בה הם ניחושים",
      updatingTitle: "מעדכנים את המפה בעזרת AI",
      updatingPhase: "המפה הזו נשארת עד שהקריאה החדשה של ה-AI תהיה מוכנה",
      pictureTitle: "מציירים את תמונת המערכת של {repo}",
      picturePhase: "המפה מוכנה, ותמונת המערכת בזמן ריצה תגיע מיד אחריה",
      pictureFailedTitle: "עדיין אין תמונה של המערכת בזמן ריצה",
      pictureFailed: "המפה מוכנה, אבל ה-AI לא הצליח הפעם לצייר את תמונת המערכת של {repo}",
      ready: "המפה מוכנה: ה-AI הבין את החלקים האמיתיים של {repo}.",
      roughTitle: "מפה גסה, בלי AI",
      roughTag: "מפה גסה",
      retryFailed: "ה-AI לא יכול לקרוא את הקוד כרגע. כדאי לבדוק את כלי ה-AI בהגדרות.",
      roughUnavailable:
        "לא הוגדר כלי AI, ולכן השמות בה הם ניחושים",
      roughFailed: "ה-AI לא הצליח לקרוא את {repo} הפעם"
    },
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
        coverage: "קוד מת",
        draft: "טיוטה"
      },
      addedBadge: "+ נוסף",
      removedBadge: "− הוסר",
      what: "מה",
      why: "למה",
      moreItems: "ועוד {count}"
    }
  },
  mapMenu: {
    ariaLabel: "פעולות עבור {name}",
    callTitle: "{from} ← {to}",
    kinds: {
      layer: "שכבה",
      module: "מודול",
      call: "קריאה",
      map: "מפה"
    },
    groups: {
      navigate: "ניווט",
      layers: "שכבות תצוגה",
      copy: "העתקה",
      map: "מפה"
    },
    items: {
      diveIn: "צלילה פנימה",
      goUp: "עלייה רמה אחת",
      viewCode: "הצגת הקוד",
      ask: "שאלה על זה",
      askCall: "שאלה על הקריאה הזו",
      askCallFrom: "שאלה איך {from} קוראת ל{to}",
      goTo: "מעבר אל {name}",
      changes: "שינויים",
      improvements: "שיפורים",
      deadCode: "קוד מת",
      copyName: "העתקת השם",
      copyPath: "העתקת הנתיב",
      copyFilePath: "העתקת נתיב הקובץ",
      copyCall: "העתקת הקריאה",
      copyLink: "העתקת קישור למקום הזה",
      fitToView: "התאמה לתצוגה",
      settings: "הגדרות…"
    },
    copied: "הועתק ללוח",
    copyFailed: "לא הצלחנו להעתיק ללוח"
  },
  design: {
    summary: {
      topLevel: "הרמה העליונה",
      addLayer: "הוספת \"{name}\" אל {parent}",
      splitLayer: "פיצול \"{name}\" לשכבות: {parts}",
      mergeLayers: "איחוד {layers} לשכבה \"{name}\"",
      renameLayer: "שינוי השם מ-\"{from}\" ל-\"{to}\"",
      moveModule: "העברת {module} אל {to}",
      removeLayer: "הסרת \"{name}\"",
      addCall: "{from} תקרא ל-{to}",
      removeCall: "{from} תפסיק לקרוא ל-{to}",
      changeBehaviour: "{name}: {what}",
      behaviourPublic: "שינוי בהתנהגות של {name}"
    },
    errors: {
      unknownOp: "MoleCode לא מכיר את שינוי העיצוב הזה.",
      nothingToUndo: "אין מה לבטל: כך הטיוטה התחילה.",
      unknownEdit: "השינוי הזה כבר לא בטיוטה.",
      noDraft: "אין טיוטה לבנייה.",
      draftEmpty: "לא נשארו שינויים בטיוטה.",
      intentEmpty: "קודם צריך לתאר את השינוי.",
      behaviourEmpty: "צריך לומר בכמה מילים מה משתנה.",
      unknownLayer: "במפה כבר אין שכבה בשם \"{subject}\".",
      rootNotAllowed: "אי אפשר לשנות כך את המערכת כולה.",
      nameRequired: "צריך לתת שם.",
      nameTooLong: "השם צריך להיות קצר מ-60 תווים.",
      nameTaken: "כבר יש כאן שכבה בשם \"{subject}\".",
      purposeTooLong: "הטקסט צריך להיות קצר מ-240 תווים.",
      notSiblings: "זה עובד רק בין שכבות שנמצאות זו לצד זו.",
      sameLayer: "שכבה לא יכולה לקרוא לעצמה.",
      callExists: "הקריאה הזו כבר במפה.",
      callMissing: "הקריאה הזו לא במפה.",
      splitNeedsTwo: "פיצול צריך שני חלקים.",
      splitEmptyPart: "כל חלק צריך לפחות רכיב אחד.",
      splitIncomplete: "כל רכיב צריך להיות באחד החלקים: {subject}.",
      splitUnknownMember: "\"{subject}\" לא נמצא בשכבה הזו.",
      splitOverlap: "\"{subject}\" נמצא בשני החלקים.",
      mergeNeedsTwo: "צריך לבחור לפחות שכבה אחת לאיחוד.",
      moduleUnknown: "אף שכבה לא מחזיקה את {subject}.",
      moduleAlreadyThere: "{subject} כבר נמצא בשכבה הזו.",
      renameUnchanged: "זה כבר השם שלה.",
      draftFailed: "לא הצלחנו לשרטט את הטיוטה. אפשר לנסות שוב.",
      draftCancelled: "נעצר. שום דבר לא השתנה.",
      draftUnclear: "MoleCode לא הצליח להפוך את זה לשינויים ברמה הזו. אפשר לנסות לנסח את זה אחרת.",
      scopeOffLevel: "מה שבחרת לא נמצא ברמה הזו. אפשר לבחור משהו כאן, או לעבור לרמה שבה הוא נמצא.",
      draftStale: "הטיוטה הזו כבר לא מתאימה למפה. אפשר לשרטט אותה שוב, או לבטל אותה ולהתחיל טיוטה חדשה.",
      mapRegrouped: "השכבות במפה סודרו מחדש מאז שהטיוטה שורטטה. כדי לבנות אותה על המפה כפי שהיא עכשיו, צריך לשרטט אותה שוב.",
      noCommit: "MoleCode לא מוצא את ה-commit שהמפה מציגה, אז אין על מה לבנות. אפשר לפתוח את המאגר שוב ולנסות שוב.",
      codeMoved: "הקוד השתנה מאז שהטיוטה שורטטה. כדי לבנות אותה על הקוד העדכני, צריך לשרטט אותה שוב.",
      draftChanged: "הטיוטה השתנתה בזמן שעבדנו עליה. כדאי להסתכל עליה שוב ולנסות עוד פעם.",
      draftElsewhere: "הטיוטה שלך נמצאת ב-{subject}. אפשר לעבור לשם כדי לשנות אותה, או לבטל אותה ולהתחיל כאן טיוטה חדשה.",
      mapChanged: "המפה השתנתה בזמן שהטיוטה שורטטה. אפשר לנסות שוב.",
      badRequest: "MoleCode לא הצליח לקרוא את הבקשה.",
      editsConflict: "שני שינויים בטיוטה סותרים זה את זה. צריך לוותר על אחד מהם."
    },
    marks: {
      newLayer: "+ שכבה חדשה",
      splitPart: "+ מתוך {name}",
      merged: "+ מאוחדת",
      members: plural({ one: "רכיב אחד", two: "שני רכיבים", other: "{count} רכיבים" }),
      rename: "{from} ← {to}",
      remove: "להסרה",
      split: plural({ one: "פיצול", two: "פיצול לשתיים", other: "פיצול ל-{count}" }),
      merge: "מתאחדת לתוך {name}",
      moveIn: "+ {module}",
      moveOut: "{module} ← {to}",
      openReason: "{summary}. אפשר לפתוח כדי לראות למה, ולהשאיר או להסיר."
    },
    draft: {
      fromEarlierProposals: "ההצעות הקודמות שלך, מקובצות בטיוטה אחת."
    },
    bar: {
      label: "טיוטת עיצוב",
      understood: "הבנתי:",
      inYourWords: "נשמרה במילים שלך. כדי לשרטט אותה על המפה, אפשר להגדיר ספק AI בהגדרות.",
      revising: "משרטטים את הטיוטה…",
      changes: plural({ one: "שינוי אחד", two: "שני שינויים", other: "{count} שינויים" }),
      reviewCue: "אפשר לבחור סימון על המפה כדי לראות למה, ולהשאיר או להסיר אותו",
      showOn: "הצגה ב-{name}",
      compare: "השוואה למפה כפי שהיא",
      compareHint: "השוואה של הטיוטה למפה כפי שהיא עכשיו (\\)",
      now: "עכשיו",
      draft: "טיוטה",
      build: "יצירת PR",
      building: "בונים…",
      buildHint: "סוכן בונה בדיוק את הטיוטה הזו ופותח PR (Ctrl+Enter)",
      buildBranch: "בנייה ב-branch",
      buildBranchHint: "למאגר הזה אין לאן לפתוח PR: סוכן בונה בדיוק את הטיוטה הזו ב-branch חדש (Ctrl+Enter)",
      discard: "מחיקת הטיוטה",
      discarded: "הטיוטה נמחקה",
      stale: "המפה שורטטה מחדש, ולכן הטיוטה כבר לא מתאימה לה.",
      redraw: "לשרטט שוב",
      undo: "ביטול",
      undoHint: "חזרה לטיוטה שלפני השינוי האחרון (Ctrl+Z)",
      undone: "חזרנו לטיוטה שלפני השינוי האחרון",
      stillSaving: "רק רגע: השינוי האחרון שלכם בטיוטה עדיין נשמר.",
      empty: "כל השינויים הוסרו. אפשר לבטל כדי להחזיר את האחרון, או לתאר שינוי חדש.",
      nothingToBuild: "אין עדיין מה לבנות: כל השינויים הוסרו",
      handEditsLost: "הטיוטה החדשה משמיטה את מה ששרטטת: {list}. ביטול מחזיר אותו."
    },
    tweaks: {
      removeCall: "להפסיק את הקריאה מ-{from} אל {to}",
      connect: "לשרטט קריאה מ-{name}",
      connectHint: "אפשר לגרור אל השכבה ש-{name} צריכה לקרוא לה, או ללחוץ כאן ואז לבחור אותה",
      connecting: "בחרו את השכבה ש-{name} צריכה לקרוא לה. Esc מפסיק.",
      connectTo: "ש-{from} תקרא ל-{to}"
    },
    also: {
      chipOne: "משפיע גם על {name}",
      chipMany: plural({ one: "משפיע גם על חלק אחד", two: "משפיע גם על שני חלקים", other: "משפיע גם על {count} חלקים" }),
      chipHint: "השינוי יצטרך קוד גם במקומות אחרים במפה. אפשר לבדוק איפה, ולהחליט אם הבנייה תשנה אותם.",
      title: "משפיע גם על",
      intro: "השינוי יצטרך קוד גם בחלקים האלה, שלא נמצאים ברמה הזו. MoleCode בודק שהבנייה לא נוגעת בחלק עד שתכללו אותו.",
      where: "בתוך {path}",
      show: "הצגה",
      showHint: "הצגת {name} במפה",
      include: "לאפשר לבנייה לשנות אותו",
      cardDot: plural({ one: "הטיוטה צריכה קוד גם בחלק אחד כאן", two: "הטיוטה צריכה קוד גם בשני חלקים כאן", other: "הטיוטה צריכה קוד גם ב-{count} חלקים כאן" }),
      missing: "החלק הזה כבר לא מופיע במפה, והבנייה עדיין לא נוגעת בקבצים שלו.",
      earlier: "הושאר בחוץ קודם: השינוי כבר לא מזכיר אותו, ולכן הבנייה ממשיכה לא לגעת בו, אלא אם תאפשרו.",
      askedAgain: "כדאי להציץ שוב ב'משפיע גם על': הסיבה או הקוד השתנו עבור {list}, ולכן הבנייה לא תשנה אותו עד שתאשרו שוב.",
      close: "סגירה"
    },
    popover: {
      why: "למה:",
      noReason: "ביקשת את זה במילים שלך.",
      takes: " מקבלת את ",
      listSeparator: ", ",
      keep: "להשאיר",
      kept: "הושאר",
      drop: "להסיר",
      dropHint: "הסרת השינוי הזה (Delete)",
      rename: "שינוי שם",
      renameLabel: "שם חדש",
      renameSave: "שמירה",
      byUser: "שרטטת את זה על המפה.",
      close: "סגירה"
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
      step2: "{lead} לחיצה כפולה על שכבה, או הגדלה מעליה (צביטה, או {key} + גלילה).",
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
    whereYouAreLabel: "המיקום שלך: {path}",
    whereYouAre: "המיקום שלך",
    howToExplore: "איך לנווט",
    closePanel: "סגירת חלונית הניווט",
    data: "נתונים",
    repositoryFallback: "הריפו",
    empty: {
      title: "אין כאן מה למפות",
      reason: "ב-{name} אין קוד ש-MoleCode יודע לקרוא: אין בה קובצי מקור בשפה שהוא מכיר.",
      recentTitle: "אפשר לפתוח במקום אחד מאלה",
      noRecent: "אפשר לפתוח repo או תיקייה מהמחליף שבראש המסך."
    },
    pathSeparator: " ‹ ",
    close: "סגירה",
    foldLevel: "הצגת הנתיב בלבד ברמה הזו",
    unfoldLevel: plural({
      one: "הצגת השכבה ברמה הזו",
      other: "הצגת כל {count} השכבות ברמה הזו"
    }),
    collapse: "צמצום",
    layersHere: plural({ one: "שכבה אחת כאן", other: "{count} שכבות כאן" }),
    glassStrength: "זכוכית {name}: {percent}%",
    peekHint: "לחיצה ממושכת להצצה בבסיס; לחיצה קצרה להשארתו",
    compare: "השוואה",
    peekShort: "בסיס"
  },
  walkthrough: {
    entry: "סיור מודרך",
    entryTitle: "צפייה בריצה מדומה, צעד אחר צעד, עם החפרפרת כמדריכה",
    label: "סיור מודרך",
    exit: "יציאה מהסיור (Esc)",
    starts: {
      title: "מאיפה נתחיל?",
      lead: "בחרו איפה ריצה מתחילה, ואראה לכם מה קורה בה, צעד אחר צעד.",
      finding: "מאתרים איפה הכול באמת מתחיל…",
      none: "עוד לא מצאתי מקום שבו האפליקציה הזו מתחילה.",
      failed: "לא הצלחתי להכין את הסיור. נסו שוב בעוד רגע."
    },
    kinds: {
      ui_action: "מישהו משתמש במסך",
      http_route: "מגיעה בקשה",
      cli_command: "מריצים פקודה",
      mcp_tool: "סוכן AI מבקש",
      event_consumer: "מגיעה עבודה",
      scheduled_job: "לפי לוח זמנים",
      orchestrator: "חלק אחר מבקש"
    },
    inputs: {
      lead: "תנו לי דוגמה ואעקוב אחריה עד הסוף. לחיצה על Enter תשתמש בדוגמה שלי.",
      start: "יוצאים לדרך",
      back: "נקודות התחלה אחרות"
    },
    walk: {
      stepOf: "צעד {number} מתוך {total}",
      inLayer: "ב-{name}",
      dataNow: "הנתונים עכשיו",
      preparing: "מכינים הסבר מפורט עם הדוגמה שלכם…",
      dontWait: "להתחיל עכשיו בלי לחכות",
      next: "הבא",
      nextKey: "הבא (←)",
      back: "הקודם",
      backKey: "הקודם (→)",
      finish: "לסיום",
      play: "ניגון אוטומטי",
      pause: "השהיה",
      ask: "לשאול על הצעד הזה",
      turn: "לפנות לכאן",
      turnTitle: "לראות איך הריצה מסתיימת אם היא פונה כאן"
    },
    end: {
      title: "זו כל הריצה",
      turnTitle: "אם הריצה הייתה פונה לשם",
      backTo: "חזרה לצעד {number}",
      turnedAt: "בצעד {number} הריצה פנתה לדרך האחרת:",
      again: "לנסות נקודת התחלה אחרת",
      done: "סיום"
    }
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
  fallback: {
    system: {
      handlesTwo: "{repo} — מאפשר {first} וגם {second}, מקצה לקצה.",
      runsOne: "{repo} — מאפשר {first}, מקצה לקצה.",
      narrative: "{repo} — מתאם את {stages} מקצה לקצה.",
      narrativeChanged: plural({
        one: "{repo} — מתאם את {stages} מקצה לקצה (אזור אחד השתנה ב-diff הזה).",
        two: "{repo} — מתאם את {stages} מקצה לקצה (שני אזורים השתנו ב-diff הזה).",
        other: "{repo} — מתאם את {stages} מקצה לקצה ({count} אזורים השתנו ב-diff הזה)."
      }),
      coreWorkflows: "תהליכי הליבה של האפליקציה"
    },
    concepts: {
      usedIn: "משמש בתהליכים של {repo}."
    },
    externalSystems: {
      "azure-eventhub": "Event Hubs",
      "service-bus": "Service Bus",
      "blob-storage": "blob storage",
      "sql-database": "מסד נתונים SQL",
      kusto: "Kusto",
      "cosmos-nosql": "Cosmos DB",
      "redis-cache": "Redis",
      "key-vault": "Key Vault",
      "ai-provider": "מודלי AI",
      github: "GitHub",
      "azure-devops": "Azure DevOps",
      "git-vcs": "Git",
      filesystem: "קבצים מקומיים",
      "http-api": "שירותי web"
    },
    externalSystemNouns: {
      "azure-eventhub": "Event Hubs",
      "service-bus": "Service Bus",
      "blob-storage": "blob storage",
      "sql-database": "מסד הנתונים SQL",
      kusto: "Kusto",
      "cosmos-nosql": "Cosmos DB",
      "redis-cache": "Redis",
      "key-vault": "Key Vault",
      "ai-provider": "מודלי AI",
      github: "GitHub",
      "azure-devops": "Azure DevOps",
      "git-vcs": "Git",
      filesystem: "קבצים מקומיים",
      "http-api": "שירותי web"
    },
    entryKinds: {
      http_route: "HTTP",
      cli_command: "CLI",
      mcp_tool: "MCP",
      event_consumer: "תהליכי רקע",
      scheduled_job: "משימות מתוזמנות",
      ui_action: "UI",
      orchestrator: "תזמור"
    },
    entryAudiences: {
      cli_command: "הטרמינל",
      http_route: "דפדפן או כל לקוח HTTP",
      mcp_tool: "סוכני AI ב-MCP",
      event_consumer: "תהליכי רקע",
      scheduled_job: "תזמון קבוע",
      ui_action: "המסך",
      orchestrator: "קוד אחר"
    },
    architecture: {
      packageEntry: "חבילת {stem}",
      toolingName: "כלי עזר",
      toolingPurpose: "קבצי עזר מחוץ למוצר, שאף חלק בו לא תלוי בהם.",
      integrationsName: "אינטגרציות",
      integrationsNameWithKinds: "אינטגרציות ({kinds})",
      uiName: "ממשק {name}",
      userInterfaceName: "ממשק המשתמש",
      accessName: "חיבור {systemsTo}",
      sharedPartsName: "חלקים משותפים",
      integrations: "מאפשרת לעבוד עם {repo} דרך {audiences}.",
      drawsTopic: "מציגה על המסך: {terms}.",
      startsScreen: "מפעילה את האפליקציה מקובץ ה-{file} שלה ומציגה אותה על המסך.",
      starts: "מפעילה את {repo} מקובץ ה-{file} שלה.",
      talks: "מתקשרת עם {systems} עבור שאר החלקים של {repo}.",
      talksAbout: "מתקשרת עם {systems} לצורך עבודה עם: {terms}.",
      handles: "אחראית על: {terms}.",
      holdsCode: "מכילה קוד: {word}.",
      supports: "תומכת בשאר החלקים של {repo}.",
      showsObjects: "מציגה את {objects}.",
      looksAfter: "אחראית על {objects}.",
      foundation: "קוד ששאר החלקים של {repo} נשענים עליו.",
      orchestrates: "מריצה את העבודה המרכזית של {repo} ומתאמת בין שאר החלקים.",
      compoundName: "{head} {modifier}"
    },
    stages: {
      blueprints: {
        presentation: {
          subtitle: "ממשק משתמש ותצוגות אינטראקטיביות",
          trigger: "קולט ניווט, סינון ובדיקה אינטראקטיבית בכל סביבת העבודה החזותית",
          outcome: "מתרגם את מה שהמשתמשים מבקשים לעדכוני state חיים ולבקשות ל-backend"
        },
        api: {
          subtitle: "קבלת בקשות ונקודות כניסה",
          trigger: "מקבל בקשות נכנסות מלקוחות, מהרצות בשורת הפקודה ומסוכנים מחוברים",
          outcome: "מאמת פרמטרים ומנתב פקודות לתהליכי הליבה של האפליקציה"
        },
        application: {
          subtitle: "תהליכי ליבה ותזמור",
          trigger: "מתאם את התהליכים העסקיים ואת תהליכי הניתוח העיקריים מקצה לקצה",
          outcome: "אוכף חוקים, ממיר נתונים ומתזמר את השירותים שבהמשך"
        },
        domain: {
          subtitle: "חוקי דומיין וחוזי שירות",
          trigger: "מרכז את ישויות הדומיין, את המדיניות של הספקים ואת האינווריאנטים העסקיים",
          outcome: "שומר על חוקי הליבה עקביים ובלי תלות בפרטי התקשורת החיצונית"
        },
        infrastructure: {
          subtitle: "שמירת נתונים ומתאמי מערכת",
          trigger: "מבצע שמירת נתונים, שאילתות repository ופעולות מערכת ברמה נמוכה",
          outcome: "מגשר בין פעולות הדומיין הפנימיות לבין מתאמי האחסון וסביבת הריצה"
        },
        shared: {
          subtitle: "סכמות וכלים משותפים",
          trigger: "מגדיר מודלי נתונים משותפים וחוזים שחוצים את המערכת",
          outcome: "מבטיח תקשורת type-safe בין כל שכבות המערכת"
        },
        external: {
          subtitle: "שירותים חיצוניים וגבולות סביבת הריצה",
          trigger: "משתלב עם APIs ברשת, עם מסדי נתונים ועם סביבות ריצה חיצוניות",
          outcome: "משלים את ה-I/O מקצה לקצה מול מערכות חיצוניות"
        }
      },
      description: "{trigger}, עם דגש על {themes}. {outcome}.",
      descriptionPlain: "{trigger}. {outcome}.",
      externalDescription:
        "מחבר את האפליקציה אל {systems}, ומטפל בבקשות רשת חיצוניות, באחסון ובפעולות של סביבת הריצה.",
      titles: {
        externalOne: "הגבול מול {name}",
        externalMany: "מערכות {names}",
        externalDefault: "מערכות ושירותים חיצוניים",
        presentation: "החוויה החזותית של {concept}",
        presentationDefault: "סביבת עבודה חזותית אינטראקטיבית",
        api: "נקודות כניסה לבקשות {concept}",
        apiDefault: "נקודות כניסה לבקשות ולמארחים",
        application: "צינור התהליכים של {concept}",
        applicationDefault: "תזמור תהליכי הליבה",
        domain: "לוגיקת הדומיין של {concept}",
        domainDefault: "חוקי הדומיין והספקים המרכזיים",
        infrastructure: "מתאמי הנתונים והמערכת של {concept}",
        infrastructureDefault: "שמירת נתונים ומתאמי מערכת",
        shared: "חוזים וסכמות משותפים",
        default: "שלב בזרימת המערכת"
      },
      themes: {
        graphVisualization: "הצגה אינטראקטיבית של הגרף",
        inspectionControls: "כלי בדיקה וסקירה לפי הקשר",
        providerConfiguration: "הגדרת ספקים ובדיקות תקינות",
        httpStreaming: "שרת HTTP מקומי והזרמת אירועים חיה",
        mcpTools: "כלים לסוכנים ב-Model Context Protocol",
        hostIntegration: "שילוב עם שורת הפקודה ועם ה-IDE",
        targetResolution: "זיהוי repository, branch ו-pull request",
        codeAnalysis: "ניתוח מבנה הקוד בכמה שפות וניתוח diff סמנטי",
        hotspotDetection: "איתור יזום של נקודות חמות בארכיטקטורה",
        aiAutomation: "תשובות AI לשאלות ו-pull requests מ-worktree מבודד",
        forgeIntegration: "שילוב pull requests של GitHub ו-Azure DevOps",
        riskValidation: "בדיקות הונאה וסיכון בזמן אמת",
        payments: "checkout ועיבוד תשלומים",
        orders: "מחזור החיים של הזמנות וחישוב חשבוניות",
        ledger: "שמירה עמידה של ה-ledger במסד הנתונים",
        gitInspection: "קריאת אובייקטים ו-diff מ-Git בלי לשנות דבר"
      },
      defaultStems: {
        request: "API",
        core: "הליבה",
        domain: "הדומיין",
        storage: "האחסון"
      },
      subFlows: {
        visualCanvas: {
          title: "קנבס אינטראקטיבי של זרימות וגרף",
          role: "רינדור מרחבי וזום סמנטי",
          description:
            "מחשב פריסות בלי חפיפות, מנתב את חיצי הזרימה ומציג כרטיסים אינטראקטיביים בכל רמות הזום."
        },
        controlsDrawers: {
          title: "פאנלים לניווט, בדיקה וסקירה",
          role: "סרגל צד, שאלות ובקרת שינויים",
          description:
            "מאפשר להחליף יעד, לשאול שאלות עומק על הארכיטקטורה, לסקור הצעות לשיפור ולנהל שינויים שממתינים לסוכן."
        },
        clientState: {
          title: "מצב סביבת העבודה וסנכרון אירועים חי",
          role: "מעטפת האפליקציה וסנכרון מול השרת",
          description:
            "מתאם את ה-state של האפליקציה, את העדפות התצוגה, את קריאות ה-API ואת הסנכרון החי ב-Server-Sent Events."
        },
        httpSse: {
          title: "HTTP API וזרם אירועים חי",
          role: "נקודות קצה REST ושידור SSE",
          description:
            "מגיש את ממשק ה-web, מטפל בבקשות API של יעדים וסקירות, ומזרים ללקוחות עדכוני גרף בזמן אמת."
        },
        hostEntrypoints: {
          title: "נקודות כניסה מ-CLI, מ-Copilot Canvas ומ-MCP",
          role: "גשרים למפתחים ולסוכנים",
          description:
            "מחבר את המנוע החי להרצות משורת הפקודה, לקנבסים בפאנל הצד של GitHub Copilot ולסוכני קוד ב-MCP."
        },
        apiStem: {
          title: "טיפול בבקשות {stem}",
          role: "אימות בקשות וניתובן",
          description:
            "מקבל בקשות {stemLower} נכנסות, מאמת את הקלט ומעביר את הביצוע לשירותי האפליקציה."
        },
        codeDiffAnalysis: {
          title: "ניתוח מבנה הקוד וה-diff ב-Git",
          role: "חילוץ AST ורדיוס השפעה",
          description:
            "מחלץ מחלקות, ממשקים וקשרי קריאה בכמה שפות, וממפה את הקוד שנוסף, שונה או הוסר."
        },
        targetResolution: {
          title: "זיהוי repository, branch ו-PR",
          role: "טעינת refs בלי לשנות דבר",
          description:
            "מזהה checkouts מקומיים, השוואות בין branches ו-pull requests מרוחקים ב-GitHub או ב-Azure DevOps, בלי לשנות את קבצי העבודה."
        },
        agentExecution: {
          title: "תובנות AI ואוטומציית PR מ-worktree",
          role: "תשובות מבוססות קוד ועריכות אוטונומיות",
          description:
            "עונה על שאלות עומק בארכיטקטורה ומחיל שינויי קוד שממתינים בתור בתוך worktrees מבודדים של Git, כדי לפתוח pull requests."
        },
        flowSynthesis: {
          title: "זרימות המערכת ונקודות חמות",
          role: "בניית זרימות ובדיקות איכות",
          description:
            "בונה את זרימות המערכת מקצה לקצה, מאתר נקודות חמות לשיפור הארכיטקטורה ומתאם רענון חי של סביבת העבודה."
        },
        riskValidation: {
          title: "בדיקות סיכון ומדיניות",
          role: "בדיקות בטיחות לפני ביצוע",
          description:
            "בודק חוקים עסקיים ואותות סיכון בזמן אמת, לפני שהוא מאפשר לשנות state בהמשך הדרך."
        },
        appStem: {
          title: "תיאום התהליכים של {stem}",
          role: "תזמור תהליכים עסקיים",
          description: "מתזמר את פעולות {stemLower} מול מדיניות הדומיין וגבולות השמירה."
        },
        forgeClients: {
          title: "לקוחות GitHub ו-Azure DevOps",
          role: "הזדהות מול כמה forges ופעולות PR",
          description:
            "מזדהה עם tokens מהסביבה או עם פרטי הגישה של Git, כדי לקרוא וליצור pull requests ב-GitHub וב-Azure DevOps."
        },
        aiSettings: {
          title: "ספקי AI מתחלפים והגדרות",
          role: "ניתוב מודלים והגדרות",
          description:
            "מנהל backends מתחלפים של AI, הגדרות מקומיות מוצפנות ותוכניות עריכה מובנות לכמה קבצים."
        },
        domainStem: {
          title: "חוקי הדומיין של {stem}",
          role: "ישויות וחוזים מרכזיים",
          description: "מגדיר את חוקי הדומיין, החישובים וחוזי השירות המשותפים של {stemLower}."
        },
        gitVcs: {
          title: "קריאת אובייקטים ו-diff מ-Git",
          role: "מתאם לניהול גרסאות",
          description:
            "קורא עצי קוד ישירות מ-commits, מ-branches ומ-refs של pull requests ב-Git, ומפרק unified diffs."
        },
        infraStem: {
          title: "שמירה ושערים של {stem}",
          role: "מתאם Repository ואחסון",
          description: "שומר ושולף רשומות של {stemLower} ממסדי הנתונים וממערכות האחסון שמתחת."
        },
        external: {
          role: "גבול מול מערכת חיצונית",
          description: "גבול האינטגרציה החיצונית לפעולות של {nameLower}."
        }
      },
      edges: {
        directBypass: "עקיפה ישירה",
        externalIo: "I/O חיצוני",
        serviceCall: "קריאה לשירות",
        invokes: "מפעיל",
        flowsTo: "ממשיך אל"
      }
    },
    structure: {
      roles: {
        trigger: {
          http_route: "נקודת כניסה ל-HTTP",
          cli_command: "נקודת כניסה משורת הפקודה",
          mcp_tool: "נקודת כניסה לכלי סוכן",
          ui_action: "נקודת כניסה מהמסך",
          event_consumer: "מטפל באירועים",
          scheduled_job: "משימה מתוזמנת",
          orchestrator: "מתאם תהליך"
        },
        layer: {
          presentation: "רכיב מסך",
          api: "מטפל בבקשות",
          application: "מתאם תהליך",
          domain: "חוקים עסקיים",
          infrastructure: "מתאם תשתית",
          shared: "טיפוסים וכלים משותפים",
          external: "מערכת חיצונית"
        },
        contract: "חוזה",
        dataStore: "מאגר נתונים",
        dataShape: "מבנה נתונים",
        ioAdapter: "מתאם I/O",
        buildingBlock: "אבן בניין"
      },
      purposes: {
        trigger: {
          http_route: "נקודת הכניסה לבקשות HTTP: מקבלת כל בקשה ומעבירה אותה לקוד שעושה את העבודה.",
          cli_command: "נקודת הכניסה להרצות משורת הפקודה: קוראת מה התבקש ומתחילה את העבודה.",
          mcp_tool:
            "נקודת הכניסה לקריאות של סוכני AI לכלים: מקבלת כל קריאה ומעבירה אותה לקוד שעונה עליה.",
          ui_action: "נקודת הכניסה למה שעושים על המסך.",
          event_consumer: "אוסף אירועים או הודעות נכנסים ומעבד אותם.",
          scheduled_job: "רץ לפי תזמון, בלי שמישהו יבקש.",
          orchestrator: "מתאם תהליך שחלקים אחרים במערכת מתחילים."
        },
        contract: "חוזה שהמימושים מקיימים, כך שהקוראים תלויים במבנה שלו ולא במימוש מסוים.",
        dataShape: "מבנה נתונים שעובר בין חלקי המערכת.",
        layer: {
          presentation: "חלק מממשק המשתמש.",
          api: "מקבל בקשות מבחוץ ומעביר אותן לקוד שעושה את העבודה.",
          application: "מתאם עבודה בין חלקים אחרים בקוד.",
          domain: "מחזיק לוגיקה שחלקים אחרים בקוד תלויים בה.",
          infrastructure: "תשתית בסיסית שחלקים אחרים נשענים עליה.",
          shared: "טיפוסים וכלי עזר שמשותפים לכמה מודולים.",
          external: "מערכת מחוץ לבסיס הקוד, שהקוד מתקשר איתה."
        },
        infrastructureIo: "קורא וכותב למערכות מחוץ לקוד, כמו קבצים, Git או שירותים מרוחקים.",
        buildingBlock: "אבן בניין שחלקים אחרים בקוד משתמשים בה."
      }
    },
    journeys: {
      theApp: "האפליקציה",
      executeMethod: "הרצת {name}",
      titles: {
        http: "שימוש ב-{product} דרך HTTP",
        cli: "שימוש ב-{product} מהטרמינל",
        mcp: "סוכני AI עובדים עם {product}",
        mcpVia: "סוכני AI עובדים עם {product} דרך {channel}",
        event: "עיבוד {subject} ברקע",
        scheduled: "הרצה מתוזמנת של {subject}",
        ui: "שימוש ב-{product} על המסך",
        core: "הרצת עבודת הליבה של {subject}",
        persistTail: "שמירת {noun} ב-SQL",
        stateNoun: "המצב של {subject}",
        orderLedgerState: "מצב ההזמנות וה-ledger"
      },
      habits: {
        bypass: "כותב ישירות לאחסון, ומדלג על השכבה שבדרך כלל נמצאת באמצע.",
        retry: "מנסה שוב קריאות שנכשלו, במקום לוותר מיד.",
        guard: "עוצר מוקדם כשהקלט לא שמיש.",
        tryCatch: "תופס כשלים, כך ששגיאה אחת לא עוצרת את כל הריצה."
      },
      steps: {
        removed: "השלב הזה היה חלק מהזרימה; השינוי הזה מסיר אותו.",
        endsReaching: "הזרימה מסתיימת כאן, כשהיא מגיעה אל {systems}.",
        startsHere: "הזרימה מתחילה כאן.",
        worksWith: "עובד מול {systems}."
      },
      triggers: {
        ui_action: "מתחילה כשלוחצים או מקלידים באפליקציה.",
        http_route: "מתחילה כשמגיעה בקשה ב-HTTP.",
        cli_command: "מתחילה כשמריצים פקודה בטרמינל.",
        mcp_tool: "מתחילה כשסוכן AI קורא לאחד הכלים שלה.",
        event_consumer: "מתחילה כשמגיעה עבודה חדשה ברקע.",
        scheduled_job: "מתחילה לפי תזמון, בלי שמישהו יבקש.",
        orchestrator: "מתחילה כשחלק אחר באפליקציה מבקש את העבודה הזו."
      },
      startsAtRoute: "מתחילה כשמגיעה בקשה ל-{route}.",
      outcomes: {
        ui_action: "המסך מתעדכן ומציג את התוצאה.",
        http_route: "מי שקרא מקבל את התשובה בחזרה.",
        cli_command: "התוצאה מוצגת בטרמינל או בדפדפן.",
        mcp_tool: "הסוכן מקבל את התשובה וממשיך לעבוד איתה.",
        event_consumer: "התוצאה חוזרת לחלק ששלח את העבודה.",
        scheduled_job: "העבודה מסתיימת ונשמרת להמשך.",
        orchestrator: "התוצאה חוזרת לחלק שביקש אותה."
      },
      alongTheWay: "בדרך היא {effects}.",
      effects: {
        filesystem: "קוראת ושומרת קבצים במחשב הזה",
        "git-vcs": "קוראת את היסטוריית ה-Git",
        github: "מתקשרת עם GitHub",
        "azure-devops": "מתקשרת עם Azure DevOps",
        "ai-provider": "פונה למודל AI",
        "http-api": "קוראת לשירותי web",
        "sql-database": "קוראת וכותבת למסד הנתונים",
        "cosmos-nosql": "קוראת וכותבת למאגר המסמכים",
        "redis-cache": "משתמשת ב-cache מהיר",
        "blob-storage": "שומרת ושולפת קבצים מאחסון בענן",
        "service-bus": "שולחת ומקבלת הודעות בתור",
        "azure-eventhub": "מזרימה אירועים",
        kusto: "מריצה שאילתות על מאגר האנליטיקה",
        "key-vault": "שולפת סודות"
      },
      unreached: {
        noCallers: "אין לו אף קורא ואף import מאף מודול ב-repository",
        referencedOnly: "מוזכר רק בקוד שלא מגיעים אליו ({callers}) — אין אליו אף מסלול מנקודת כניסה"
      }
    },
    changes: {
      retiredStep: "שלב ישן שהשינוי הזה מסיר",
      newStep: "שלב חדש ({title}): {purpose}",
      addsToHandle: "הוספת {title} לטיפול ב-{what}",
      updatesHow: "עדכון האופן שבו {title} מטפל ב-{methods}",
      refines: "שיפור הטיפול בבקשות ובנתונים בתוך {title}",
      introduces: "הוספת {steps}",
      introducesTo: "הוספת {steps} לטובת {methods}",
      bypassFromTo: "הוספת קריאה ישירה מ-{source} אל {target}, שעוקפת את השכבה שביניהם",
      retires: "הסרת {steps}",
      retiresAfter: "{summary}; הסרת {steps}",
      clauses: {
        bypassCall: "הוספת קריאה ישירה שעוקפת שכבה אל {targets}",
        connectsTo: "חיבור אל {targets}",
        adds: "הוספת {items}",
        removes: "הסרת {items}",
        safetyCheck: "הוספת בדיקת בטיחות ({rule})",
        callsDirectly: "קריאה ישירה אל {targets}, מעבר לגבולות השכבות",
        nowConnectsTo: "חיבור חדש אל {targets}",
        addsSupport: "הוספת תמיכה ב-{actions}",
        handlesRoutes: "הוספת טיפול ב-{routes}",
        reportsError: "החזרת השגיאה \"{message}\" כשהבדיקה נכשלת",
        updatesControls: "עדכון הפקדים של \"{label}\" בממשק",
        updatesStatus: "עדכון הטיפול בתשובות HTTP {codes}",
        readsSettings: "קריאת ההגדרות {keys}",
        tracks: "מעקב אחרי {fields}",
        updates: "עדכון {actions}",
        retiresCalls: "הסרת הקריאות אל {targets}"
      },
      decisions: {
        guard: "בדיקות תקינות לקלט",
        retry: "ניסיונות חוזרים אוטומטיים",
        errors: "טיפול בשגיאות",
        branch: "חוקי ניתוב מותנים",
        loop: "עיבוד באצוות בלולאה"
      },
      node: {
        addsView: "הוספת המסך {title}{details}.",
        viewFor: " עבור {labels}",
        viewTo: " שמאפשר {actions}",
        viewSendsTo: " ושולח פעולות אל {targets}",
        addsRoute: "הוספת {title} לטיפול בבקשות {route}{details}.",
        incomingHttp: "HTTP נכנסות",
        routeTo: " כדי לבצע {actions}",
        routeThrough: " דרך {targets}",
        introducesActions: "הוספת {title} כדי לבצע {actions}{details}.",
        using: " בעזרת {targets}",
        enforcing: " תוך אכיפת {rules}",
        introducesContract: "הוספת חוזה הנתונים {title}, שעוקב אחרי {fields}.",
        introducesConnecting: "הוספת {title}, שמחבר שלבים בתהליך עם {targets}.",
        introducesHandling: "הוספת {title} לטיפול בפעולות {what} בתהליך.",
        removesSoNoLonger: "הסרת {title}, כך ש-{callers} כבר לא מריץ את {actions}.",
        removesDisconnects: "הסרת {title} וניתוקו מ-{callers}.",
        removesRetires: "הסרת {title} יחד עם הלוגיקה של {actions}.",
        removes: "הסרת {title} מהתהליך הפעיל של המערכת.",
        updatesLogic: "עדכון הלוגיקה של {title} עבור {action}.",
        externalBoundary: "גבול אינטגרציה חיצוני שמחבר את המערכת אל {system}."
      },
      rationale: {
        retired: "הסרת קוד ישן שלא בשימוש, כדי שכל הקוראים יעברו במסלול פעיל אחד וברור.",
        resilience: "כדי שתקלות זמניות ברשת או בשירות לא יפילו את הבקשה.",
        validation: "כדי לתפוס קלט לא תקין או מסוכן מוקדם, לפני שה-state משתנה בהמשך.",
        external: "כדי לחבר את השלב הזה לאחסון חיצוני או ל-APIs שהפיצ'ר צריך.",
        screen: "כדי לתת תמונה ברורה יותר ושליטה ישירה מתוך המסך.",
        general: "כדי לתמוך בהתנהגות המעודכנת מקצה לקצה ב-branch הזה."
      }
    },
    improvements: {
      layerName: "שכבת {layer}",
      directCall: "קריאה ישירה",
      bypass: {
        title: "ניתוק הגישה הישירה של {source} אל {target}",
        whatToChange:
          "להעביר את {source} ({sourceLayer}) דרך שירות אפליקציה או ממשק, במקום לקרוא ל-{target} ({targetLayer}) ישירות דרך {via}.",
        whyItMatters:
          "צימוד ישיר בין נקודת כניסה לתשתית עוקף את הבדיקות של הדומיין, משכפל חוקי תזמור בין נקודות הכניסה ומקשה על בדיקות יחידה."
      },
      cycle: {
        title: "שבירת התלות המעגלית בין {first} ל-{second}",
        whatToChange:
          "לחלץ את החוזה או את ה-callback ש-{first} ו-{second} חולקים לממשק ייעודי או ל-domain event, כך שהתלות תזרום לכיוון אחד בלבד.",
        whyItMatters:
          "תלות הדדית גורמת לכל עריכה, גם בעזרת AI, להתגלגל לשני הצדדים, מסבכת את סדר האתחול ומונעת בדיקה מבודדת של כל מודול."
      },
      io: {
        title: "הגנה על גבול ה-I/O החיצוני ב-{name}",
        whatToChange:
          "להוסיף טיפול מובנה בשגיאות, תמיכה ב-timeout ובביטול, והקשר ברור לכשלים סביב הקריאות ל-{system}.",
        whatToChangeInMethod:
          "להוסיף טיפול מובנה בשגיאות, תמיכה ב-timeout ובביטול, והקשר ברור לכשלים סביב הקריאות ל-{system} ב-{method}().",
        whyItMatters:
          "כשגבול I/O חיצוני לא מוגן, חריגות גולמיות של רשת, CLI או אחסון עולות במעלה מחסנית הקריאות בלי שום הקשר לאבחון."
      },
      complexity: {
        title: "פיצול תחומי האחריות בנקודה החמה {name}",
        lines: plural({ one: "שורה אחת", two: "שתי שורות", other: "{count} שורות" }),
        methods: plural({ one: "מתודה אחת", two: "שתי מתודות", other: "{count} מתודות" }),
        dependencies: plural({
          one: "תלות יוצאת אחת",
          two: "שתי תלויות יוצאות",
          other: "{count} תלויות יוצאות"
        }),
        whatToChange: "לחלץ מ-{name} ({stats}) תחומי אחריות מגובשים למודולים ממוקדים שעובדים יחד.",
        whyItMatters:
          "ריכוז של יותר מדי תחומי אחריות ברכיב אחד מגדיל את הסיכוי לקונפליקטים ב-merge, את העומס ב-code review ואת רדיוס ההשפעה של כל שינוי."
      },
      tests: {
        title: "הוספת בדיקות התנהגות ל-{names} ששונו",
        whatToChange:
          "לכתוב בדיקות אוטומטיות ממוקדות לתרחישים העיקריים ולמקרי הקצה של כשל ב-{names}.",
        whyItMatters:
          "חוזים התנהגותיים אוטומטיים תופסים רגרסיות מיד, כשסוכני קוד מבוססי AI עובדים על הרכיבים האלה."
      }
    },
    ask: {
      steps: "שלבים ({count})",
      codeEvidence: "ראיות מהקוד",
      calls: "קריאות",
      callsLayer: "קוראת אל {name}: {why}",
      calledByLayer: "נקראת על ידי {name}: {why}",
      modules: plural({ one: "יש בה מודול אחד.", two: "יש בה שני מודולים.", other: "יש בה {count} מודולים." }),
      systemOverview: "{repo} — סקירת המערכת",
      primaryFlows: "הזרימות העיקריות מקצה לקצה",
      keyComponents: "רכיבים מרכזיים ({count})",
      status: "סטטוס",
      diffImpact: "ההשפעה של ה-diff",
      diffImpactCounts: "+{added} נוספו, ~{modified} שונו, -{removed} הוסרו.",
      whatToChange: "מה לשנות",
      whyItMatters: "למה זה חשוב",
      affectedFiles: "קבצים מושפעים",
      flowConnection: "חיבור בזרימה",
      kind: "סוג",
      resolvedViaInterface: "דרך ממשק ה-DI {name}",
      callOrTrigger: "קריאה / טריגר",
      dependency: "תלות",
      diffStatus: "סטטוס ב-diff",
      source: "מקור",
      target: "יעד",
      layerName: "שכבת {layer}",
      location: "מיקום",
      inboundCallers: "קוראים נכנסים ({count})",
      topLevelEntrypoint: "נקודת כניסה ברמה העליונה",
      outboundDependencies: "תלויות יוצאות ({count})",
      noneLeaf: "אין (רכיב עלה)",
      methods: "מתודות ({count})",
      structuralContext: "ההקשר המבני של {id} ב-{repo}, לפי MoleCode."
    },
    decisions: {
      guardEmptySubject: "עוצר מוקדם כש-{subject} ריק או לא תקין",
      guardEmpty: "עוצר מוקדם כשהקלט ריק או לא תקין",
      guardAuth: "עוצר מוקדם כשאין הרשאה או הזדהות",
      guardRangeSubject: "עוצר מוקדם כש-{subject} מחוץ לטווח",
      guardRange: "עוצר מוקדם כשקלט מספרי מחוץ לטווח",
      guardRejectsSubject: "דוחה את הביצוע מוקדם כשהבדיקה של {subject} נכשלת",
      guardRejects: "דוחה את הביצוע מוקדם כשבדיקת תנאי מקדים נכשלת",
      guardReturnsSubject: "חוזר מוקדם כשהתנאי המקדים של {subject} לא מתקיים",
      guardState: "עוצר מוקדם כשהמצב לא תקין",
      retryRate: "מנסה שוב כשהשירות שמעליו מגביל קצב",
      retryBackoff: "מנסה שוב אחרי כשל זמני, עם המתנה שגדלה בכל ניסיון",
      retryTransient: "מנסה שוב אחרי כשל זמני, במספר ניסיונות מוגבל",
      branchSwitchSubject: "מנתב את התהליך לפי הערכים השונים של {subject}",
      branchSwitch: "מנתב את התהליך בין כמה מקרים נפרדים",
      branchValidation: "מתפצל כשתנאי של הונאה או של בדיקת תקינות מתקיים",
      branchRoute: "מנתב בקשה נכנסת לפי הנתיב או לפי ה-HTTP verb",
      branchCache: "מתפצל לפי האם יש מצב שמור ב-cache",
      branchStatus: "מתפצל לפי הסטטוס או התוצאה של הפעולה",
      branchWhenSubject: "מתפצל כשהתנאי על {subject} מתקיים",
      branchWhen: "מתפצל כשתנאי בזמן ריצה מתקיים",
      loopWhileSubject: "חוזר על העיבוד כל עוד התנאי על {subject} מתקיים",
      loopWhile: "חוזר על העיבוד כל עוד תנאי ההמשך מתקיים",
      loopEachSubject: "עובר על כל פריט ב-{subject}",
      loopEach: "עובר על הפריטים באוסף אחד אחרי השני",
      tryDatabase: "עוטף את הביצוע בטיפול בשגיאות של פעולות על מסד הנתונים",
      tryNetwork: "עוטף את הביצוע בטיפול בשגיאות של קריאות רשת חיצוניות",
      tryAny: "עוטף את הביצוע בטיפול בשגיאות",
      throwValidationSubject: "זורק שגיאת ולידציה כש-{subject} לא תקין",
      throwValidation: "זורק שגיאת ולידציה כשהקלט מפר את חוקי הדומיין",
      throwAuth: "זורק שגיאת הרשאה כשלקורא אין את הגישה הנדרשת",
      throwNotFound: "זורק שגיאת not found כשהרשומה המבוקשת חסרה",
      throwFailureSubject: "זורק שגיאה מפורשת כשהפעולה על {subject} לא יכולה להסתיים",
      throwFailure: "זורק שגיאה מפורשת כדי לעצור ביצוע לא תקין"
    },
    triggerLabels: {
      userAction: "פעולת משתמש · ממשק אינטראקטיבי",
      mcpTool: "MCP · בקשה לכלי של סוכן",
      cli: "CLI · הרצת פקודה",
      httpServerSse: "שרת HTTP · API מקומי ו-SSE",
      httpServer: "שרת HTTP · מארח API",
      httpApiSubject: "HTTP API · בקשות {subject}",
      httpApi: "HTTP API · טיפול בבקשות",
      eventSubject: "זרם אירועים · צרכן {subject}",
      event: "זרם אירועים · צרכן הודעות",
      scheduledSubject: "משימה מתוזמנת · {subject}",
      scheduled: "משימה מתוזמנת · משימה מחזורית",
      copilotExtension: "Copilot Extension · קנבס וכלים",
      coreWorkflow: "תהליך ליבה · תזמור",
      bootstrapUi: "אתחול האפליקציה · כניסה מה-UI",
      bootstrap: "אתחול האפליקציה · כניסה",
      inferredSubject: "כניסה משוערת · {subject}",
      inferred: "כניסה משוערת · שורש המודול"
    },
    workflowStep: "שלב בתהליך",
    edges: {
      layerBypass: "עקיפת שכבה ישירה",
      implements: "מממש חוזה",
      userAction: "פעולת משתמש",
      dispatches: "מפעיל תהליך",
      domainRules: "מחיל חוקי דומיין",
      persists: "שומר רשומות",
      delegates: "מעביר את הזרימה",
      httpRequest: "בקשת HTTP API",
      external: {
        "azure-eventhub": "זרם אירועים",
        "service-bus": "הודעה בתור",
        "blob-storage": "I/O מול blob storage",
        "sql-database": "קריאה וכתיבה ב-SQL",
        kusto: "שאילתת אנליטיקה",
        "cosmos-nosql": "מאגר מסמכים",
        "redis-cache": "שליפה מה-cache",
        "key-vault": "שליפת סוד",
        "ai-provider": "הרצת מודל",
        github: "API של PR ו-repo",
        "azure-devops": "API של PR ו-repo",
        "git-vcs": "קריאת refs ב-Git",
        filesystem: "אחסון בדיסק",
        "http-api": "קריאה חיצונית"
      }
    },
    verbs: {
      load: "טוענת",
      save: "שומרת",
      read: "קוראת",
      write: "כותבת",
      parse: "מפרקת",
      build: "בונה",
      render: "מציגה",
      draw: "מציירת",
      fetch: "מביאה",
      send: "שולחת",
      resolve: "מאתרת",
      detect: "מזהה",
      compute: "מחשבת",
      create: "יוצרת",
      delete: "מוחקת",
      remove: "מסירה",
      update: "מעדכנת",
      edit: "עורכת",
      run: "מריצה",
      start: "מפעילה",
      stop: "עוצרת",
      validate: "מאמתת",
      check: "בודקת",
      format: "מעצבת",
      translate: "מתרגמת",
      list: "מפרטת",
      install: "מתקינה",
      uninstall: "מסירה",
      merge: "ממזגת",
      apply: "מחילה",
      normalize: "מנרמלת",
      analyze: "מנתחת",
      open: "פותחת",
      close: "סוגרת",
      watch: "מנטרת",
      sync: "מסנכרנת",
      stream: "מזרימה",
      serve: "מגישה",
      register: "רושמת",
      publish: "מפרסמת",
      complete: "משלימה",
      ask: "שואלת",
      tokenize: "מפרקת",
      highlight: "מדגישה",
      route: "מנתבת",
      test: "בודקת",
      mask: "מסתירה",
      invalidate: "מבטלת",
      collect: "אוספת",
      produce: "מפיקה",
      synthesize: "מרכיבה",
      summarize: "מסכמת",
      describe: "מתארת",
      generate: "מייצרת",
      execute: "מבצעת",
      extract: "מחלצת",
      find: "מוצאת",
      search: "מחפשת",
      select: "בוחרת",
      sort: "ממיינת",
      filter: "מסננת",
      group: "מקבצת",
      split: "מפצלת",
      convert: "ממירה",
      emit: "משדרת",
      enrich: "מעשירה",
      refine: "משפרת",
      trim: "מקצצת",
      place: "ממקמת",
      layout: "פורסת",
      scan: "סורקת",
      cache: "שומרת ב-cache",
      store: "מאחסנת",
      encode: "מקודדת",
      decode: "מפענחת",
      authenticate: "מאמתת",
      download: "מורידה",
      upload: "מעלה",
      import: "מייבאת",
      export: "מייצאת"
    },
    verbsTo: {
      connect: "מתחברת",
      subscribe: "נרשמת",
      listen: "מאזינה"
    },
    actions: {
      direct: "{verbs} את {object}",
      to: "{verbs} {objectTo}",
      thing: "{thing}",
      sentence: "{actions}."
    },
    nouns: {
      setting: { the: "ההגדרות של {repo}", to: "להגדרות של {repo}", of: "הגדרות", name: "הגדרות" },
      preference: { the: "ההעדפות של {repo}", to: "להעדפות של {repo}", of: "העדפות", name: "העדפות" },
      config: { the: "קובצי התצורה", to: "לקובצי התצורה", of: "תצורת", name: "קובצי תצורה" },
      configuration: { the: "התצורה", to: "לתצורה", of: "תצורת", name: "תצורה" },
      map: { the: "המפה", to: "למפה", of: "מפת", name: "מפה" },
      screen: { the: "המסך", to: "למסך", of: "מסך", name: "מסך" },
      file: { the: "הקבצים", to: "לקבצים", of: "קובץ", name: "קבצים" },
      account: { the: "החשבונות", to: "לחשבונות", of: "חשבון", name: "חשבונות" },
      token: { the: "הטוקנים", to: "לטוקנים", of: "טוקן", name: "טוקנים" },
      credential: { the: "פרטי ההתחברות", to: "לפרטי ההתחברות", of: "פרטי התחברות", name: "פרטי התחברות" },
      password: { the: "הסיסמאות", to: "לסיסמאות", of: "סיסמת", name: "סיסמאות" },
      secret: { the: "הסודות", to: "לסודות", of: "סוד", name: "סודות" },
      permission: { the: "ההרשאות", to: "להרשאות", of: "הרשאת", name: "הרשאות" },
      cache: { the: "ה-cache", to: "ל-cache", of: "cache", name: "cache" },
      layout: { the: "הפריסה", to: "לפריסה", of: "פריסת", name: "פריסה" },
      journey: { the: "המסעות", to: "למסעות", of: "מסע", name: "מסעות" },
      flow: { the: "הזרימות", to: "לזרימות", of: "זרימת", name: "זרימות" },
      scenario: { the: "התרחישים", to: "לתרחישים", of: "תרחיש", name: "תרחישים" },
      translator: { the: "התרגומים", to: "לתרגומים", of: "תרגום", name: "תרגומים" },
      translation: { the: "התרגומים", to: "לתרגומים", of: "תרגום", name: "תרגומים" },
      language: { the: "השפה", to: "לשפה", of: "שפת", name: "שפה" },
      text: { the: "הטקסט", to: "לטקסט", of: "טקסט", name: "טקסט" },
      code: { the: "הקוד", to: "לקוד", of: "קוד", name: "קוד" },
      repository: { the: "ה-repository", to: "ל-repository", of: "repository", name: "repository" },
      repo: { the: "ה-repository", to: "ל-repository", of: "repository", name: "repository" },
      branch: { the: "ה-branches", to: "ל-branches", of: "branches", name: "branches" },
      commit: { the: "ה-commits", to: "ל-commits", of: "commits", name: "commits" },
      "pull request": { the: "ה-pull requests", to: "ל-pull requests", of: "pull requests", name: "pull requests" },
      diff: { the: "ה-diff", to: "ל-diff", of: "diff", name: "diff" },
      change: { the: "השינויים", to: "לשינויים", of: "שינוי", name: "שינויים" },
      snapshot: { the: "ה-snapshot", to: "ל-snapshot", of: "snapshot", name: "snapshot" },
      architecture: { the: "הארכיטקטורה", to: "לארכיטקטורה", of: "ארכיטקטורת", name: "ארכיטקטורה" },
      layer: { the: "השכבות", to: "לשכבות", of: "שכבת", name: "שכבות" },
      engine: { the: "המנוע", to: "למנוע", of: "מנוע", name: "מנוע" },
      server: { the: "השרת", to: "לשרת", of: "שרת", name: "שרת" },
      client: { the: "הלקוחות", to: "ללקוחות", of: "לקוח", name: "לקוחות" },
      tool: { the: "הכלים", to: "לכלים", of: "כלי", name: "כלים" },
      integration: { the: "האינטגרציות", to: "לאינטגרציות", of: "אינטגרציית", name: "אינטגרציות" },
      provider: { the: "הספקים", to: "לספקים", of: "ספק", name: "ספקים" },
      model: { the: "המודלים", to: "למודלים", of: "מודל", name: "מודלים" },
      prompt: { the: "הפרומפטים", to: "לפרומפטים", of: "פרומפט", name: "פרומפטים" },
      connection: { the: "החיבורים", to: "לחיבורים", of: "חיבור", name: "חיבורים" },
      session: { the: "הסשנים", to: "לסשנים", of: "סשן", name: "סשנים" },
      user: { the: "המשתמשים", to: "למשתמשים", of: "משתמש", name: "משתמשים" },
      event: { the: "האירועים", to: "לאירועים", of: "אירוע", name: "אירועים" },
      message: { the: "ההודעות", to: "להודעות", of: "הודעת", name: "הודעות" },
      notification: { the: "ההתראות", to: "להתראות", of: "התראת", name: "התראות" },
      test: { the: "הבדיקות", to: "לבדיקות", of: "בדיקת", name: "בדיקות" },
      log: { the: "הלוגים", to: "ללוגים", of: "לוג", name: "לוגים" },
      report: { the: "הדוחות", to: "לדוחות", of: "דוח", name: "דוחות" },
      worker: { the: "ה-workers", to: "ל-workers", of: "workers", name: "workers" },
      parser: { the: "ה-parser", to: "ל-parser", of: "parser", name: "parser" },
      analysis: { the: "הניתוח", to: "לניתוח", of: "ניתוח", name: "ניתוח" },
      graph: { the: "הגרף", to: "לגרף", of: "גרף", name: "גרף" },
      card: { the: "הכרטיסים", to: "לכרטיסים", of: "כרטיס", name: "כרטיסים" },
      panel: { the: "הפאנלים", to: "לפאנלים", of: "פאנל", name: "פאנלים" },
      sheet: { the: "הגיליונות", to: "לגיליונות", of: "גיליון", name: "גיליונות" },
      canvas: { the: "הקנבס", to: "לקנבס", of: "קנבס", name: "קנבס" },
      theme: { the: "ערכת הנושא", to: "לערכת הנושא", of: "ערכת נושא", name: "ערכת נושא" },
      icon: { the: "האייקונים", to: "לאייקונים", of: "אייקון", name: "אייקונים" },
      camera: { the: "המצלמה", to: "למצלמה", of: "מצלמת", name: "מצלמה" },
      menu: { the: "התפריטים", to: "לתפריטים", of: "תפריט", name: "תפריטים" },
      button: { the: "הכפתורים", to: "לכפתורים", of: "כפתור", name: "כפתורים" },
      window: { the: "החלונות", to: "לחלונות", of: "חלון", name: "חלונות" },
      dialog: { the: "הדיאלוגים", to: "לדיאלוגים", of: "דיאלוג", name: "דיאלוגים" },
      popup: { the: "החלונות הקופצים", to: "לחלונות הקופצים", of: "חלונות קופצים", name: "חלונות קופצים" },
      command: { the: "הפקודות", to: "לפקודות", of: "פקודת", name: "פקודות" },
      request: { the: "הבקשות", to: "לבקשות", of: "בקשת", name: "בקשות" },
      response: { the: "התשובות", to: "לתשובות", of: "תשובת", name: "תשובות" },
      query: { the: "השאילתות", to: "לשאילתות", of: "שאילתת", name: "שאילתות" },
      question: { the: "השאלות", to: "לשאלות", of: "שאלת", name: "שאלות" },
      answer: { the: "התשובות", to: "לתשובות", of: "תשובת", name: "תשובות" },
      order: { the: "ההזמנות", to: "להזמנות", of: "הזמנת", name: "הזמנות" },
      payment: { the: "התשלומים", to: "לתשלומים", of: "תשלום", name: "תשלומים" },
      invoice: { the: "החשבוניות", to: "לחשבוניות", of: "חשבונית", name: "חשבוניות" },
      customer: { the: "הלקוחות", to: "ללקוחות", of: "לקוח", name: "לקוחות" },
      product: { the: "המוצרים", to: "למוצרים", of: "מוצר", name: "מוצרים" },
      task: { the: "המשימות", to: "למשימות", of: "משימת", name: "משימות" },
      job: { the: "המשימות", to: "למשימות", of: "משימת", name: "משימות" },
      queue: { the: "התור", to: "לתור", of: "תור", name: "תור" },
      plugin: { the: "התוספים", to: "לתוספים", of: "תוסף", name: "תוספים" },
      extension: { the: "ההרחבות", to: "להרחבות", of: "הרחבת", name: "הרחבות" },
      skill: { the: "ה-skills", to: "ל-skills", of: "skills", name: "skills" },
      agent: { the: "הסוכנים", to: "לסוכנים", of: "סוכן", name: "סוכנים" },
      operation: { the: "הפעולות", to: "לפעולות", of: "פעולת", name: "פעולות" },
      workflow: { the: "תהליכי העבודה", to: "לתהליכי העבודה", of: "תהליכי עבודה", name: "תהליכי עבודה" },
      process: { the: "התהליכים", to: "לתהליכים", of: "תהליך", name: "תהליכים" },
      state: { the: "ה-state", to: "ל-state", of: "state", name: "state" },
      database: { the: "מסד הנתונים", to: "למסד הנתונים", of: "מסד נתונים", name: "מסד נתונים" },
      record: { the: "הרשומות", to: "לרשומות", of: "רשומת", name: "רשומות" },
      schema: { the: "הסכמות", to: "לסכמות", of: "סכמת", name: "סכמות" },
      data: { the: "הנתונים", to: "לנתונים", of: "נתוני", name: "נתונים" },
      document: { the: "המסמכים", to: "למסמכים", of: "מסמך", name: "מסמכים" },
      page: { the: "הדפים", to: "לדפים", of: "דף", name: "דפים" },
      view: { the: "התצוגות", to: "לתצוגות", of: "תצוגת", name: "תצוגות" },
      component: { the: "הקומפוננטות", to: "לקומפוננטות", of: "קומפוננטת", name: "קומפוננטות" },
      module: { the: "המודולים", to: "למודולים", of: "מודול", name: "מודולים" },
      package: { the: "החבילות", to: "לחבילות", of: "חבילת", name: "חבילות" },
      dependency: { the: "התלויות", to: "לתלויות", of: "תלות", name: "תלויות" },
      subsystem: { the: "תתי-המערכות", to: "לתתי-המערכות", of: "תת-מערכת", name: "תתי-מערכות" },
      route: { the: "הנתיבים", to: "לנתיבים", of: "נתיב", name: "נתיבים" },
      path: { the: "הנתיבים", to: "לנתיבים", of: "נתיב", name: "נתיבים" },
      service: { the: "השירותים", to: "לשירותים", of: "שירות", name: "שירותים" },
      error: { the: "השגיאות", to: "לשגיאות", of: "שגיאת", name: "שגיאות" },
      template: { the: "התבניות", to: "לתבניות", of: "תבנית", name: "תבניות" },
      chart: { the: "התרשימים", to: "לתרשימים", of: "תרשים", name: "תרשימים" },
      table: { the: "הטבלאות", to: "לטבלאות", of: "טבלת", name: "טבלאות" },
      form: { the: "הטפסים", to: "לטפסים", of: "טופס", name: "טפסים" },
      result: { the: "התוצאות", to: "לתוצאות", of: "תוצאת", name: "תוצאות" },
      item: { the: "הפריטים", to: "לפריטים", of: "פריט", name: "פריטים" },
      insight: { the: "התובנות", to: "לתובנות", of: "תובנת", name: "תובנות" },
      improvement: { the: "ההצעות לשיפור", to: "להצעות לשיפור", of: "הצעות לשיפור", name: "הצעות לשיפור" },
      context: { the: "ההקשר", to: "להקשר", of: "הקשר", name: "הקשר" },
      summary: { the: "הסיכומים", to: "לסיכומים", of: "סיכום", name: "סיכומים" },
      concept: { the: "המושגים", to: "למושגים", of: "מושג", name: "מושגים" },
      image: { the: "התמונות", to: "לתמונות", of: "תמונת", name: "תמונות" },
      email: { the: "המיילים", to: "למיילים", of: "מייל", name: "מיילים" },
      input: { the: "הקלט", to: "לקלט", of: "קלט", name: "קלט" },
      output: { the: "הפלט", to: "לפלט", of: "פלט", name: "פלט" },
      navigation: { the: "הניווט", to: "לניווט", of: "ניווט", name: "ניווט" },
      navigator: { the: "הניווט", to: "לניווט", of: "ניווט", name: "ניווט" },
      search: { the: "החיפוש", to: "לחיפוש", of: "חיפוש", name: "חיפוש" },
      capability: { the: "היכולות", to: "ליכולות", of: "יכולת", name: "יכולות" },
      environment: { the: "הסביבה", to: "לסביבה", of: "סביבת", name: "סביבה" },
      target: { the: "היעדים", to: "ליעדים", of: "יעד", name: "יעדים" },
      line: { the: "השורות", to: "לשורות", of: "שורת", name: "שורות" }
    },
    externalSystemsTo: {
      "azure-eventhub": "ל-Event Hubs",
      "service-bus": "ל-Service Bus",
      "blob-storage": "ל-blob storage",
      "sql-database": "למסד הנתונים SQL",
      kusto: "ל-Kusto",
      "cosmos-nosql": "ל-Cosmos DB",
      "redis-cache": "ל-Redis",
      "key-vault": "ל-Key Vault",
      "ai-provider": "למודלי AI",
      github: "ל-GitHub",
      "azure-devops": "ל-Azure DevOps",
      "git-vcs": "ל-Git",
      filesystem: "לקבצים מקומיים",
      "http-api": "לשירותי web"
    },
    walkthrough: {
      questions: {
        ui_action: "מה האדם עושה במסך?",
        http_route: "מה הבקשה מבקשת?",
        cli_command: "איזו פקודה מריצים?",
        mcp_tool: "מה סוכן ה-AI מבקש?",
        event_consumer: "איזו עבודה מגיעה?",
        scheduled_job: "מה מחכה לטיפול כשהתזמון מופעל?",
        orchestrator: "מה מבקשים ממנו לעשות?"
      },
      examples: {
        ui_action: "פותח את {repo} ובוחר בדבר הראשון שעל המסך",
        http_route: "בקשה רגילה מהמסך של {repo}",
        cli_command: "הפקודה הראשית של {repo}, בתיקייה הזו",
        mcp_tool: "תראה לי איך {repo} בנוי",
        event_consumer: "עבודה חדשה אחת לטפל בה",
        scheduled_job: "כמות עבודה של יום רגיל",
        orchestrator: "העבודה הרגילה שלו, עם קלט רגיל"
      },
      firstStep: "הכול מתחיל כאן עם \"{answer}\". {story}",
      firstStepBare: "הכול מתחיל כאן עם \"{answer}\".",
      stepBare: "עכשיו {name} עושה את החלק שלו.",
      branch: "דרך יציאה נוספת: {rule}.",
      dataInput: "הדוגמה שלכם",
      dataChecked: "נבדק",
      dataReached: "שימוש ב-{system}",
      summaryStart: "הריצה התחילה עם \"{answer}\".",
      summaryStartBare: "הריצה: {title}.",
      summaryPath: plural({
        one: "היא עברה צעד אחד, דרך {layers}.",
        two: "היא עברה שני צעדים, דרך {layers}.",
        other: "היא עברה {count} צעדים, דרך {layers}."
      }),
      summarySteps: plural({ one: "היא עברה צעד אחד.", two: "היא עברה שני צעדים.", other: "היא עברה {count} צעדים." })
    },
    layerExplanation: {
      reaches: "היא פונה אל מחוץ לאפליקציה: {systems}.",
      journeys: plural({ one: "זרימה אחת עוברת דרכה.", two: "שתי זרימות עוברות דרכה.", other: "{count} זרימות עוברות דרכה." }),
      changed: plural({ one: "אחד המודולים שלה השתנה.", two: "שניים מהמודולים שלה השתנו.", other: "{count} מהמודולים שלה השתנו." })
    }
  },
  mapLayers: {
    badges: {
      added: "+ נוסף",
      removed: "− הוסר",
      modified: "~ שונה",
      newFlow: "+ חדש",
      changedSteps: plural({ one: "~ שלב אחד שונה", two: "~ שני שלבים שונו", other: "~ {count} שלבים שונו" }),
      inProgress: "● בביצוע",
      prOpen: "PR #{number} פתוח",
      merged: "✓ מוזג",
      planned: "מתוכנן",
      draft: "טיוטה",
      diff: "DIFF",
      insight: "תובנה",
      journey: "מסע",
      io: "I/O",
      deadCode: "קוד מת?",
      fullCoverage: "100%",
      custom: "מותאם",
      designDiff: "שינוי עיצוב",
      codeDiff: "שינוי קוד",
      severity: "✦ {severity}"
    },
    severity: {
      high: "גבוהה",
      medium: "בינונית",
      low: "נמוכה",
      opportunity: "הזדמנות"
    },
    updatedSteps: plural({
      one: "שלב אחד עודכן בזרימה הזו",
      two: "שני שלבים עודכנו בזרימה הזו",
      other: "{count} שלבים עודכנו בזרימה הזו"
    }),
    updatedStep: "עודכן: {title}",
    change: {
      prTitle: "השינויים ב-PR #{number}",
      title: "שינויים ב-branch או בעותק העבודה",
      subtitle: plural({
        zero: "אף זרימה לא מתנהגת אחרת בשינוי הזה",
        one: "זרימה אחת מתנהגת אחרת בשינוי הזה",
        two: "שתי זרימות מתנהגות אחרת בשינוי הזה",
        other: "{count} זרימות מתנהגות אחרת בשינוי הזה"
      })
    },
    planned: {
      title: "שינויים מתוכננים",
      subtitle: "הצעות שממתינות והרצות של סוכנים, מעוגנות ישירות לזרימות שהן נוגעות בהן",
      agentProposal: "הצעת שינוי של סוכן",
      agentRun: "הרצת סוכן",
      outsideTitle: "מתוכנן מחוץ לכל זרימה ({count})",
      outsideSubtitle: "הצעות שהיעד שלהן לא שייך לאף זרימה שזוהתה"
    },
    improvements: {
      title: "שיפורים",
      subtitle: "הצעות לשיפור הארכיטקטורה, במקום המדויק בזרימה ובשלב",
      outsideTitle: "נקודות חמות מחוץ לכל זרימה ({count})",
      outsideSubtitle: "הצעות לקוד שאף זרימה שזוהתה לא מגיעה אליו"
    },
    journeys: {
      title: "קישורים בין מסעות",
      subtitle: "מסלולי המשך בין זרימות: איך זרימות כניסה מעבירות את העבודה הלאה",
      manyFlows: "{count} זרימות ←",
      continuesIn: "ממשיך אל ←"
    },
    external: {
      title: "שירותים חיצוניים",
      subtitle: "מסדי נתונים, תורים, APIs בענן ו-Git forges שכל זרימה נוגעת בהם"
    },
    coverage: {
      title: "כיסוי וקוד מת",
      subtitle: "{covered}/{total} מודולים מכוסים · {unreached} אולי מתים",
      subtitleFull: "כיסוי 100% · כל {total} המודולים מושגים מזרימות",
      regionTitle: "אולי קוד מת ({count})",
      regionSubtitle: "{covered} מתוך {total} מודולים מושגים ב-{flows} זרימות",
      regionSubtitleFull: "כל {total} המודולים המשמעותיים מושגים ב-{flows} זרימות",
      notReached: "אף זרימה לא מגיעה אל {name}"
    },
    custom: {
      subtitle: "שכבה מותאמת מתוך .molecode/layers/{file}"
    },
    flow: {
      changesTitle: "שינויים · {flow}",
      changedSteps: plural({ one: "שלב אחד שונה", two: "שני שלבים שונו", other: "{count} שלבים שונו" }),
      changedCalls: plural({ one: "קריאה אחת שונתה", two: "שתי קריאות שונו", other: "{count} קריאות שונו" }),
      plannedTitle: "מתוכנן · {flow}",
      plannedSubtitle: "הצעות שממתינות בתוך המסע הזה",
      plannedWholeTitle: "מתוכנן לכל המסע",
      improvementsTitle: "שיפורים · {flow}",
      improvementsSubtitle: "הצעות לשיפור בתוך המסע הזה",
      externalTitle: "I/O חיצוני · {flow}",
      externalSubtitle: "תלויות חיצוניות שהשלבים במסע הזה נוגעים בהן",
      bypass: "עקיפה"
    },
    step: {
      designChangesTitle: "שינויי עיצוב · {step}",
      changedRules: plural({ one: "כלל אחד שונה", two: "שני כללים שונו", other: "{count} כללים שונו" }),
      changedContracts: plural({ one: "חוזה אחד שונה", two: "שני חוזים שונו", other: "{count} חוזים שונו" }),
      plannedDesignTitle: "שינויי עיצוב מתוכננים · {step}",
      plannedDesignSubtitle: "הצעות שמכוונות לכללים או לחוזים של השלב הזה",
      designImprovementsTitle: "שיפורי עיצוב · {step}",
      designImprovementsSubtitle: "הצעות לשיפור האופן שבו השלב הזה בנוי",
      designHotspotsTitle: "נקודות חמות בעיצוב ({count})",
      contractChanged: "החוזה {name} השתנה",
      contractAdded: "החוזה {name} נוסף",
      contractRemoved: "החוזה {name} הוסר",
      lines: "{name} · שורות {start}-{end}",
      codeChangesTitle: "שינויי קוד · {step}",
      changedBlocks: plural({
        one: "בלוק אחד שונה ב-{file}",
        two: "שני בלוקים שונו ב-{file}",
        other: "{count} בלוקים שונו ב-{file}"
      }),
      plannedCodeTitle: "שינויי קוד מתוכננים · {step}",
      plannedCodeSubtitle: "הצעות שמכוונות לשורות ב-{file}"
    },
    architecture: {
      changeTitle: "שינויים · {scope}",
      plannedTitle: "מתוכנן · {scope}",
      draftTitle: "טיוטה · {scope}",
      improvementsTitle: "שיפורים · {scope}",
      coverageTitle: "אולי קוד מת · {scope}",
      changeSubtitle: plural({
        one: "מודול אחד שונה בשכבה הזו",
        two: "שני מודולים שונו בשכבה הזו",
        other: "{count} מודולים שונו בשכבה הזו"
      }),
      plannedSubtitle: plural({
        one: "הצעה אחת ממתינה שנוגעת בשכבה הזו",
        two: "שתי הצעות ממתינות שנוגעות בשכבה הזו",
        other: "{count} הצעות ממתינות שנוגעות בשכבה הזו"
      }),
      improvementsSubtitle: plural({
        one: "נקודה חמה אחת בשכבה הזו",
        two: "שתי נקודות חמות בשכבה הזו",
        other: "{count} נקודות חמות בשכבה הזו"
      }),
      coverageSubtitle: plural({
        one: "מודול אחד שאף זרימה לא מגיעה אליו",
        two: "שני מודולים שאף זרימה לא מגיעה אליהם",
        other: "{count} מודולים שאף זרימה לא מגיעה אליהם"
      }),
      moduleChanged: "שינוי ב-{name}",
      moduleAdded: "נוסף: {name}",
      moduleRemoved: "הוסר: {name}"
    }
  }
};
