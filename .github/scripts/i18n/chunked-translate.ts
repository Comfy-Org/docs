/**
 * Chunked MDX translation helpers.
 *
 * Strategies:
 * - update_blocks: changelog/index.mdx — one <Update label="…"> per block
 * - heading_sections: long pages — split on level-2 `##` headings
 *
 * Incremental sync stores per-block English hashes in frontmatter
 * (`translationBlockHashes`) keyed by stable English labels. Target headings
 * are translated, so stored label order maps them back to their English keys.
 */

import { createHash } from "crypto";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ChunkStrategy = "update_blocks" | "heading_sections";

export interface ChunkedFileConfig {
  path: string;
  strategy: ChunkStrategy;
}

export interface AutoChunkConfig {
  /** Minimum English body length (chars) to auto-enable heading_sections. */
  min_body_chars?: number;
  /** Minimum number of `##` sections required for auto-chunking. */
  min_sections?: number;
  /**
   * Max English chars per API call when translating a heading_sections block.
   * Oversized blocks are sub-chunked (Tabs → ### → fence-safe size).
   */
  max_block_chars?: number;
}

/** Default max English chars sent in one translation API call for a H2 block. */
export const DEFAULT_MAX_BLOCK_CHARS = 6000;

/**
 * Above this size a page cannot be translated in one API call even when it has
 * too few H2 headings to qualify for section mode. Generated API pages carry a
 * single "Quick start" heading above tens of thousands of characters of tabbed
 * code, so section mode never picks them up and a single call always truncates.
 */
export const WHOLE_FILE_PIECE_SPLIT_CHARS = 40_000;

export interface ContentBlock {
  /** Stable sync key from English (section title or `_intro`). */
  label: string;
  content: string;
}

export interface ParsedDocument {
  frontmatter: string;
  blocks: ContentBlock[];
}

export interface BlockSlot {
  label: string;
  content: string | null;
}

export interface SectionSyncStatus {
  upToDate: boolean;
  pendingBlocks: string[];
  needsFrontmatter: boolean;
  /** EN section removed — re-serialize target without re-translating unchanged blocks. */
  needsReserialize?: boolean;
}

// ---------------------------------------------------------------------------
// Hashing
// ---------------------------------------------------------------------------

export function blockHash(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 8);
}

export function documentBlockHashes(blocks: ContentBlock[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const b of blocks) {
    if (b.label in out) {
      throw new Error(
        `Duplicate block label: "${b.label}". Use unique section headings for sync.`
      );
    }
    out[b.label] = blockHash(b.content);
  }
  return out;
}

export function aggregateDocumentHash(blockHashes: Record<string, string>): string {
  const joined = Object.keys(blockHashes)
    .sort()
    .map((k) => `${k}:${blockHashes[k]}`)
    .join("|");
  return blockHash(joined);
}

// ---------------------------------------------------------------------------
// Frontmatter helpers
// ---------------------------------------------------------------------------

export function parseFrontmatterAndBody(content: string): { frontmatter: string; body: string } {
  const match = content.match(/^(---\n[\s\S]*?\n---)\n?([\s\S]*)$/);
  if (!match) return { frontmatter: "", body: content };
  return { frontmatter: `${match[1]}\n`, body: match[2] };
}

// A rejected forced refresh keeps its label position but must not compare as current.
function parseBlockHashEntry(
  line: string
): { label: string; hash: string } | null {
  const quoted = line.match(/^\s{2}("(?:\\.|[^"\\])*"):\s*"?([a-f0-9]{8}|pending)"?\s*$/);
  if (quoted) {
    return { label: JSON.parse(quoted[1]!) as string, hash: quoted[2]! };
  }
  const plain = line.match(/^\s{2}([^:]+):\s*"?([a-f0-9]{8}|pending)"?\s*$/);
  if (plain) {
    return { label: plain[1]!.trim(), hash: plain[2]! };
  }
  return null;
}

/** Parse `translationBlockHashes` YAML map from frontmatter body. */
export function parseBlockHashesFromFrontmatter(fmBody: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = fmBody.split("\n");
  let inMap = false;
  for (const line of lines) {
    if (/^translationBlockHashes:\s*$/.test(line)) {
      inMap = true;
      continue;
    }
    if (inMap) {
      const entry = parseBlockHashEntry(line);
      if (entry) {
        out[entry.label] = entry.hash;
        continue;
      }
      if (/^[A-Za-z_][\w-]*:/.test(line)) {
        inMap = false;
      }
    }
  }
  return out;
}

/** Block labels in frontmatter file order (not sorted). */
export function parseBlockHashLabelOrderFromFrontmatter(fmBody: string): string[] {
  const labels: string[] = [];
  const lines = fmBody.split("\n");
  let inMap = false;
  for (const line of lines) {
    if (/^translationBlockHashes:\s*$/.test(line)) {
      inMap = true;
      continue;
    }
    if (inMap) {
      const entry = parseBlockHashEntry(line);
      if (entry) {
        labels.push(entry.label);
        continue;
      }
      if (/^[A-Za-z_][\w-]*:/.test(line)) {
        inMap = false;
      }
    }
  }
  return labels;
}

export function blockHashLabelOrderDrifts(
  enLabels: string[],
  storedLabels: string[]
): boolean {
  if (enLabels.length !== storedLabels.length) return true;
  return enLabels.some((label, i) => label !== storedLabels[i]);
}

export function formatBlockHashesYaml(
  blockHashes: Record<string, string>,
  labelOrder: string[]
): string {
  const lines = ["translationBlockHashes:"];
  const seen = new Set<string>();
  for (const label of labelOrder) {
    if (!(label in blockHashes) || seen.has(label)) continue;
    lines.push(`  ${JSON.stringify(label)}: ${blockHashes[label]}`);
    seen.add(label);
  }
  for (const label of Object.keys(blockHashes)) {
    if (seen.has(label)) continue;
    lines.push(`  ${JSON.stringify(label)}: ${blockHashes[label]}`);
  }
  return lines.join("\n");
}

function stripFrontmatterLineFieldAfterNewline(body: string, field: string): string {
  return body.replace(new RegExp(`\\n${field}:.*`, "g"), "");
}

function stripFrontmatterLineFieldAtStart(body: string, field: string): string {
  return body.replace(new RegExp(`^${field}:.*\\n?`, "m"), "");
}

function stripFrontmatterBlockFieldAfterNewline(body: string, field: string): string {
  return body.replace(
    new RegExp(`\\n${field}:[\\s\\S]*?(?=\\n[A-Za-z_][\\w-]*:|\\s*$)`),
    ""
  );
}

function stripFrontmatterBlockFieldAtStart(body: string, field: string): string {
  return body.replace(
    new RegExp(`^${field}:[\\s\\S]*?(?=^[A-Za-z_][\\w-]*:|\\s*$)`, "m"),
    ""
  );
}

function stripFrontmatterListFieldAfterNewline(body: string, field: string): string {
  return body.replace(new RegExp(`\\n${field}:(?:\\n\\s+-.*?)*`, "g"), "");
}

function stripFrontmatterListFieldAtStart(body: string, field: string): string {
  return body.replace(new RegExp(`^${field}:(?:\\n\\s+-.*?)*`, "g"), "");
}

export function stripTranslationMetaFromFrontmatter(body: string): string {
  let out = body;
  out = stripFrontmatterLineFieldAfterNewline(out, "translationSourceHash");
  out = stripFrontmatterLineFieldAfterNewline(out, "translationFrom");
  out = stripFrontmatterBlockFieldAfterNewline(out, "translationBlockHashes");
  out = stripFrontmatterListFieldAfterNewline(out, "translationMismatches");
  out = stripFrontmatterLineFieldAtStart(out, "translationSourceHash");
  out = stripFrontmatterLineFieldAtStart(out, "translationFrom");
  out = stripFrontmatterBlockFieldAtStart(out, "translationBlockHashes");
  out = stripFrontmatterListFieldAtStart(out, "translationMismatches");
  return out;
}

/**
 * Reassemble the opening `---` plus whatever frontmatter survived meta
 * stripping, ready for a translation meta block to be appended.
 *
 * When the frontmatter held nothing but translation metadata, `cleaned` is
 * empty and the naive `${open}${cleaned}\n` leaves a blank first line inside
 * the frontmatter that the next run cannot remove — the write stops being
 * idempotent. See https://github.com/Comfy-Org/docs/issues/1358.
 */
export function frontmatterMetaPrefix(open: string, cleaned: string): string {
  const head = cleaned.replace(/\n+$/, "");
  return head ? `${open}${head}\n` : open;
}

export function setChunkedTranslationMeta(
  content: string,
  fileHash: string,
  enPath: string,
  blockHashes: Record<string, string>,
  labelOrder: string[]
): string {
  const metaLines = [
    `translationSourceHash: ${fileHash}`,
    `translationFrom: ${enPath}`,
    formatBlockHashesYaml(blockHashes, labelOrder),
  ];
  const metaBlock = metaLines.join("\n");

  const fmMatch = content.match(/^(---\n)([\s\S]*?)(\n---)/);
  if (!fmMatch) {
    return `---\n${metaBlock}\n---\n${content}`;
  }
  const [, open, body, close] = fmMatch;
  const rest = content.slice(fmMatch[0].length);
  const cleaned = stripTranslationMetaFromFrontmatter(body);
  return `${frontmatterMetaPrefix(open, cleaned)}${metaBlock}${close}${rest}`;
}

// ---------------------------------------------------------------------------
// heading_sections — split on level-2 headings
// ---------------------------------------------------------------------------

const H2_HEADING_RE = /^## (?![#])/;
const FENCE_RE = /^(```|~~~)/;

function toggleFence(line: string, inFence: boolean): boolean {
  return FENCE_RE.test(line.trim()) ? !inFence : inFence;
}

/** Extract fenced code blocks exactly as written, including fence markers. */
function extractCodeFences(content: string): string[] {
  const lines = content.split("\n");
  const blocks: string[] = [];
  let current: string[] | null = null;
  for (const line of lines) {
    if (FENCE_RE.test(line.trim())) {
      if (current) {
        current.push(line);
        blocks.push(current.join("\n"));
        current = null;
      } else {
        current = [line];
      }
    } else if (current) {
      current.push(line);
    }
  }
  return blocks;
}

/**
 * Line-comment markers per language tag. Comments inside a fenced block are
 * documentation prose, so they may be localized; code lines may not change.
 * The markers are used to strip comments before comparing code.
 */
const LINE_COMMENT_MARKERS: Record<string, string[]> = {
  python: ["#"], py: ["#"], bash: ["#"], sh: ["#"], shell: ["#"], zsh: ["#"],
  yaml: ["#"], yml: ["#"], toml: ["#"], ini: ["#"], conf: ["#"],
  dockerfile: ["#"], ruby: ["#"], rb: ["#"], perl: ["#"], r: ["#"],
  ts: ["//"], typescript: ["//"], js: ["//"], javascript: ["//"],
  tsx: ["//"], jsx: ["//"], jsonc: ["//"], go: ["//"], rust: ["//"],
  java: ["//"], kotlin: ["//"], swift: ["//"], c: ["//"], cpp: ["//"],
  csharp: ["//"], cs: ["//"], php: ["//"], dart: ["//"], scala: ["//"],
  sql: ["--"], lua: ["--"],
};
const DEFAULT_COMMENT_MARKERS = ["#", "//"];

/** Languages where `#` opens a comment anywhere outside a string literal. */
const HASH_COMMENT_ANYWHERE = new Set(["python", "py", "ruby", "rb", "perl", "r"]);

/** Fence languages whose C-style block comments span several lines. */
const BLOCK_COMMENT_LANGS = new Set([
  "ts", "typescript", "js", "javascript", "tsx", "jsx", "jsonc", "go", "rust",
  "java", "kotlin", "swift", "c", "cpp", "csharp", "cs", "php", "dart", "scala",
]);

/**
 * The language tag of a fenced block. Mintlify info strings are
 * `<lang> [title]` (for example `python Python` or `bash Install`), so only the
 * first token identifies the language. Comparing the first token also keeps a
 * localized fence title from failing the language check.
 */
function codeFenceLang(block: string): string {
  const first = block.split("\n", 1)[0] ?? "";
  const info = first.trim().replace(/^`+/, "").trim();
  return info.split(/\s+/)[0] ?? "";
}

function commentMarkersFor(langTag: string): string[] {
  return LINE_COMMENT_MARKERS[langTag.toLowerCase()] ?? DEFAULT_COMMENT_MARKERS;
}

/** A shebang is executable, not documentation: never treat it as a comment. */
function isShebang(line: string): boolean {
  return line.trimStart().startsWith("#!");
}

/**
 * True when `marker` at position `index` opens a comment in this language.
 * Python-style `#` and `//` open a comment anywhere outside a string literal.
 * Shell-style `#` and `--` need a word boundary, so a CLI flag such as
 * `--deployment` in a `bash` block is never mistaken for a comment.
 */
function isCommentStart(line: string, index: number, marker: string, langTag: string): boolean {
  if (marker === "//") return true;
  const atBoundary = index === 0 || /\s/.test(line[index - 1] as string);
  if (marker === "#") return HASH_COMMENT_ANYWHERE.has(langTag.toLowerCase()) || atBoundary;
  return atBoundary;
}

/** True for lines that carry no code: blanks and whole-line line-comments. */
function isCommentOnlyLine(line: string, markers: string[]): boolean {
  const trimmed = line.trimStart();
  if (!trimmed) return true;
  if (isShebang(line)) return false;
  return markers.some((marker) => trimmed.startsWith(marker));
}

/**
 * Drop a trailing line comment from `line`, honouring quotes so a marker inside
 * a string literal stays part of the code. Boundary rules come from the fence
 * language: `value=1# comment` and `run();// comment` are comments, while
 * `comfy deploy --deployment dep_1` is not.
 */
export function stripTrailingComment(line: string, markers: string[], langTag = "", state = { templateOpen: false }): string {
  if (isShebang(line)) return line;
  const start = findCommentToken(line, markers, langTag, false, state);
  return start === -1 ? line : line.slice(0, start).trimEnd();
}

const REGEX_LITERAL_LANGS = new Set(["js", "javascript", "jsx", "ts", "typescript", "tsx"]);

/** Find the first comment token outside strings and JavaScript regex literals. */
function findCommentToken(line: string, markers: string[], langTag: string, includeBlock: boolean, state = { templateOpen: false }): number {
  let quote: string | null = state.templateOpen ? "`" : null;
  let regex = false;
  let regexClass = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i] as string;
    if (quote || regex) {
      if (char === "\\") {
        i += 1;
        continue;
      }
      if (quote && char === quote) quote = null;
      if (regex) {
        if (char === "[") regexClass = true;
        if (char === "]") regexClass = false;
        if (char === "/" && !regexClass) regex = false;
      }
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      continue;
    }
    if (includeBlock && line.startsWith("/*", i)) {
      state.templateOpen = quote === "`";
      return i;
    }
    const found = markers.find((candidate) => line.startsWith(candidate, i));
    if (found && isCommentStart(line, i, found, langTag)) {
      state.templateOpen = quote === "`";
      return i;
    }
    if (char === "/" && REGEX_LITERAL_LANGS.has(langTag.toLowerCase())) {
      const before = line.slice(0, i).trimEnd();
      if (/[=(:,!\[{?]$/.test(before) || /\b(?:return|case|throw)$/.test(before)) regex = true;
    }
  }
  state.templateOpen = quote === "`";
  return -1;
}

/**
 * The byte-identical part of a fenced block: every line that carries code, with
 * comments removed. Comment-only lines are dropped, so translations may
 * localize comments without failing validation. Block comments are tracked
 * across lines, so a generator method that starts with `*` stays code.
 */
export function codeSignature(block: string, langTag: string): string[] {
  const markers = commentMarkersFor(langTag);
  const blockComments = BLOCK_COMMENT_LANGS.has(langTag.toLowerCase());
  const lines = block.split("\n");
  const body = lines.length >= 2 ? lines.slice(1, -1) : [];
  const withoutDocstringText = stripDocstringText(body, langTag);
  const out: string[] = [];
  let inBlockComment = false;
  const scanState = { templateOpen: false };

  body.forEach((line, index) => {
    const codeLine = withoutDocstringText[index];
    if (codeLine === null) return;

    if (inBlockComment) {
      const close = line.indexOf("*/");
      if (close === -1) return;
      inBlockComment = false;
      const tail = stripTrailingComment(line.slice(close + 2), markers, langTag);
      if (tail.trim()) out.push(tail);
      return;
    }

    if (!scanState.templateOpen && isCommentOnlyLine(codeLine, markers)) return;

    if (blockComments) {
      const open = findBlockCommentStart(codeLine, markers, langTag, scanState);
      if (open !== -1) {
        const close = codeLine.indexOf("*/", open + 2);
        if (close === -1) {
          inBlockComment = true;
          const kept = stripTrailingComment(codeLine.slice(0, open), markers, langTag, scanState);
          if (kept.trim()) out.push(kept);
          return;
        }
        const merged = `${codeLine.slice(0, open)}${codeLine.slice(close + 2)}`;
        const kept = stripTrailingComment(merged, markers, langTag, scanState);
        if (kept.trim()) out.push(kept);
        return;
      }
    }

    out.push(stripTrailingComment(codeLine, markers, langTag, scanState));
  });

  return out;
}

/** Locate a block comment only before a line comment and outside quoted strings. */
function findBlockCommentStart(line: string, markers: string[], langTag: string, state: { templateOpen: boolean }): number {
  const start = findCommentToken(line, markers, langTag, true, { ...state });
  return start !== -1 && line.startsWith("/*", start) ? start : -1;
}

/** Languages whose triple-quoted strings are documentation (docstrings). */
const DOCSTRING_LANGS = new Set(["python", "py"]);

/**
 * A docstring opens a suite: it is the first statement after a `:` header line,
 * or the first statement of the block. A triple-quoted string used as a value
 * (a line inside a parenthesized assignment, say) opens at a different
 * position, so its text stays code and changing it is still rejected.
 */
function opensSuite(previousMeaningful: string): boolean {
  if (!previousMeaningful) return true;
  return /^(?:async\s+def|def|class)\b.*:\s*$/.test(previousMeaningful);
}

/**
 * Flag the lines that belong to a docstring. A docstring is documentation, the
 * same as a comment, so its text may be localized while the code around it must
 * not change.
 */
function stripDocstringText(lines: string[], langTag: string): (string | null)[] {
  if (!DOCSTRING_LANGS.has(langTag.toLowerCase())) return [...lines];
  const result: (string | null)[] = [];
  let open: string | null = null;
  let openAt = -1;
  let previousMeaningful = "";

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    const trimmed = line.trimStart();

    if (open) {
      const close = line.indexOf(open);
      if (close === -1) result.push(null);
      else {
        const suffix = line.slice(close + open.length);
        if (!/^\s*(?:#.*)?$/.test(suffix)) {
          for (let from = openAt; from <= index; from += 1) result[from] = lines[from] as string;
        } else {
          result.push(`${line.slice(0, line.length - trimmed.length)}${open}${suffix}`);
        }
        open = null;
        openAt = -1;
      }
      continue;
    }

    if (opensSuite(previousMeaningful)) {
      const delimiters = ['"""', "'''"];
      const delim = delimiters.find((candidate) => trimmed.startsWith(candidate));
      if (delim) {
        const close = trimmed.indexOf(delim, delim.length);
        const prefix = line.slice(0, line.length - trimmed.length);
        if (close === -1) {
          result.push(`${prefix}${delim}`);
          open = delim;
          openAt = index;
        } else {
          const suffix = trimmed.slice(close + delim.length);
          result.push(/^\s*(?:#.*)?$/.test(suffix)
            ? `${prefix}${delim}${delim}${suffix}`
            : line);
        }
        continue;
      }
    }

    result.push(line);
    if (trimmed && !trimmed.startsWith("#")) previousMeaningful = trimmed;
  }

  return result;
}

export function docstringLineFlags(lines: string[], langTag: string): boolean[] {
  const flags = lines.map(() => false);
  if (!DOCSTRING_LANGS.has(langTag.toLowerCase())) return flags;
  let open: string | null = null;
  let openAt = -1;
  let previousMeaningful = "";
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    const trimmed = line.trimStart();
    if (open) {
      const close = line.indexOf(open);
      if (close !== -1) {
        if (/^\s*(?:#.*)?$/.test(line.slice(close + open.length))) {
          for (let from = openAt; from <= index; from += 1) flags[from] = true;
        }
        open = null;
        openAt = -1;
      }
      continue;
    }
    if (opensSuite(previousMeaningful)) {
      const delim = ['"""', "'''"].find((candidate) => trimmed.startsWith(candidate));
      if (delim) {
        const close = trimmed.indexOf(delim, delim.length);
        if (close === -1) {
          open = delim;
          openAt = index;
        } else if (/^\s*(?:#.*)?$/.test(trimmed.slice(close + delim.length))) {
          flags[index] = true;
        }
        continue;
      }
    }
    if (trimmed && !trimmed.startsWith("#")) previousMeaningful = trimmed;
  }
  return flags;
}

/**
 * A translated fenced block passes when its language tag and every code line
 * match the English block byte-for-byte. Comments are excluded: they are
 * documentation and are allowed to be localized.
 */
export function codeBlocksMatch(enBlock: string, translatedBlock: string): boolean {
  const enLines = enBlock.split("\n");
  const trLines = translatedBlock.split("\n");
  if (enLines[0] !== trLines[0] || enLines.at(-1) !== trLines.at(-1)) return false;
  const enLang = codeFenceLang(enBlock);
  const trLang = codeFenceLang(translatedBlock);
  if (enLang !== trLang) return false;
  const enCode = codeSignature(enBlock, enLang);
  const trCode = codeSignature(translatedBlock, trLang);
  if (enCode.length !== trCode.length) return false;
  return enCode.every((line, index) => line === trCode[index]);
}

function isH2SectionLine(line: string, inFence: boolean): boolean {
  return !inFence && H2_HEADING_RE.test(line);
}

export function parseHeadingSections(body: string): ContentBlock[] {
  const lines = body.split("\n");
  const blocks: ContentBlock[] = [];
  let introLines: string[] = [];
  let current: ContentBlock | null = null;
  let inFence = false;

  for (const line of lines) {
    inFence = toggleFence(line, inFence);
    if (isH2SectionLine(line, inFence)) {
      if (current) {
        blocks.push({ ...current, content: current.content.trimEnd() });
      } else if (introLines.length > 0) {
        const intro = introLines.join("\n").trimEnd();
        if (intro.length > 0) {
          blocks.push({ label: "_intro", content: intro });
        }
        introLines = [];
      }
      current = { label: line.slice(3).trim(), content: line };
    } else if (current) {
      current.content += `\n${line}`;
    } else {
      introLines.push(line);
    }
  }

  if (current) {
    blocks.push({ ...current, content: current.content.trimEnd() });
  } else if (introLines.length > 0) {
    const intro = introLines.join("\n").trimEnd();
    if (intro.length > 0) {
      blocks.push({ label: "_intro", content: intro });
    }
  }

  return blocks;
}

/** Split target body into the same number of positional sections as English. */
export function parseTargetSectionsByIndex(body: string, enBlockCount: number): string[] {
  const enBlocks = parseHeadingSections(body);
  if (enBlocks.length === enBlockCount) {
    return enBlocks.map((b) => b.content);
  }

  // Fallback: positional split using English block structure markers
  const sections: string[] = [];
  const lines = body.split("\n");
  let introLines: string[] = [];
  let currentLines: string[] = [];
  let h2Count = 0;
  let inFence = false;
  let hasIntro = body.trim().length > 0 && !H2_HEADING_RE.test(lines.find((l) => l.trim()) ?? "");

  for (const line of lines) {
    inFence = toggleFence(line, inFence);
    if (isH2SectionLine(line, inFence)) {
      if (h2Count === 0 && introLines.length > 0) {
        sections.push(introLines.join("\n").trimEnd());
        introLines = [];
        hasIntro = true;
      } else if (currentLines.length > 0) {
        sections.push(currentLines.join("\n").trimEnd());
      }
      currentLines = [line];
      h2Count++;
    } else if (h2Count === 0 && !hasIntro) {
      currentLines.push(line);
    } else if (h2Count === 0) {
      introLines.push(line);
    } else {
      currentLines.push(line);
    }
  }

  if (introLines.length > 0) {
    sections.unshift(introLines.join("\n").trimEnd());
  }
  if (currentLines.length > 0) {
    sections.push(currentLines.join("\n").trimEnd());
  }

  // Pad with empty strings if target is shorter
  while (sections.length < enBlockCount) {
    sections.push("");
  }
  return sections.slice(0, enBlockCount);
}

/**
 * Map localized target sections back to their stable English labels.
 *
 * Target H2 text is translated, so the labels stored in frontmatter are the
 * only reliable identity. Refuse a partial positional mapping when the target
 * section count differs from the stored label count. In that case, callers
 * must treat the structure as incomplete and re-translate instead of borrowing
 * content from a neighboring section.
 */
export function mapTargetSectionsByStoredLabels(
  body: string,
  storedLabels: string[]
): Map<string, string> {
  const targetSections = parseHeadingSections(body);
  if (targetSections.length !== storedLabels.length) {
    return new Map();
  }

  const introIndex = storedLabels.indexOf("_intro");
  if (introIndex !== -1 && targetSections[introIndex]?.label !== "_intro") {
    return new Map();
  }

  return new Map(
    storedLabels.map((label, index) => [label, targetSections[index]!.content])
  );
}

export function countH2Sections(body: string): number {
  let inFence = false;
  let count = 0;
  for (const line of body.split("\n")) {
    inFence = toggleFence(line, inFence);
    if (isH2SectionLine(line, inFence)) count++;
  }
  return count;
}

export function shouldAutoChunk(body: string, autoChunk?: AutoChunkConfig): boolean {
  const minChars = autoChunk?.min_body_chars ?? 10_000;
  const minSections = autoChunk?.min_sections ?? 4;
  const sectionCount = countH2Sections(body);
  return body.length >= minChars && sectionCount >= minSections;
}

// ---------------------------------------------------------------------------
// update_blocks — changelog <Update> elements
// ---------------------------------------------------------------------------

export function parseUpdateBlocks(body: string): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const re = /<Update\s+label="([^"]+)"[^>]*>[\s\S]*?<\/Update>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body)) !== null) {
    blocks.push({ label: match[1]!, content: match[0] });
  }
  return blocks;
}

/** Month name to number, accepting full (`November`) and short (`Nov`) forms. */
const CHANGELOG_MONTH_INDEX: Record<string, number> = {};
for (const [i, name] of [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
].entries()) {
  CHANGELOG_MONTH_INDEX[name.toLowerCase()] = i + 1;
  CHANGELOG_MONTH_INDEX[name.slice(0, 3).toLowerCase()] = i + 1;
}

/**
 * Parse a changelog label into sortable numeric segments.
 * Version labels (`v0.25.1`) -> `[0, 25, 1]`; date labels such as
 * `Nov 29, 2026 · Router` -> `[2026, 11, 29]`, so both sort newest first.
 */
export function parseChangelogVersion(label: string): number[] {
  const m = label.match(/^v?(\d+(?:\.\d+)*)/i);
  if (m) return m[1]!.split(".").map((n) => Number(n));
  const d = label.match(/\b([A-Za-z]{3,9})\s+(\d{1,2}),\s*(\d{4})\b/);
  if (d) {
    const month = CHANGELOG_MONTH_INDEX[d[1]!.toLowerCase()];
    if (month) return [Number(d[3]), month, Number(d[2])];
  }
  return [];
}

/** Descending semver compare for changelog `<Update label="…">` values (newest first). */
export function compareChangelogVersionsDesc(a: string, b: string): number {
  const pa = parseChangelogVersion(a);
  const pb = parseChangelogVersion(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return db - da;
  }
  return b.localeCompare(a);
}

export function canonicalChangelogLabelOrder(labels: string[]): string[] {
  return [...labels].sort(compareChangelogVersionsDesc);
}

export function sortUpdateBlocksByVersion(blocks: ContentBlock[]): ContentBlock[] {
  return [...blocks].sort((a, b) => compareChangelogVersionsDesc(a.label, b.label));
}

export function orderSlotsForStrategy(strategy: ChunkStrategy, slots: BlockSlot[]): BlockSlot[] {
  if (strategy !== "update_blocks") return slots;
  return [...slots].sort((a, b) => compareChangelogVersionsDesc(a.label, b.label));
}

export function canonicalBlockLabelOrder(
  strategy: ChunkStrategy,
  labels: string[]
): string[] {
  return strategy === "update_blocks" ? canonicalChangelogLabelOrder(labels) : labels;
}

export function changelogLabelHash(blocks: ContentBlock[]): string {
  const labels = canonicalChangelogLabelOrder(blocks.map((b) => b.label));
  return blockHash(labels.join("|"));
}

const EN_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const ES_MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const DE_MONTH_NAMES = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
] as const;

const RU_MONTH_NAMES = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
] as const;

const EN_DATE_DESC_RE =
  /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})$/;

export function parseEnglishChangelogDate(
  date: string
): { year: number; month: number; day: number } | null {
  const m = date.trim().match(EN_DATE_DESC_RE);
  if (!m) return null;
  const month = EN_MONTH_NAMES.indexOf(m[1] as (typeof EN_MONTH_NAMES)[number]) + 1;
  if (month <= 0) return null;
  return { year: Number(m[3]), month, day: Number(m[2]) };
}

/** Localized `<Update description="…">` date for es / ja / ko / ru / zh. */
export function formatChangelogDateForLang(
  year: number,
  month: number,
  day: number,
  lang: string
): string {
  switch (lang) {
    case "ja":
    case "zh":
      return `${year}年${month}月${day}日`;
    case "ko":
      return `${year}년 ${month}월 ${day}일`;
    case "es":
      return `${day} de ${ES_MONTH_NAMES[month - 1]} de ${year}`;
    case "de":
      return `${day}. ${DE_MONTH_NAMES[month - 1]} ${year}`;
    case "ru":
      return `${day} ${RU_MONTH_NAMES[month - 1]} ${year}`;
    default:
      return `${EN_MONTH_NAMES[month - 1]} ${day}, ${year}`;
  }
}

export function localizeEnglishChangelogDate(date: string, lang: string): string {
  const parsed = parseEnglishChangelogDate(date);
  if (!parsed || lang === "en") return date;
  return formatChangelogDateForLang(parsed.year, parsed.month, parsed.day, lang);
}

export function extractUpdateDescription(updateBlock: string): string | null {
  return updateBlock.match(/<Update\s+[^>]*description="([^"]+)"/)?.[1] ?? null;
}

/** Replace description with locale date derived from the English source block. */
export function syncUpdateBlockDescription(
  translatedBlock: string,
  enBlock: ContentBlock,
  langCode: string
): string {
  const enDesc = extractUpdateDescription(enBlock.content);
  if (!enDesc || langCode === "en") return translatedBlock;
  const localized = localizeEnglishChangelogDate(enDesc, langCode);
  if (localized === enDesc) return translatedBlock;
  return translatedBlock.replace(
    /(<Update\s+[^>]*description=")([^"]+)(")/,
    `$1${localized}$3`
  );
}

export function applyChangelogBlockLocalizations(
  slots: BlockSlot[],
  enBlocks: ContentBlock[],
  langCode: string
): BlockSlot[] {
  if (langCode === "en") return slots;
  const enByLabel = new Map(enBlocks.map((b) => [b.label, b]));
  return slots.map((s) => {
    const enBlock = enByLabel.get(s.label);
    if (!s.content || !enBlock) return s;
    return {
      label: s.label,
      content: syncUpdateBlockDescription(s.content, enBlock, langCode),
    };
  });
}

export function hasChangelogDateDrift(
  enContent: string,
  targetContent: string,
  langCode: string
): boolean {
  if (langCode === "en") return false;
  const enDoc = parseDocument(enContent, "update_blocks");
  const targetDoc = parseDocument(targetContent, "update_blocks");
  const targetByLabel = new Map(targetDoc.blocks.map((b) => [b.label, b]));
  for (const enBlock of enDoc.blocks) {
    const enDesc = extractUpdateDescription(enBlock.content);
    if (!enDesc) continue;
    const expected = localizeEnglishChangelogDate(enDesc, langCode);
    // Range descriptions ("Week of November 8 to 14, 2026") have no single
    // localized date form, so a translated wording is not drift.
    if (expected === enDesc) continue;
    const targetBlock = targetByLabel.get(enBlock.label);
    if (!targetBlock) continue;
    const actual = extractUpdateDescription(targetBlock.content) ?? "";
    if (actual !== expected) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Document parsing / serialization
// ---------------------------------------------------------------------------

export function parseDocument(content: string, strategy: ChunkStrategy): ParsedDocument {
  const { frontmatter, body } = parseFrontmatterAndBody(content);
  const blocks =
    strategy === "update_blocks" ? parseUpdateBlocks(body) : parseHeadingSections(body);
  return { frontmatter, blocks };
}

export function serializeChunkedDocument(
  frontmatter: string,
  slots: BlockSlot[],
  fileHash: string,
  enRel: string,
  blockHashes: Record<string, string>,
  strategy: ChunkStrategy
): string {
  const ordered = orderSlotsForStrategy(strategy, slots);
  const body = ordered
    .map((s) => s.content)
    .filter((c): c is string => c !== null)
    .join("\n\n");
  const labelOrder = ordered.map((s) => s.label);
  const raw = `${frontmatter}\n${body}\n`;
  return setChunkedTranslationMeta(raw, fileHash, enRel, blockHashes, labelOrder);
}

/** Rebuild changelog body with `<Update>` blocks in descending semver order. */
export function serializeUpdateBlocksDocument(
  frontmatter: string,
  blocks: ContentBlock[]
): string {
  const body = sortUpdateBlocksByVersion(blocks)
    .map((b) => b.content)
    .join("\n\n");
  return `${frontmatter}\n${body}\n`;
}

export function getSectionSyncStatus(
  enContent: string,
  existingContent: string,
  strategy: ChunkStrategy,
  force: boolean,
  langCode?: string
): SectionSyncStatus {
  const enDoc = parseDocument(enContent, strategy);
  const enHashes = documentBlockHashes(enDoc.blocks);

  if (force) {
    return {
      upToDate: false,
      pendingBlocks: enDoc.blocks.map((b) => b.label),
      needsFrontmatter: true,
    };
  }

  if (!existingContent.trim()) {
    return {
      upToDate: false,
      pendingBlocks: enDoc.blocks.map((b) => b.label),
      needsFrontmatter: true,
    };
  }

  const existingDoc = parseDocument(existingContent, strategy);

  const existingFmBody = parseFrontmatterAndBody(existingContent).frontmatter
    .replace(/^---\n/, "")
    .replace(/\n---$/, "");
  const storedLabels = parseBlockHashLabelOrderFromFrontmatter(existingFmBody);
  const enLabels = canonicalBlockLabelOrder(
    strategy,
    enDoc.blocks.map((b) => b.label)
  );
  const hasOrderDrift = blockHashLabelOrderDrifts(enLabels, storedLabels);

  if (strategy === "update_blocks") {
    const storedHashes = parseBlockHashesFromFrontmatter(existingFmBody);
    const existingLabels = new Set(existingDoc.blocks.map((b) => b.label));
    const pendingBlocks = enDoc.blocks
      .filter((b) => {
        if (!existingLabels.has(b.label)) return true;
        return storedHashes[b.label] !== enHashes[b.label];
      })
      .map((b) => b.label);
    const hasStructureDrift = Object.keys(storedHashes).some((k) => !(k in enHashes));
    const hasDateDrift = langCode
      ? hasChangelogDateDrift(enContent, existingContent, langCode)
      : false;
    return {
      upToDate:
        pendingBlocks.length === 0 &&
        !hasOrderDrift &&
        !hasDateDrift &&
        !hasStructureDrift,
      pendingBlocks,
      needsFrontmatter:
        existingDoc.blocks.length === 0 || Object.keys(storedHashes).length === 0,
      needsReserialize:
        pendingBlocks.length === 0 &&
        (hasOrderDrift || hasDateDrift || hasStructureDrift),
    };
  }

  const storedHashes = parseBlockHashesFromFrontmatter(existingFmBody);
  const targetByStoredLabel = mapTargetSectionsByStoredLabels(
    parseFrontmatterAndBody(existingContent).body,
    storedLabels
  );
  const targetStructureComplete =
    storedLabels.length > 0 && targetByStoredLabel.size === storedLabels.length;

  const pendingBlocks = enDoc.blocks
    .filter(
      (b) =>
        !targetStructureComplete ||
        !targetByStoredLabel.get(b.label)?.trim() ||
        storedHashes[b.label] !== enHashes[b.label]
    )
    .map((b) => b.label);

  const hasStructureDrift = Object.keys(storedHashes).some((k) => !(k in enHashes));

  return {
    upToDate:
      targetStructureComplete &&
      pendingBlocks.length === 0 &&
      !hasStructureDrift &&
      !hasOrderDrift,
    pendingBlocks,
    needsFrontmatter: Object.keys(storedHashes).length === 0,
    needsReserialize:
      targetStructureComplete &&
      pendingBlocks.length === 0 &&
      (hasStructureDrift || hasOrderDrift),
  };
}

export function resolveChunkStrategy(
  relPath: string,
  enBody: string,
  chunkedFiles: ChunkedFileConfig[],
  autoChunk?: AutoChunkConfig
): ChunkStrategy | null {
  const normalized = relPath.replace(/\\/g, "/");
  const configured = chunkedFiles.find((c) => c.path.replace(/\\/g, "/") === normalized);
  if (configured) return configured.strategy;
  if (shouldAutoChunk(enBody, autoChunk)) return "heading_sections";
  return null;
}

export function countTagOpens(content: string, tag: string): number {
  const re = new RegExp(`<${tag}\\b`, "g");
  return (content.match(re) ?? []).length;
}

export function countTagCloses(content: string, tag: string): number {
  const re = new RegExp(`</${tag}>`, "g");
  return (content.match(re) ?? []).length;
}

export function hasUnclosedCodeFence(content: string): boolean {
  let inFence = false;
  for (const line of content.split("\n")) {
    inFence = toggleFence(line, inFence);
  }
  return inFence;
}

export function countNonEmptyLines(content: string): number {
  return content.split("\n").filter((l) => l.trim().length > 0).length;
}

/**
 * Split a Mintlify `<Tabs>` region into pieces that concatenate to `content`.
 * Returns null when fewer than two `<Tab>` children are present.
 */
export function splitByMintlifyTabs(content: string): string[] | null {
  const openMatch = content.match(/<Tabs\b[^>]*>/);
  if (!openMatch || openMatch.index === undefined) return null;
  const openEnd = openMatch.index + openMatch[0].length;
  const closeIdx = content.indexOf("</Tabs>", openEnd);
  if (closeIdx < 0) return null;

  const prefix = content.slice(0, openEnd);
  const inner = content.slice(openEnd, closeIdx);
  const suffix = content.slice(closeIdx);

  const tabRe = /[ \t]*<Tab\b[^>]*>[\s\S]*?<\/Tab>/g;
  const matches = [...inner.matchAll(tabRe)];
  if (matches.length < 2) return null;

  const firstIdx = matches[0]!.index!;
  const pieces: string[] = [prefix + inner.slice(0, firstIdx)];

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]!;
    const start = m.index!;
    const nextStart = i + 1 < matches.length ? matches[i + 1]!.index! : inner.length;
    pieces.push(inner.slice(start, nextStart));
  }

  pieces[pieces.length - 1] = pieces[pieces.length - 1]! + suffix;

  if (pieces.join("") !== content) return null;
  return pieces;
}

const H3_HEADING_RE = /^### (?![#])/;

function isH3SectionLine(line: string, inFence: boolean): boolean {
  return !inFence && H3_HEADING_RE.test(line);
}

/**
 * Split on `###` subheadings. First piece keeps everything before the first `###`
 * (including a leading `##`). Returns null when fewer than two `###` exist.
 * Pieces concatenate with `""` back to `content`.
 */
export function splitByH3Subheadings(content: string): string[] | null {
  const lines = content.split("\n");
  let h3Count = 0;
  let inFence = false;
  for (const line of lines) {
    inFence = toggleFence(line, inFence);
    if (isH3SectionLine(line, inFence)) h3Count++;
  }
  if (h3Count < 2) return null;

  const pieces: string[] = [];
  let current: string[] = [];
  inFence = false;
  let seenH3 = false;

  for (const line of lines) {
    inFence = toggleFence(line, inFence);
    if (isH3SectionLine(line, inFence) && seenH3) {
      // Keep the newline that separated the previous last line from this heading.
      pieces.push(current.join("\n") + "\n");
      current = [line];
    } else {
      if (isH3SectionLine(line, inFence)) seenH3 = true;
      current.push(line);
    }
  }
  if (current.length > 0) pieces.push(current.join("\n"));
  if (pieces.length < 2) return null;
  if (pieces.join("") !== content) return null;
  return pieces;
}

/**
 * Soft-split without cutting inside fenced code. Prefer blank-line boundaries.
 * Pieces concatenate with `""` back to `content`.
 */
export function softSplitByBudget(content: string, maxChars: number): string[] {
  if (content.length <= maxChars) return [content];

  const lines = content.split("\n");
  const pieces: string[] = [];
  let current: string[] = [];
  let currentLen = 0;
  let inFence = false;

  const flush = (withTrailingNewline: boolean) => {
    if (current.length === 0) return;
    const joined = current.join("\n");
    pieces.push(withTrailingNewline ? `${joined}\n` : joined);
    current = [];
    currentLen = 0;
  };

  for (const line of lines) {
    const extra = current.length > 0 ? 1 : 0;
    const lineLen = line.length + extra;
    if (!inFence && currentLen > 0 && currentLen + lineLen > maxChars) {
      flush(true);
    }
    current.push(line);
    currentLen = current.length === 1 ? line.length : currentLen + 1 + line.length;
    inFence = toggleFence(line, inFence);
  }
  flush(false);
  if (pieces.length === 0) return [content];
  if (pieces.join("") !== content) {
    // Fallback: avoid corrupting content if accounting drifts.
    return [content];
  }
  return pieces;
}

function splitOversizedWithoutTabs(content: string, maxChars: number): string[] {
  const byH3 = splitByH3Subheadings(content);
  if (byH3 && byH3.length > 1) {
    return byH3.flatMap((p) =>
      p.length > maxChars ? softSplitByBudget(p, maxChars) : [p]
    );
  }
  return softSplitByBudget(content, maxChars);
}

/**
 * Split an oversized H2 block for API calls only. Pieces concatenate to `content`.
 * Prefer Mintlify Tabs, then `###`, then fence-safe size splits.
 */
export function splitOversizedBlock(
  content: string,
  maxChars: number = DEFAULT_MAX_BLOCK_CHARS
): string[] {
  if (content.length <= maxChars) return [content];

  const byTabs = splitByMintlifyTabs(content);
  if (byTabs && byTabs.length > 1) {
    return byTabs.flatMap((p) =>
      p.length > maxChars ? splitOversizedWithoutTabs(p, maxChars) : [p]
    );
  }
  return splitOversizedWithoutTabs(content, maxChars);
}

export function validateTranslatedBlock(
  strategy: ChunkStrategy,
  enBlock: ContentBlock,
  translated: string,
  options?: { finishReason?: string | null }
): boolean {
  if (!translated.trim()) return false;
  if (options?.finishReason === "length") return false;

  if (strategy === "update_blocks") {
    return translated.includes("<Update");
  }

  if (enBlock.label !== "_intro") {
    // Section blocks must remain level-2 headings (text may be localized).
    if (!/^## (?![#])/.test(translated.trimStart())) return false;
  }

  if (hasUnclosedCodeFence(translated)) return false;

  // Code is executable documentation. Never accept a translation that
  // changes, drops, or truncates a line of code. Comments inside the block are
  // documentation prose, so a localized comment is accepted while a changed,
  // dropped or commented-out code line still fails (see codeBlocksMatch).
  const enCode = extractCodeFences(enBlock.content);
  const translatedCode = extractCodeFences(translated);
  if (
    enCode.length !== translatedCode.length ||
    enCode.some((block, index) => !codeBlocksMatch(block, translatedCode[index] as string))
  ) {
    return false;
  }

  const enTabs = countTagOpens(enBlock.content, "Tab");
  const trTabs = countTagOpens(translated, "Tab");
  if (enTabs >= 2 && trTabs !== enTabs) return false;

  // Splitting a page across API calls hands the model fragments whose outer
  // wrapper can be left open (splitByMintlifyTabs keeps `<Tabs>` in the first
  // piece and `</Tabs>` in the last), so a model may close it on its own. Both
  // sides here are the assembled block, so opens and closes must match exactly:
  // one surplus closer is invalid MDX that mint rejects.
  const enTabsOpens = countTagOpens(enBlock.content, "Tabs");
  const enTabsCloses = countTagCloses(enBlock.content, "Tabs");
  if (
    countTagOpens(translated, "Tabs") !== enTabsOpens ||
    countTagCloses(translated, "Tabs") !== enTabsCloses
  ) {
    return false;
  }
  if (enTabs > 0 && countTagCloses(translated, "Tab") !== trTabs) return false;

  const enLines = countNonEmptyLines(enBlock.content);
  const trLines = countNonEmptyLines(translated);
  // A stopped model response can be syntactically valid but still be severely
  // truncated. Apply the guard to ordinary-sized sections too, not only very
  // long ones. Short sections are exempt because localization can legitimately
  // reduce their line count.
  if (enLines >= 20 && trLines < enLines * 0.6) return false;

  return true;
}

export function missingSectionLabels(
  enBody: string,
  targetBody: string,
  strategy: ChunkStrategy
): string[] {
  if (strategy !== "heading_sections") return [];
  const enBlocks = parseHeadingSections(enBody);
  const targetSections = parseTargetSectionsByIndex(targetBody, enBlocks.length);
  const missing: string[] = [];
  for (let i = 0; i < enBlocks.length; i++) {
    if (!targetSections[i]?.trim()) {
      missing.push(enBlocks[i]!.label);
    }
  }
  return missing;
}
