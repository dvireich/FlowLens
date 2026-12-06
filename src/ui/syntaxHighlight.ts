import type { ParsedDiffLine } from "./layout";

export type SyntaxLanguage =
  | "typescript"
  | "javascript"
  | "csharp"
  | "python"
  | "go"
  | "rust"
  | "java"
  | "json"
  | "yaml"
  | "sql"
  | "shell"
  | "plain";

export type SyntaxTokenKind =
  | "plain"
  | "comment"
  | "control"
  | "keyword"
  | "type"
  | "function"
  | "string"
  | "number"
  | "constant"
  | "decorator"
  | "jsx-tag"
  | "property"
  | "variable"
  | "operator"
  | "punctuation";

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  text: string;
}

export interface LineLexerState {
  inBlockComment: boolean;
  inTripleQuote: '"""' | "'''" | null;
  inTemplateString: boolean;
}

const INITIAL_LEXER_STATE: LineLexerState = {
  inBlockComment: false,
  inTripleQuote: null,
  inTemplateString: false
};

const CONTROL_KEYWORDS = new Set([
  "if",
  "else",
  "elif",
  "switch",
  "case",
  "default",
  "for",
  "foreach",
  "while",
  "do",
  "return",
  "yield",
  "await",
  "async",
  "try",
  "catch",
  "except",
  "finally",
  "throw",
  "raise",
  "break",
  "continue",
  "match",
  "when",
  "defer",
  "go",
  "select"
]);

const DECLARATION_KEYWORDS = new Set([
  "import",
  "export",
  "from",
  "as",
  "const",
  "let",
  "var",
  "function",
  "class",
  "interface",
  "type",
  "enum",
  "struct",
  "record",
  "namespace",
  "module",
  "package",
  "using",
  "public",
  "private",
  "protected",
  "internal",
  "readonly",
  "static",
  "abstract",
  "virtual",
  "override",
  "sealed",
  "partial",
  "extends",
  "implements",
  "new",
  "typeof",
  "instanceof",
  "keyof",
  "infer",
  "satisfies",
  "in",
  "of",
  "is",
  "out",
  "ref",
  "params",
  "get",
  "set",
  "init",
  "where",
  "def",
  "lambda",
  "pass",
  "with",
  "global",
  "nonlocal",
  "assert",
  "del",
  "and",
  "or",
  "not",
  "fn",
  "func",
  "impl",
  "trait",
  "pub",
  "mut",
  "crate",
  "mod",
  "use",
  "move",
  "dyn",
  "unsafe",
  "final",
  "synchronized",
  "throws",
  "function",
  "declare"
]);

const SQL_KEYWORDS = new Set([
  "select",
  "from",
  "where",
  "insert",
  "into",
  "values",
  "update",
  "set",
  "delete",
  "create",
  "alter",
  "drop",
  "table",
  "index",
  "view",
  "join",
  "inner",
  "left",
  "right",
  "outer",
  "full",
  "on",
  "group",
  "by",
  "order",
  "asc",
  "desc",
  "having",
  "limit",
  "offset",
  "top",
  "distinct",
  "union",
  "all",
  "as",
  "and",
  "or",
  "not",
  "in",
  "exists",
  "between",
  "like",
  "is",
  "primary",
  "key",
  "foreign",
  "references",
  "begin",
  "commit",
  "rollback",
  "transaction"
]);

const SHELL_KEYWORDS = new Set([
  "if",
  "then",
  "else",
  "elif",
  "fi",
  "for",
  "in",
  "do",
  "done",
  "while",
  "case",
  "esac",
  "function",
  "export",
  "local",
  "readonly",
  "set",
  "unset",
  "echo",
  "cd",
  "pwd",
  "exit",
  "return",
  "param",
  "foreach"
]);

const BUILTIN_TYPES = new Set([
  "string",
  "number",
  "boolean",
  "void",
  "any",
  "unknown",
  "never",
  "bigint",
  "symbol",
  "object",
  "int",
  "int32",
  "int64",
  "uint",
  "long",
  "short",
  "byte",
  "float",
  "float32",
  "float64",
  "double",
  "decimal",
  "bool",
  "char",
  "str",
  "bytes",
  "list",
  "dict",
  "tuple",
  "usize",
  "isize",
  "u8",
  "u16",
  "u32",
  "u64",
  "i8",
  "i16",
  "i32",
  "i64",
  "f32",
  "f64",
  "String",
  "Object",
  "Promise",
  "Array",
  "ReadonlyArray",
  "Record",
  "Partial",
  "Required",
  "Pick",
  "Omit",
  "Map",
  "Set",
  "WeakMap",
  "Task",
  "ValueTask",
  "List",
  "Dictionary",
  "HashSet",
  "IEnumerable",
  "IReadOnlyList",
  "CancellationToken",
  "Guid",
  "DateTime",
  "DateTimeOffset",
  "TimeSpan",
  "Result",
  "Option",
  "Vec",
  "Box",
  "Arc"
]);

const CONSTANTS = new Set([
  "true",
  "false",
  "null",
  "undefined",
  "None",
  "True",
  "False",
  "nil",
  "NaN",
  "Infinity",
  "this",
  "self",
  "super",
  "base"
]);

export function detectSyntaxLanguage(
  filePathOrHint?: string | null,
  sampleCode?: string | null
): SyntaxLanguage {
  const hint = (filePathOrHint ?? "").trim().toLowerCase();
  if (hint) {
    const clean = hint.split(":")[0]?.replace(/\\/g, "/") ?? hint;
    const extMatch = clean.match(/\.([a-z0-9]+)$/);
    const token = extMatch ? extMatch[1] : clean;

    switch (token) {
      case "ts":
      case "tsx":
      case "mts":
      case "cts":
      case "typescript":
        return "typescript";
      case "js":
      case "jsx":
      case "mjs":
      case "cjs":
      case "javascript":
        return "javascript";
      case "cs":
      case "csx":
      case "csharp":
      case "c#":
      case "dotnet":
        return "csharp";
      case "py":
      case "pyw":
      case "python":
        return "python";
      case "go":
      case "golang":
        return "go";
      case "rs":
      case "rust":
        return "rust";
      case "java":
      case "kt":
      case "kotlin":
        return "java";
      case "json":
      case "jsonc":
        return "json";
      case "yml":
      case "yaml":
        return "yaml";
      case "sql":
      case "tsql":
      case "pgsql":
      case "postgres":
        return "sql";
      case "sh":
      case "bash":
      case "zsh":
      case "shell":
      case "ps1":
      case "psm1":
      case "powershell":
      case "pwsh":
      case "cmd":
      case "bat":
        return "shell";
    }
  }

  const sample = sampleCode ?? "";
  if (/\b(?:namespace|public\s+(?:async\s+)?Task|readonly\s+I[A-Z]|\[Http(?:Get|Post))\b/.test(sample)) {
    return "csharp";
  }
  if (/^\s*(?:def|from\s+\S+\s+import|elif\b)/m.test(sample)) {
    return "python";
  }
  if (/\b(?:interface\s+[A-Z]|import\s+.+\s+from\s+["']|export\s+(?:async\s+)?function)\b/.test(sample)) {
    return "typescript";
  }
  if (/^\s*\{[\s\S]*"[^"]+"\s*:/m.test(sample)) {
    return "json";
  }
  if (/\bSELECT\b[\s\S]+\bFROM\b/i.test(sample)) {
    return "sql";
  }
  return "typescript";
}

function mergeAdjacentTokens(tokens: SyntaxToken[]): SyntaxToken[] {
  if (tokens.length <= 1) return tokens;
  const merged: SyntaxToken[] = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = tokens[i];
    if (prev.kind === curr.kind) {
      prev.text += curr.text;
    } else if (curr.text.length > 0) {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_$]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_$]/.test(ch);
}

function peekNextNonSpace(line: string, fromIdx: number): { ch: string; idx: number } {
  let j = fromIdx;
  while (j < line.length && (line[j] === " " || line[j] === "\t")) {
    j += 1;
  }
  return { ch: line[j] ?? "", idx: j };
}

function isFollowedByCallParen(line: string, afterIdentIdx: number): boolean {
  const first = peekNextNonSpace(line, afterIdentIdx);
  if (first.ch === "(") {
    return true;
  }
  // Generic call e.g. requestJson<unknown>("/api/snapshot")
  if (first.ch === "<") {
    let depth = 0;
    for (let k = first.idx; k < Math.min(line.length, first.idx + 48); k += 1) {
      const c = line[k];
      if (c === "<") depth += 1;
      else if (c === ">") {
        depth -= 1;
        if (depth === 0) {
          return peekNextNonSpace(line, k + 1).ch === "(";
        }
      } else if (c === ";" || c === "{" || c === "}" || c === "=") {
        return false;
      }
    }
  }
  return false;
}

export function tokenizeLineWithState(
  line: string,
  language: SyntaxLanguage,
  prevState: LineLexerState = INITIAL_LEXER_STATE
): { tokens: SyntaxToken[]; state: LineLexerState } {
  if (!line) {
    return {
      tokens: [{ kind: "plain", text: "" }],
      state: { ...prevState }
    };
  }

  if (language === "plain") {
    return {
      tokens: [{ kind: "plain", text: line }],
      state: { ...prevState }
    };
  }

  const state: LineLexerState = { ...prevState };
  const tokens: SyntaxToken[] = [];
  const len = line.length;
  let i = 0;
  let prevSignificant = "";

  const supportsHashComment =
    language === "python" || language === "yaml" || language === "shell";
  const supportsSlashComment =
    language !== "python" && language !== "yaml" && language !== "sql";
  const supportsBlockComment =
    language === "typescript" ||
    language === "javascript" ||
    language === "csharp" ||
    language === "go" ||
    language === "rust" ||
    language === "java" ||
    language === "sql";

  // YAML key: value fast path before colon
  if (language === "yaml" && !state.inBlockComment) {
    const yamlMatch = line.match(/^(\s*(?:-\s+)?)([A-Za-z0-9_.-]+)(\s*:)(.*)$/);
    if (yamlMatch) {
      if (yamlMatch[1]) tokens.push({ kind: "punctuation", text: yamlMatch[1] });
      tokens.push({ kind: "property", text: yamlMatch[2] });
      tokens.push({ kind: "operator", text: yamlMatch[3] });
      const rest = tokenizeLineWithState(yamlMatch[4], "shell", state);
      tokens.push(...rest.tokens.filter((t) => t.text.length > 0));
      return { tokens: mergeAdjacentTokens(tokens), state: rest.state };
    }
  }

  while (i < len) {
    // 1. Continue active multi-line /* ... */ block comment
    if (state.inBlockComment) {
      const closeIdx = line.indexOf("*/", i);
      if (closeIdx === -1) {
        tokens.push({ kind: "comment", text: line.slice(i) });
        break;
      }
      tokens.push({ kind: "comment", text: line.slice(i, closeIdx + 2) });
      state.inBlockComment = false;
      i = closeIdx + 2;
      continue;
    }

    // 2. Continue active Python multi-line """...""" or '''...'''
    if (state.inTripleQuote) {
      const delim = state.inTripleQuote;
      const closeIdx = line.indexOf(delim, i);
      if (closeIdx === -1) {
        tokens.push({ kind: "string", text: line.slice(i) });
        break;
      }
      tokens.push({ kind: "string", text: line.slice(i, closeIdx + 3) });
      state.inTripleQuote = null;
      i = closeIdx + 3;
      prevSignificant = delim[0];
      continue;
    }

    // 3. Continue active JS/TS multi-line template literal `...`
    if (state.inTemplateString) {
      let j = i;
      while (j < len) {
        if (line[j] === "\\") {
          j += 2;
          continue;
        }
        if (line[j] === "`") {
          j += 1;
          state.inTemplateString = false;
          break;
        }
        j += 1;
      }
      tokens.push({ kind: "string", text: line.slice(i, j) });
      i = j;
      prevSignificant = "`";
      continue;
    }

    const ch = line[i];
    const next = i + 1 < len ? line[i + 1] : "";

    // Whitespace
    if (ch === " " || ch === "\t") {
      let j = i + 1;
      while (j < len && (line[j] === " " || line[j] === "\t")) {
        j += 1;
      }
      tokens.push({ kind: "plain", text: line.slice(i, j) });
      i = j;
      continue;
    }

    // Line comments: //, #, --
    if (supportsSlashComment && ch === "/" && next === "/") {
      tokens.push({ kind: "comment", text: line.slice(i) });
      break;
    }
    if (supportsHashComment && ch === "#") {
      tokens.push({ kind: "comment", text: line.slice(i) });
      break;
    }
    if (language === "sql" && ch === "-" && next === "-") {
      tokens.push({ kind: "comment", text: line.slice(i) });
      break;
    }

    // Block comment start /*
    if (supportsBlockComment && ch === "/" && next === "*") {
      const closeIdx = line.indexOf("*/", i + 2);
      if (closeIdx === -1) {
        tokens.push({ kind: "comment", text: line.slice(i) });
        state.inBlockComment = true;
        break;
      }
      tokens.push({ kind: "comment", text: line.slice(i, closeIdx + 2) });
      i = closeIdx + 2;
      continue;
    }

    // Python triple-quoted strings """ or '''
    if (
      language === "python" &&
      ((ch === '"' && line.slice(i, i + 3) === '"""') ||
        (ch === "'" && line.slice(i, i + 3) === "'''"))
    ) {
      const delim = line.slice(i, i + 3) as '"""' | "'''";
      const closeIdx = line.indexOf(delim, i + 3);
      if (closeIdx === -1) {
        tokens.push({ kind: "string", text: line.slice(i) });
        state.inTripleQuote = delim;
        break;
      }
      tokens.push({ kind: "string", text: line.slice(i, closeIdx + 3) });
      i = closeIdx + 3;
      prevSignificant = ch;
      continue;
    }

    // C# verbatim/interpolated string prefixes @"...", $"...", $@"..."
    if (
      language === "csharp" &&
      (ch === "$" || ch === "@") &&
      (next === '"' ||
        ((next === "$" || next === "@") && line[i + 2] === '"'))
    ) {
      const quoteStart = next === '"' ? i + 1 : i + 2;
      const isVerbatim = ch === "@" || next === "@";
      let j = quoteStart + 1;
      while (j < len) {
        if (!isVerbatim && line[j] === "\\") {
          j += 2;
          continue;
        }
        if (isVerbatim && line[j] === '"' && line[j + 1] === '"') {
          j += 2;
          continue;
        }
        if (line[j] === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ kind: "string", text: line.slice(i, j) });
      i = j;
      prevSignificant = '"';
      continue;
    }

    // Python string prefixes f"...", r"...", b"..."
    if (
      language === "python" &&
      /[fFrRbBuU]/.test(ch) &&
      (next === '"' || next === "'")
    ) {
      const quote = next;
      let j = i + 2;
      while (j < len) {
        if (line[j] === "\\") {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ kind: "string", text: line.slice(i, j) });
      i = j;
      prevSignificant = quote;
      continue;
    }

    // Standard single/double quoted strings (+ JSON property keys!)
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === "\\") {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      const strText = line.slice(i, j);
      const afterStr = peekNextNonSpace(line, j);
      const isJsonKey =
        (language === "json" || prevSignificant === "{" || prevSignificant === ",") &&
        quote === '"' &&
        afterStr.ch === ":";
      tokens.push({
        kind: isJsonKey ? "property" : "string",
        text: strText
      });
      i = j;
      prevSignificant = quote;
      continue;
    }

    // Backtick template literal / Go raw string
    if (ch === "`") {
      let j = i + 1;
      let closed = false;
      while (j < len) {
        if (line[j] === "\\") {
          j += 2;
          continue;
        }
        if (line[j] === "`") {
          j += 1;
          closed = true;
          break;
        }
        j += 1;
      }
      if (!closed && (language === "typescript" || language === "javascript")) {
        state.inTemplateString = true;
      }
      tokens.push({ kind: "string", text: line.slice(i, j) });
      i = j;
      prevSignificant = "`";
      continue;
    }

    // Decorators: @Injectable, @Get, @dataclass
    if (ch === "@" && isIdentStart(next)) {
      let j = i + 1;
      while (j < len && (isIdentPart(line[j]) || line[j] === ".")) {
        j += 1;
      }
      tokens.push({ kind: "decorator", text: line.slice(i, j) });
      i = j;
      prevSignificant = "@";
      continue;
    }

    // C# / Rust Attributes at start of line: [ApiController], [HttpPost("/api/checkout")], #[derive(...)]
    if (
      (language === "csharp" || language === "rust") &&
      prevSignificant === "" &&
      ((ch === "[" && /[A-Z]/.test(next)) ||
        (ch === "#" && next === "["))
    ) {
      const closeBracket = line.lastIndexOf("]");
      if (closeBracket > i) {
        const parenIdx = line.indexOf("(", i);
        if (parenIdx !== -1 && parenIdx < closeBracket) {
          tokens.push({ kind: "decorator", text: line.slice(i, parenIdx) });
          i = parenIdx;
          prevSignificant = "(";
          continue;
        }
        tokens.push({ kind: "decorator", text: line.slice(i, closeBracket + 1) });
        i = closeBracket + 1;
        prevSignificant = "]";
        continue;
      }
    }

    // Shell / PowerShell variables: $env:PATH, $foo, ${BAR}
    if (
      language === "shell" &&
      ch === "$" &&
      /[A-Za-z_{]/.test(next)
    ) {
      let j = i + 1;
      if (line[j] === "{") {
        const closeBrace = line.indexOf("}", j);
        j = closeBrace !== -1 ? closeBrace + 1 : len;
      } else {
        while (j < len && /[A-Za-z0-9_:]/.test(line[j])) {
          j += 1;
        }
      }
      tokens.push({ kind: "variable", text: line.slice(i, j) });
      i = j;
      prevSignificant = "$";
      continue;
    }

    // JSX / TSX Opening & Closing Tags: <UnifiedFlowCanvas, </Suspense>, <div
    if (
      (language === "typescript" || language === "javascript") &&
      ch === "<" &&
      (prevSignificant === "" ||
        prevSignificant === "(" ||
        prevSignificant === "{" ||
        prevSignificant === ":" ||
        prevSignificant === "?" ||
        prevSignificant === "=" ||
        prevSignificant === ">" ||
        prevSignificant === "," ||
        prevSignificant === "return" ||
        prevSignificant === "&&" ||
        prevSignificant === "||")
    ) {
      const jsxMatch = line
        .slice(i)
        .match(/^(<\/?)([A-Za-z][A-Za-z0-9_.]*)(?=[\s/>])/);
      if (jsxMatch) {
        tokens.push({ kind: "punctuation", text: jsxMatch[1] });
        tokens.push({ kind: "jsx-tag", text: jsxMatch[2] });
        i += jsxMatch[0].length;
        prevSignificant = jsxMatch[2];
        continue;
      }
    }

    // Numbers: hex 0x..., decimals, floats, C# m/f/d/L suffixes
    if (
      /[0-9]/.test(ch) ||
      (ch === "." && /[0-9]/.test(next) && !isIdentPart(line[i - 1] ?? ""))
    ) {
      const numMatch = line
        .slice(i)
        .match(/^(?:0[xXbBoO][0-9a-fA-F_]+|[0-9][0-9_]*(?:\.[0-9_]+)?(?:[eE][+-]?[0-9_]+)?[mMfFdDlLuUn]?)/);
      if (numMatch) {
        tokens.push({ kind: "number", text: numMatch[0] });
        i += numMatch[0].length;
        prevSignificant = numMatch[0];
        continue;
      }
    }

    // Identifiers, Keywords, Types, Constants, Functions, Properties
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < len && isIdentPart(line[j])) {
        j += 1;
      }
      const word = line.slice(i, j);
      const lower = word.toLowerCase();
      let kind: SyntaxTokenKind = "plain";

      if (prevSignificant === ".") {
        kind = isFollowedByCallParen(line, j) ? "function" : "property";
      } else if (language === "sql" && SQL_KEYWORDS.has(lower)) {
        kind = lower === "select" || lower === "where" ? "control" : "keyword";
      } else if (language === "shell" && SHELL_KEYWORDS.has(word)) {
        kind =
          word === "if" ||
          word === "then" ||
          word === "else" ||
          word === "for" ||
          word === "while" ||
          word === "return"
            ? "control"
            : "keyword";
      } else if (CONSTANTS.has(word)) {
        kind = "constant";
      } else if (CONTROL_KEYWORDS.has(word)) {
        kind = "control";
      } else if (DECLARATION_KEYWORDS.has(word)) {
        kind = "keyword";
      } else if (BUILTIN_TYPES.has(word)) {
        kind = "type";
      } else if (
        prevSignificant === "class" ||
        prevSignificant === "interface" ||
        prevSignificant === "struct" ||
        prevSignificant === "record" ||
        prevSignificant === "enum" ||
        prevSignificant === "type" ||
        prevSignificant === "implements" ||
        prevSignificant === "extends" ||
        prevSignificant === "new"
      ) {
        kind = "type";
      } else if (
        prevSignificant === "function" ||
        prevSignificant === "def" ||
        prevSignificant === "fn" ||
        prevSignificant === "func" ||
        isFollowedByCallParen(line, j)
      ) {
        kind = "function";
      } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && !/^[A-Z0-9_]+$/.test(word)) {
        kind = "type";
      } else if (/^[A-Z][A-Z0-9_]{2,}$/.test(word)) {
        kind = "constant";
      } else if (word.startsWith("_") && word.length > 1) {
        kind = "property";
      } else {
        const afterWord = peekNextNonSpace(line, j);
        if (
          afterWord.ch === ":" &&
          line[afterWord.idx + 1] !== ":" &&
          (prevSignificant === "{" || prevSignificant === "," || prevSignificant === "")
        ) {
          kind = "property";
        }
      }

      tokens.push({ kind, text: word });
      i = j;
      prevSignificant = word;
      continue;
    }

    // Multi-character operators
    const threeChar = line.slice(i, i + 3);
    if (
      threeChar === "===" ||
      threeChar === "!==" ||
      threeChar === "..." ||
      threeChar === ">>>" ||
      threeChar === "??="
    ) {
      tokens.push({ kind: "operator", text: threeChar });
      i += 3;
      prevSignificant = threeChar;
      continue;
    }

    const twoChar = line.slice(i, i + 2);
    if (
      twoChar === "=>" ||
      twoChar === "==" ||
      twoChar === "!=" ||
      twoChar === "<=" ||
      twoChar === ">=" ||
      twoChar === "&&" ||
      twoChar === "||" ||
      twoChar === "??" ||
      twoChar === "?." ||
      twoChar === "::" ||
      twoChar === "->" ||
      twoChar === "+=" ||
      twoChar === "-="
    ) {
      tokens.push({ kind: "operator", text: twoChar });
      i += 2;
      prevSignificant = twoChar;
      continue;
    }

    // Single-char punctuation vs operators
    if ("{}()[];,.".includes(ch)) {
      tokens.push({ kind: "punctuation", text: ch });
      i += 1;
      prevSignificant = ch;
      continue;
    }

    if ("+-*/%=<>!&|^?:~".includes(ch)) {
      tokens.push({ kind: "operator", text: ch });
      i += 1;
      prevSignificant = ch;
      continue;
    }

    tokens.push({ kind: "plain", text: ch });
    i += 1;
    prevSignificant = ch;
  }

  return {
    tokens: mergeAdjacentTokens(tokens),
    state
  };
}

export function tokenizeSingleLine(
  line: string,
  filePathOrHint?: string | null
): SyntaxToken[] {
  const lang = detectSyntaxLanguage(filePathOrHint, line);
  return tokenizeLineWithState(line, lang, INITIAL_LEXER_STATE).tokens;
}

export function tokenizeCodeLines(
  lines: string[],
  filePathOrHint?: string | null
): SyntaxToken[][] {
  const sample = lines.slice(0, 16).join("\n");
  const lang = detectSyntaxLanguage(filePathOrHint, sample);
  let state = { ...INITIAL_LEXER_STATE };
  return lines.map((line) => {
    const res = tokenizeLineWithState(line, lang, state);
    state = res.state;
    return res.tokens;
  });
}

/**
 * Tokenizes unified diff rows while maintaining separate multi-line lexer states
 * for the old-file stream (`context` + `del`) and new-file stream (`context` + `add`)
 * so multi-line comments and template strings highlight cleanly across diff hunks!
 */
export function tokenizeUnifiedDiffRows(
  rows: ParsedDiffLine[],
  filePathOrHint?: string | null
): SyntaxToken[][] {
  const codeSample = rows
    .filter((r) => r.kind === "add" || r.kind === "del" || r.kind === "context")
    .slice(0, 16)
    .map((r) => r.content)
    .join("\n");
  const lang = detectSyntaxLanguage(filePathOrHint, codeSample);

  let oldState = { ...INITIAL_LEXER_STATE };
  let newState = { ...INITIAL_LEXER_STATE };

  return rows.map((row) => {
    if (row.kind === "hunk" || row.kind === "meta") {
      oldState = { ...INITIAL_LEXER_STATE };
      newState = { ...INITIAL_LEXER_STATE };
      return [{ kind: "plain", text: row.content }];
    }

    if (row.kind === "del") {
      const res = tokenizeLineWithState(row.content, lang, oldState);
      oldState = res.state;
      return res.tokens;
    }

    if (row.kind === "add") {
      const res = tokenizeLineWithState(row.content, lang, newState);
      newState = res.state;
      return res.tokens;
    }

    // Context line advances both old and new file streams
    const oldRes = tokenizeLineWithState(row.content, lang, oldState);
    const newRes = tokenizeLineWithState(row.content, lang, newState);
    oldState = oldRes.state;
    newState = newRes.state;
    return newRes.tokens;
  });
}

export interface MarkdownSegment {
  kind: "prose" | "code";
  content: string;
  languageHint?: string;
}

/**
 * Splits AI Q&A markdown text into alternating prose paragraphs and fenced ```lang code blocks.
 */
export function splitMarkdownCodeBlocks(markdown: string): MarkdownSegment[] {
  if (!markdown.includes("```")) {
    return [{ kind: "prose", content: markdown }];
  }

  const segments: MarkdownSegment[] = [];
  const fenceRegex = /```([A-Za-z0-9_+#.-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;

  for (const match of markdown.matchAll(fenceRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      const prose = markdown.slice(lastIndex, idx);
      if (prose.trim().length > 0) {
        segments.push({ kind: "prose", content: prose });
      }
    }
    segments.push({
      kind: "code",
      languageHint: match[1]?.trim() || undefined,
      content: match[2].replace(/\r?\n$/, "")
    });
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < markdown.length) {
    const tail = markdown.slice(lastIndex);
    if (tail.trim().length > 0) {
      segments.push({ kind: "prose", content: tail });
    }
  }

  return segments.length > 0
    ? segments
    : [{ kind: "prose", content: markdown }];
}
