#!/usr/bin/env bun
/**
 * English-primary MDX translation for ComfyUI docs.
 *
 * Incremental: stores translationSourceHash (SHA-256 of English source, first 8 hex
 * chars) in each translated file's frontmatter. On re-run, skips files whose English
 * source hasn't changed.
 *
 * Translation uses the English source as primary input and passes the existing target-
 * language file (if any) as context so the model can preserve unchanged sections.
 *
 * Skips paths listed in translation-config.json skip_paths (e.g. built-in-nodes).
 *
 * Usage:
 *   npm run translate                              # pages + snippets (default)
 *   npm run translate:dry-run                      # preview pending files
 *   npm run translate -- --lang zh,ja              # specific languages
 *   npm run translate:force                        # re-translate everything
 *   npm run translate:snippets                     # snippets only
 *   npm run translate -- --pages-only              # pages only, skip snippets
 *   npm run translate -- installation/foo.mdx      # specific files
 *   npm run translate -- --with-docs-json          # also sync docs.json nav paths after translate
 *   npm run translate:check-truncation             # scan for truncated translations
 *   npm run translate:repair-truncated -- --lang ko  # re-translate files from truncation log
 *   npm run translate:sync-docs-json -- --lang ko    # sync docs.json paths only (labels preserved)
 *   npm run translate:sync-docs-json -- --translate-nav-labels  # also translate new English nav labels
 *
 * Only the Router model group syncs on a full translation. Site-wide navigation sync
 * is a separate concern (new pages, renames, casing). Use
 * `pnpm translate:sync-docs-json` or pass `--with-docs-json` when the EN nav tree
 * actually changed. `--no-sync-docs-json` skips Router navigation too.
 *
 * Requires Bun: https://bun.sh
 *
 * Environment (.env.local or shell):
 *   TRANSLATE_API_KEY         - API key (primary)
 *   DEEPSEEK_API_KEY          - DeepSeek API key (fallback)
 *   TRANSLATE_CJK_API_KEY     - Fallback API key
 *   DASHSCOPE_API_KEY         - Fallback for Qwen-MT
 *   TRANSLATE_API_BASE_URL    - OpenAI-compatible base URL
 *   TRANSLATE_CJK_BASE_URL    - Fallback base URL
 *   TRANSLATE_API_MODEL       - Model ID (default: qwen-mt-plus)
 *   TRANSLATE_CJK_MODEL       - Fallback model ID
 *   TRANSLATE_CONCURRENCY     - Parallel requests (default: 5)
 */

import { checkLinkBoundaries, protectProseUrls } from "./link-boundaries.ts";
import { readdir, readFile, writeFile, mkdir, rm } from "fs/promises";
import { createHash } from "crypto";
import { join, dirname, relative } from "path";
import {
  readTruncationRepairList,
  scanTruncationIssues,
  writeTruncationReport,
} from "./check-translation-truncation.ts";
import {
  loadI18nConfig,
  REPO_ROOT,
  stripLangPrefix,
  isEnglishPagePath,
  isEnglishSnippetPath,
  localizeMdxPaths,
  parseLangArg as parseLangArgFromConfig,
  TRANSLATE_LOG_DIR,
  TRANSLATE_LOG_REL,
  MISMATCHES_JSON,
  MISMATCHES_TXT,
} from "./i18n-config.mjs";
import {
  syncDocsJsonFile,
  formatNavSyncReport,
} from "./sync-docs-json.mjs";
import {
  loadGlossary,
  selectGlossaryForText,
  buildGlossaryPrompt,
} from "./glossary.mjs";
import {
  type AutoChunkConfig,
  type BlockSlot,
  type ChunkedFileConfig,
  type ChunkStrategy,
  type ContentBlock,
  DEFAULT_MAX_BLOCK_CHARS,
  WHOLE_FILE_PIECE_SPLIT_CHARS,
  aggregateDocumentHash,
  applyChangelogBlockLocalizations,
  changelogLabelHash,
  documentBlockHashes,
  getSectionSyncStatus,
  mapTargetSectionsByStoredLabels,
  parseBlockHashLabelOrderFromFrontmatter,
  parseBlockHashesFromFrontmatter,
  parseDocument,
  parseFrontmatterAndBody,
  parseHeadingSections,
  resolveChunkStrategy,
  serializeChunkedDocument,
  splitOversizedBlock,
  frontmatterMetaPrefix,
  stripTranslationMetaFromFrontmatter,
  syncUpdateBlockDescription,
  validateTranslatedBlock,
} from "./chunked-translate.ts";

// ---------------------------------------------------------------------------
// Load .env.local
// ---------------------------------------------------------------------------

const ROOT = REPO_ROOT;

async function loadEnvLocal() {
  try {
    const content = await readFile(join(ROOT, ".env.local"), "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {}
}
await loadEnvLocal();

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

interface LangConfig {
  code: string;
  name: string;
  dir: string;
  snippets_dir: string;
}

interface TranslationConfig {
  skip_paths: string[];
  chunked_files?: ChunkedFileConfig[];
  auto_chunk?: AutoChunkConfig;
  languages: LangConfig[];
  preserve_terms: string[];
}

const config = loadI18nConfig() as TranslationConfig;
const pathFilterOpts = { languages: config.languages, skip_paths: config.skip_paths };

const firstConfigured = (...values: Array<string | undefined>) =>
  values.find((value) => value?.trim())?.trim();

const BASE_URL =
  firstConfigured(
    process.env.TRANSLATE_API_BASE_URL,
    process.env.TRANSLATE_CJK_BASE_URL
  ) ??
  "https://dashscope-intl.aliyuncs.com/compatible-mode/v1";
const API_KEY =
  firstConfigured(
    process.env.TRANSLATE_API_KEY,
    process.env.DEEPSEEK_API_KEY,
    process.env.TRANSLATE_CJK_API_KEY,
    process.env.DASHSCOPE_API_KEY
  ) ??
  "";
const MODEL =
  firstConfigured(
    process.env.TRANSLATE_API_MODEL,
    process.env.TRANSLATE_CJK_MODEL
  ) ??
  "qwen-mt-plus";
const CONCURRENCY = Number(
  process.env.TRANSLATE_CONCURRENCY ??
    process.env.TRANSLATE_CJK_CONCURRENCY ??
    "5"
);
const IS_QWEN_MT = MODEL.startsWith("qwen-mt");
const MISMATCHES_LOG_PATH = MISMATCHES_TXT;
const MISMATCHES_JSON_PATH = MISMATCHES_JSON;

interface MismatchEntry {
  lang: string;
  enRel: string;
  issues: string[];
}

interface MismatchReport {
  generated: string;
  model: string;
  issueCount: number;
  entries: MismatchEntry[];
}

async function readExistingMismatches(): Promise<MismatchEntry[]> {
  try {
    const raw = await readFile(MISMATCHES_JSON_PATH, "utf-8");
    return (JSON.parse(raw) as MismatchReport).entries;
  } catch {
    return [];
  }
}

/** Merge AI-reported mismatches; drop prior entries for files re-translated in this run. */
async function writeMismatchReport(
  newEntries: MismatchEntry[],
  scannedPairs: { lang: string; enRel: string }[]
): Promise<void> {
  await mkdir(TRANSLATE_LOG_DIR, { recursive: true });

  const pairSet = new Set(scannedPairs.map((p) => `${p.lang}:${p.enRel}`));
  const kept = (await readExistingMismatches()).filter(
    (e) => !pairSet.has(`${e.lang}:${e.enRel}`)
  );
  const merged = [...kept, ...newEntries.filter((e) => e.issues.length > 0)];

  const report: MismatchReport = {
    generated: new Date().toISOString(),
    model: MODEL,
    issueCount: merged.length,
    entries: merged,
  };

  await writeFile(MISMATCHES_JSON_PATH, `${JSON.stringify(report, null, 2)}\n`);

  const lines = [
    "# Translation review notes (not committed to git)",
    "",
    `Generated: ${report.generated}`,
    `Model: ${MODEL}`,
    `Files with notes: ${merged.length}`,
    "",
    "AI-reported semantic issues from `npm run translate` (not from truncation scan).",
    "Only written when the model appends `=== MISMATCHES ===` to its output.",
    "Path localization (/zh/, /ja/, /ko/, snippets) may appear here but is often expected.",
    "",
    `See also: \`${TRANSLATE_LOG_REL}/truncation-issues.txt\` (structural cuts — unclosed fences, short body).`,
    "",
    "---",
    "",
  ];

  if (merged.length === 0) {
    lines.push("_No mismatch notes on record._", "");
  } else {
    for (const { enRel, lang, issues } of merged) {
      lines.push(`## [${lang}] ${enRel}`);
      for (const issue of issues) lines.push(`- ${issue}`);
      lines.push("");
    }
  }

  await writeFile(MISMATCHES_LOG_PATH, lines.join("\n"));
}
const SKIP_PATHS: string[] = config.skip_paths ?? ["built-in-nodes"];
const CHUNKED_FILES: ChunkedFileConfig[] = config.chunked_files ?? [];
const AUTO_CHUNK: AutoChunkConfig | undefined = config.auto_chunk;
const PRESERVE_TERMS: string[] = config.preserve_terms ?? [];

function resolveFileChunkStrategy(relPath: string, enContent: string): ChunkStrategy | null {
  const { body } = parseFrontmatterAndBody(enContent);
  return resolveChunkStrategy(relPath, body, CHUNKED_FILES, AUTO_CHUNK);
}

/** Per-language glossary (en term → preferred target term), loaded once per code. */
const glossaryCache = new Map<string, ReturnType<typeof loadGlossary>>();
function getGlossary(langCode: string): ReturnType<typeof loadGlossary> {
  let g = glossaryCache.get(langCode);
  if (!g) {
    g = loadGlossary(langCode);
    glossaryCache.set(langCode, g);
  }
  return g;
}

/** Build the preferred-terminology prompt block for the terms present in enText. */
function glossaryBlockFor(enText: string, lang: LangConfig): string {
  const terms = selectGlossaryForText(enText, getGlossary(lang.code));
  return buildGlossaryPrompt(terms, lang.name);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** SHA-256 hash of English source only, truncated to 8 hex chars */
function sourceHash(en: string): string {
  return createHash("sha256").update(en).digest("hex").slice(0, 8);
}

/** Extract translationSourceHash from frontmatter or snippet HTML comment */
function getExistingHash(content: string): string | null {
  const fmMatch = content.match(/translationSourceHash:\s*"?([a-f0-9]{8})"?/);
  if (fmMatch) return fmMatch[1] ?? null;
  const mdxComment = content.match(/\{\/\*\s*translationSourceHash:\s*([a-f0-9]{8})\s*\*\/\}/);
  if (mdxComment) return mdxComment[1] ?? null;
  const htmlComment = content.match(/<!--\s*translationSourceHash:\s*([a-f0-9]{8})\s*-->/);
  return htmlComment?.[1] ?? null;
}

/** Remove AI mismatch notes that leaked into YAML (orphan list items, field suffixes). */
function sanitizeFrontmatterBody(body: string): string {
  const lines = body.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "translationMismatches:") {
      while (i + 1 < lines.length && /^  - /.test(lines[i + 1])) i++;
      continue;
    }
    if (/^  - "/.test(line)) continue;
    if (/^[^:]+:\s*.+\s+"description"\s*$/.test(line) && !line.startsWith("description:")) {
      out.push(line.replace(/\s+"description"\s*$/, ""));
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

function sanitizeMdxFrontmatter(content: string): string {
  const fmMatch = content.match(/^(---\n)([\s\S]*?)(\n---)/);
  if (!fmMatch) return content;
  const [, open, body, close] = fmMatch;
  const sanitized = sanitizeFrontmatterBody(body);
  if (sanitized === body) return content;
  return `${open}${sanitized}${close}${content.slice(fmMatch[0].length)}`;
}

function stripAndSanitizeTranslationMeta(body: string): string {
  return sanitizeFrontmatterBody(stripTranslationMetaFromFrontmatter(body));
}

/** Inject or update translation metadata in frontmatter (hash only — mismatches go to .github/i18n-logs/translate/) */
function setTranslationMeta(content: string, hash: string, enPath: string): string {
  const metaBlock = [`translationSourceHash: ${hash}`, `translationFrom: ${enPath}`].join("\n");

  const fmMatch = content.match(/^(---\n)([\s\S]*?)(\n---)/);
  if (!fmMatch) {
    return `---\n${metaBlock}\n---\n${content}`;
  }
  const [, open, body, close] = fmMatch;
  const rest = content.slice(fmMatch[0].length);
  const cleaned = stripAndSanitizeTranslationMeta(body);

  return `${frontmatterMetaPrefix(open, cleaned)}${metaBlock}${close}${rest}`;
}

/** Set hash on snippet files (no frontmatter) via HTML comment */
function setSnippetHash(content: string, hash: string): string {
  const stripped = content
    .replace(/\{\/\*\s*translationSourceHash:\s*[a-f0-9]{8}\s*\*\/\}\n?/, "")
    .replace(/<!--\s*translationSourceHash:\s*[a-f0-9]{8}\s*-->\n?/, "");
  return `{/* translationSourceHash: ${hash} */}\n${stripped}`;
}

async function readFileOr(path: string, fallback = ""): Promise<string> {
  try {
    return await readFile(path, "utf-8");
  } catch {
    return fallback;
  }
}

async function collectMdx(dir: string): Promise<string[]> {
  const results: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectMdx(full)));
    } else if (entry.name.endsWith(".mdx")) {
      results.push(full);
    }
  }
  return results;
}

function parseLangArg(args: string[]): LangConfig[] {
  try {
    return parseLangArgFromConfig(args, config.languages) as LangConfig[];
  } catch (err: unknown) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Translation API
// ---------------------------------------------------------------------------

interface TranslationResult {
  content: string;
  mismatches: string[];
  finishReason: string | null;
}

interface ApiCallResult {
  content: string;
  finishReason: string | null;
}

function extractMismatches(text: string): { clean: string; mismatches: string[] } {
  const sepIdx = text.indexOf("=== MISMATCHES ===");
  if (sepIdx !== -1) {
    const clean = text.slice(0, sepIdx).trimEnd();
    const mismatchBlock = text.slice(sepIdx + "=== MISMATCHES ===".length).trim();
    const mismatches = mismatchBlock
      .split("\n")
      .map((l) => l.replace(/^[-*]\s*/, "").trim())
      .filter((l) => l.length > 0);
    return { clean, mismatches };
  }
  const mismatches: string[] = [];
  const re = /<!-- MISMATCH: (.*?) -->/g;
  let m;
  while ((m = re.exec(text)) !== null) mismatches.push(m[1]);
  const clean = text.replace(/\s*<!-- MISMATCH:[\s\S]*?-->\s*/g, "\n").trimStart();
  return { clean, mismatches };
}

async function callApi(
  messages: { role: string; content: string }[],
  extraBody: Record<string, unknown> = {}
): Promise<ApiCallResult> {
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature: 0.3,
      max_tokens: 16384,
      ...extraBody,
    }),
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API ${response.status}: ${err}`);
  }
  const data = (await response.json()) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
  };
  const choice = data.choices?.[0];
  return {
    content: choice?.message?.content ?? "",
    finishReason: choice?.finish_reason ?? null,
  };
}

function buildTranslationInstructions(lang: LangConfig): string {
  const preserveStr = PRESERVE_TERMS.join(", ");
  return [
    `Translate the English source into ${lang.name}.`,
    "The English source is authoritative — always follow it for meaning.",
    "If a current translation is provided, use it as context: preserve wording where the English is unchanged; only update sections that differ from the English.",
    "Keep Markdown reference definitions and their reference IDs unchanged. Do not expand repeated references into inline links.",
    "Keep external URLs unchanged. Preserve Markdown link destinations and translate only their labels. Keep punctuation and particles outside URLs.",
    "Preserve ALL MDX/JSX syntax exactly: component tags, import statements, code blocks, URLs, frontmatter YAML structure.",
    "Preserve every inline code span and numeric value exactly as written. They may contain model IDs, prices, API fields, or version numbers.",
    "For Markdown headings, preserve custom anchor syntax like {#workflow-id} exactly. Never convert it to visible inline code such as (`workflow_id`). The {#...} anchor must remain outside the translated heading text.",
    "DO translate: title, description, sidebarTitle in frontmatter; all prose; Card title/children text; table content; list items.",
    "Do NOT translate or rewrite code inside ``` fenced blocks: identifiers, keywords, string literals, numeric values, indentation, blank lines, the language tag and the closing fence must stay byte-for-byte identical to the English source.",
    "DO translate the text of code comments inside ``` fenced blocks, both whole-line comments and trailing comments that follow code, keeping each comment on the same line and in the same position as the English source. Python docstrings (a triple-quoted string that opens a def, class or module) are documentation too: translate their text. Never translate or alter a shebang line (`#!...`), a string literal used as a value, a variable name, or any code token. Translate all other prose outside fenced blocks.",
    preserveStr ? `Do NOT translate these technical terms: ${preserveStr}` : "",
    "API literals in prose are values, not prose. When a line labels a value the caller sends (booleans `true`/`false`, enums such as `auto`, `disabled`, `standard`, `fast`, `mp4`, `mov`, JSON keys, model ids, endpoint paths), keep that value byte-for-byte identical to the English source, keep the label's own punctuation (`:` or `=`) and keep every labelled item on its own line. Translate only the explanation that follows the label.",
    "Translate the heading text itself (`## Schema`, `### Input`, `### Output`, `## Examples`) while keeping any `{#anchor}` exactly as in the English source, and follow the target language's own pages: ja uses スキーマ, 入力, 出力; ko uses 스키마, 입력, 출력; zh uses 输入 and 输出. Chinese model pages conventionally keep `## Schema` in English, so leave that one heading in English for zh.",
    "In Chinese prose use full-width punctuation (，。：；（）) instead of ASCII commas or colons.",
    lang.code === "es"
      ? "For Spanish, write neutral Latin American Spanish in the informal second person (tú), matching the ComfyUI frontend's es locale: `flujo de trabajo` for workflow, `nodo` for node, `Inicia sesión` style imperatives. Localize the section headings as `## Esquema`, `### Entrada` and `### Salida`. Use the inverted opening marks ¿ and ¡ where the sentence needs them."
      : "",
    lang.code === "es"
      ? "Spanish headings use sentence case: capitalize only the first word and proper nouns, product names or UI labels. Never copy English Title Case into a Spanish heading. Start task headings with the infinitive (`Instalar el administrador`, `Guardar y compartir flujos de trabajo`), not the gerund (`Instalando`, `Guardando`), which is an English -ing calque."
      : "",
    lang.code === "es"
      ? "Keep node names, model names and on-screen option labels in their displayed English form (`Load Checkpoint`, `Save Image`, `Preview Image`, `Load Image`, `Reroute`, `Run`, `Run (On Change)`, `Run (Instant)`, `Unsupported Node Packs`, `Install All`, `Apply Changes`, `View in Manager`, `Download`, `Download all`, `Give Feedback`, `Docs`, `Help & Support`, `Stable`, `Latest on GitHub`, `Comfy Cloud ... Text to Video`); translate only the text around them. Use `video`, never `vídeo`. Avoid passive reflexive calques (`se pueden pasar`) and empty `el mismo/la misma` where Spanish reads better with a direct subject."
      : "",
    lang.code === "es"
      ? "Spanish runs 20 to 30 percent longer than English: condense the frontmatter `description` until it is at most 160 characters instead of translating it word for word, and keep the page scope intact."
      : "",
    lang.code === "de"
      ? "For German, use the formal address form (Sie) throughout, matching the ComfyUI frontend's de locale (for example `Sie können`, `Ihr Workflow`). Never use the informal du/dein. Keep the product terms the frontend already established: `Workflow` (not Arbeitsablauf), `Node` and `Nodes` (not Knoten), `Custom Nodes`, `Checkpoint`, `Sampler`, `Prompt`, `Latent`, `Subgraph`, `Canvas`, `Workspace`, `Vorlage` for template, `Warteschlange` for queue, `Seitenleiste` for sidebar, `App-Modus` for app mode. Localize the section headings as `## Schema`, `### Eingaben` and `### Ausgaben`, matching the German node documentation."
      : "",
    lang.code === "de"
      ? "German headings capitalize nouns but must not carry English Title Case: write `## ComfyUI installieren`, not `## ComfyUI Installieren`, and start task headings with the infinitive (`ComfyUI aktualisieren`, `Eigene Nodes installieren`), not a nominalized `Installation von ...` when a verb reads naturally."
      : "",
    lang.code === "de"
      ? "Keep node names, model names and on-screen option labels in their displayed English form (`Load Checkpoint`, `Save Image`, `Preview Image`, `Load Image`, `Reroute`, `Run`, `Run (On Change)`, `Run (Instant)`, `Unsupported Node Packs`, `Install All`, `Apply Changes`, `View in Manager`, `Download`, `Download all`, `Give Feedback`, `Docs`, `Help & Support`, `Stable`, `Latest on GitHub`, `Comfy Cloud ... Text to Video`); translate only the text around them. Never invent a German rendering for a control whose UI text is English."
      : "",
    lang.code === "de"
      ? "German compounds run long: condense the frontmatter `description` until it is at most 160 characters instead of translating it word for word, and keep the page scope intact. Prefer a natural German compound (`Installationsprogramm`) over an English-style hyphen chain, and keep CLI paths, file names, flags and JSON values untouched. Use German quotation marks „…“ for quoted prose."
      : "",
    lang.code === "ru"
      ? "For Russian, use the formal second person (вы/ваш, lowercase in prose), matching the ComfyUI frontend's ru locale. Follow the UI terminology: `рабочий процесс` for workflow, `узел`/`узлы` for node, `пользовательские узлы` for custom nodes, `очередь` for queue, `шаблон` for template, `холст` for canvas, `боковая панель` for sidebar, `рабочее пространство` for workspace, `режим приложения` for app mode, `подграф` for subgraph, `чекпойнт`, `сэмплер`, `промпт`, `латент`, `модель`. Localize the section headings as `## Схема`, `### Входы` and `### Выходы`, matching the Russian node documentation."
      : "",
    lang.code === "ru"
      ? "Russian headings use sentence case; never copy English Title Case. Start task headings with the infinitive (`Установить ComfyUI`, `Обновить ComfyUI`), not a noun phrase, when a verb reads naturally. Keep the grammatical case of a heading consistent with how it is linked to in the same page."
      : "",
    lang.code === "ru"
      ? "Keep node names, model names and on-screen option labels in their displayed English form (`Load Checkpoint`, `Save Image`, `Preview Image`, `Load Image`, `Reroute`, `Run`, `Run (On Change)`, `Run (Instant)`, `Unsupported Node Packs`, `Install All`, `Apply Changes`, `View in Manager`, `Download`, `Download all`, `Give Feedback`, `Docs`, `Help & Support`, `Stable`, `Latest on GitHub`, `Comfy Cloud ... Text to Video`); translate only the text around them. Never invent a Russian rendering for a control whose UI text is English."
      : "",
    lang.code === "ru"
      ? "Russian runs longer than English: condense the frontmatter `description` until it is at most 160 characters instead of translating it word for word, and keep the page scope intact. Use «ёлочки» for quoted prose, keep CLI paths, file names, flags and JSON values untouched, and do not transliterate file names or model ids."
      : "",
    lang.code === "zh"
      ? "Keep terminology consistent: follow the glossary below when it covers a term, and use the same rendering for a term everywhere within the file. Never invent words (for example `fixed` is 固定, not 顶固). Keep the senses of a word apart instead of translating it the same way everywhere: an English `link` that points to a URL or a document is a 链接 (hyperlinks), while a link between nodes in a graph (`LLink`, node connections, canvas wiring) is a 连线."
      : "Keep terminology consistent: follow the glossary below when it covers a term, and use the same rendering for that term everywhere within the file. Never invent words for a term the glossary already covers. Keep the senses of a word apart instead of translating it the same way everywhere: an English `link` that points to a URL or a document is a hyperlink, while a link between nodes in a graph (`LLink`, node connections, canvas wiring) is a connection between nodes. Use the target language's own established wording for both senses and never collapse them into one word.",
    "Preserve the logical direction of every sentence. Negations, conditions and consequences must keep the English polarity: `so it applies here` must never become `so it does not apply here`, and a note that a limit never rejects a real prompt must not read as an instruction to configure it.",
    "If you notice semantic issues in the existing translation relative to the English (wrong meaning, missing section, untranslated prose), note them AFTER the MDX content, separated by a line containing only '=== MISMATCHES ===' followed by one issue per line.",
    "Do NOT report expected localization as issues: /{lang}/ internal links, translated snippet import paths, or other path prefix changes applied for the target locale.",
    "If no issues, output only the translated MDX with no separator.",
    "NEVER use HTML comments in the MDX output.",
    "Use colons (:) or periods (.) instead of em-dashes (\u2014). Avoid em-dashes entirely.",
  ]
    .filter(Boolean)
    .join("\n");
}

async function translateWithQwenMT(
  enText: string,
  existingText: string,
  lang: LangConfig
): Promise<TranslationResult> {
  const parts = [
    "=== English Source (primary) ===",
    enText,
    "",
    buildTranslationInstructions(lang),
  ];
  const glossaryBlock = glossaryBlockFor(enText, lang);
  if (glossaryBlock) parts.push("", glossaryBlock);
  if (existingText.trim()) {
    parts.push(
      "",
      `=== Current ${lang.name} Translation (context — update only what changed in English) ===`,
      existingText
    );
  }

  const apiResult = await callApi(
    [{ role: "user", content: parts.join("\n") }],
    { translation_options: { source_lang: "English", target_lang: lang.name } }
  );
  const { clean, mismatches } = extractMismatches(apiResult.content);
  return { content: clean, mismatches, finishReason: apiResult.finishReason };
}

async function translateWithLLM(
  enText: string,
  existingText: string,
  lang: LangConfig,
  relPath: string
): Promise<TranslationResult> {
  const systemPrompt = `You are an expert translator specializing in ${lang.name} technical documentation for ComfyUI (a node-based AI image generation tool).

${buildTranslationInstructions(lang)}

Output ONLY the translated MDX content.`;

  const userParts = [
    `File: ${relPath}`,
    "",
    "=== English Source ===",
    enText,
  ];
  const glossaryBlock = glossaryBlockFor(enText, lang);
  if (glossaryBlock) userParts.push("", glossaryBlock);
  if (existingText.trim()) {
    userParts.push(
      "",
      `=== Current ${lang.name} Translation (context) ===`,
      existingText
    );
  }
  userParts.push("", `Translate/update to ${lang.name}. Output only the translated MDX.`);

  const apiResult = await callApi([
    { role: "system", content: systemPrompt },
    { role: "user", content: userParts.join("\n") },
  ]);
  const { clean, mismatches } = extractMismatches(apiResult.content);
  return { content: clean, mismatches, finishReason: apiResult.finishReason };
}

/**
 * Translate one English block, sub-chunking oversized content (Tabs / ### / size)
 * so each API call stays under max_block_chars.
 */
async function translateBlockContent(
  enText: string,
  existingText: string,
  lang: LangConfig,
  relPath: string
): Promise<TranslationResult> {
  const maxChars = AUTO_CHUNK?.max_block_chars ?? DEFAULT_MAX_BLOCK_CHARS;
  const enPieces = splitOversizedBlock(enText, maxChars);

  const translateOne = (en: string, existing: string, piecePath: string) =>
    IS_QWEN_MT
      ? translateWithQwenMT(en, existing, lang)
      : translateWithLLM(en, existing, lang, piecePath);

  if (enPieces.length === 1) {
    return translateOne(enText, existingText, relPath);
  }

  console.log(
    `      sub-chunked into ${enPieces.length} pieces (max ${maxChars} chars)`
  );
  const existingPieces = existingText.trim()
    ? splitOversizedBlock(existingText, maxChars)
    : [];
  const aligned = existingPieces.length === enPieces.length;
  if (existingText.trim() && !aligned) {
    console.log(
      `      existing piece count ${existingPieces.length} ≠ ${enPieces.length}; translating pieces without aligned context`
    );
  }

  const outs: string[] = [];
  const mismatches: string[] = [];
  let finishReason: string | null = "stop";

  for (let i = 0; i < enPieces.length; i++) {
    const piece = enPieces[i]!;
    const ex = aligned ? existingPieces[i]! : "";
    console.log(`      piece ${i + 1}/${enPieces.length} (${piece.length} chars)`);
    const result = await translateOne(piece, ex, `${relPath}#piece${i + 1}`);
    mismatches.push(...result.mismatches);
    outs.push(result.content);
    if (result.finishReason === "length") {
      finishReason = "length";
      break;
    }
    if (result.finishReason) finishReason = result.finishReason;
  }

  return {
    content: outs.join(""),
    mismatches,
    finishReason,
  };
}

// ---------------------------------------------------------------------------
// Path mapping
// ---------------------------------------------------------------------------

interface PathMapping {
  enPath: string;
  targetPath: string;
  enRel: string;
  targetRel: string;
}

function makeMapping(lang: LangConfig, relPath: string, snippetsMode: boolean): PathMapping {
  const enRel = stripLangPrefix(relPath, config.languages);
  if (snippetsMode) {
    return {
      enPath: join(ROOT, "snippets", enRel),
      targetPath: join(ROOT, lang.snippets_dir, enRel),
      enRel: `snippets/${enRel}`,
      targetRel: `${lang.snippets_dir}/${enRel}`,
    };
  }
  return {
    enPath: join(ROOT, enRel),
    targetPath: join(ROOT, lang.dir, enRel),
    enRel,
    targetRel: `${lang.dir}/${enRel}`,
  };
}

function cleanModelOutput(text: string): string {
  let output = text;
  output = output.replace(/[\s\S]*?<\/think>\s*/g, "");
  output = output.replace(/^```(?:mdx|markdown)?\n/, "").replace(/\n```$/, "");
  return output;
}

// ---------------------------------------------------------------------------
// Chunked translation (update_blocks | heading_sections)
// ---------------------------------------------------------------------------

async function writeChunkedCheckpoint(
  targetPath: string,
  frontmatter: string,
  slots: BlockSlot[],
  fileHash: string,
  enRel: string,
  blockHashes: Record<string, string>,
  strategy: ChunkStrategy,
  label?: string
): Promise<void> {
  await mkdir(dirname(targetPath), { recursive: true });
  await writeFile(
    targetPath,
    serializeChunkedDocument(frontmatter, slots, fileHash, enRel, blockHashes, strategy)
  );
  if (label) {
    const done = slots.filter((s) => s.content !== null).length;
    console.log(`    Saved ${label} → disk (${done}/${slots.length} blocks)`);
  }
}

async function translateChunkedFile(
  relPath: string,
  lang: LangConfig,
  strategy: ChunkStrategy,
  force: boolean,
  enContent: string,
  existingContent: string,
  enRel: string,
  targetPath: string
): Promise<{
  mismatches: string[];
  status: "translated" | "skipped" | "up-to-date" | "failed";
  blocksTranslated: number;
  output: string | null;
}> {
  const status = getSectionSyncStatus(enContent, existingContent, strategy, force, lang.code);
  if (status.upToDate) {
    return { mismatches: [], status: "up-to-date", blocksTranslated: 0, output: null };
  }

  const enDoc = parseDocument(enContent, strategy);
  const existingDoc = existingContent ? parseDocument(existingContent, strategy) : null;
  const enBlockHashes = documentBlockHashes(enDoc.blocks);
  const fileHash =
    strategy === "update_blocks"
      ? changelogLabelHash(enDoc.blocks)
      : aggregateDocumentHash(enBlockHashes);

  const existingFmBody = existingContent
    ? parseFrontmatterAndBody(existingContent)
        .frontmatter.replace(/^---\n/, "")
        .replace(/\n---$/, "")
    : "";
  const oldBlockHashes = existingFmBody
    ? parseBlockHashesFromFrontmatter(existingFmBody)
    : {};

  const existingByLabel = new Map(
    (existingDoc?.blocks ?? []).map((b) => [b.label, b.content])
  );

  // Use stored label order (from frontmatter) to map EN labels to target section positions.
  // This handles the case where a new H2 section is inserted in the middle of the English
  // source — without this, all target sections after the insertion would shift by one position
  // and the wrong section content would be preserved (e.g. Tencent content replaced by Topaz).
  const storedLabels = existingFmBody
    ? parseBlockHashLabelOrderFromFrontmatter(existingFmBody)
    : [];
  const targetBody = existingContent
    ? parseFrontmatterAndBody(existingContent).body
    : "";
  const targetHeadingSections =
    strategy === "heading_sections" && existingContent
      ? parseHeadingSections(targetBody)
      : [];
  const mappedByStoredLabel =
    strategy === "heading_sections" && existingContent
      ? mapTargetSectionsByStoredLabels(targetBody, storedLabels)
      : new Map<string, string>();
  const existingContentForLabel = new Map<string, string>();
  if (strategy === "heading_sections") {
    if (mappedByStoredLabel.size > 0) {
      for (const [label, content] of mappedByStoredLabel) {
        existingContentForLabel.set(label, content);
      }
    } else if (targetHeadingSections.length !== storedLabels.length) {
      // Section count drift: positional seeding preserves already-translated blocks
      // without borrowing content across a mismatched intro boundary.
      storedLabels.forEach((label, index) => {
        if (index < targetHeadingSections.length) {
          existingContentForLabel.set(label, targetHeadingSections[index]!.content);
        }
      });
    }
  } else {
    for (const [label, content] of existingByLabel) {
      existingContentForLabel.set(label, content);
    }
  }
  const pendingLabels = new Set(
    force ? enDoc.blocks.map((b) => b.label) : status.pendingBlocks
  );

  // Keep old target content in pending slots until a replacement succeeds. This
  // makes checkpoints non-destructive and prevents an interrupted run from
  // dropping all blocks that had not been processed yet.
  const slots: BlockSlot[] = enDoc.blocks.map((b) => {
    const content = existingContentForLabel.get(b.label) ?? null;
    return { label: b.label, content: content?.trim() ? content : null };
  });

  if (status.needsReserialize && status.pendingBlocks.length === 0) {
    if (slots.every((s) => s.content?.trim())) {
      const translatedFrontmatter = existingDoc?.frontmatter ?? enDoc.frontmatter;
      const filledSlots = applyChangelogBlockLocalizations(
        slots.map((s) => ({ label: s.label, content: s.content! })),
        enDoc.blocks,
        lang.code
      );
      const output = serializeChunkedDocument(
        translatedFrontmatter,
        filledSlots,
        fileHash,
        enRel,
        enBlockHashes,
        strategy
      );
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, output);
      console.log(`    Re-serialized (order/date fix, no re-translation)`);
      return {
        mismatches: [],
        status: "translated",
        blocksTranslated: 0,
        output,
      };
    }
  }

  const allMismatches: string[] = [];
  let blocksTranslated = 0;
  let frontmatterDirty = false;
  const hashesForMeta: Record<string, string> = {};
  for (const slot of slots) {
    if (!slot.content?.trim()) continue;
    if (!pendingLabels.has(slot.label)) {
      hashesForMeta[slot.label] = enBlockHashes[slot.label]!;
    } else {
      hashesForMeta[slot.label] = oldBlockHashes[slot.label] ?? retryHash(enBlockHashes[slot.label]!);
    }
  }
  const failedLabels: string[] = [];
  const checkpointFileHash = (): string => {
    const allCurrent = enDoc.blocks.every(
      (b) =>
        slots.find((s) => s.label === b.label)?.content?.trim() &&
        hashesForMeta[b.label] === enBlockHashes[b.label]
    );
    return allCurrent ? fileHash : aggregateDocumentHash(hashesForMeta);
  };

  let translatedFrontmatter = existingDoc?.frontmatter ?? "";
  if (force || status.needsFrontmatter) {
    console.log(`    Translating frontmatter...`);
    const fmResult = IS_QWEN_MT
      ? await translateWithQwenMT(enDoc.frontmatter, existingDoc?.frontmatter ?? "", lang)
      : await translateWithLLM(
          enDoc.frontmatter,
          existingDoc?.frontmatter ?? "",
          lang,
          `${relPath}#frontmatter`
        );
    translatedFrontmatter = sanitizeMdxFrontmatter(cleanModelOutput(fmResult.content));
    if (!translatedFrontmatter.trim().startsWith("---")) {
      translatedFrontmatter = enDoc.frontmatter;
    }
    allMismatches.push(...fmResult.mismatches);
    frontmatterDirty = true;
    await writeChunkedCheckpoint(
      targetPath,
      translatedFrontmatter,
      slots,
      checkpointFileHash(),
      enRel,
      hashesForMeta,
      strategy,
    );
  } else {
    translatedFrontmatter = existingDoc!.frontmatter;
  }

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]!;
    if (!pendingLabels.has(slot.label)) continue;

    const enBlock = enDoc.blocks[i]!;
    const existingBlock = existingContentForLabel.get(slot.label) ?? "";

    const blockTag =
      strategy === "heading_sections"
        ? slot.label === "_intro"
          ? "intro"
          : slot.label
        : slot.label;

    console.log(`    Translating block: ${blockTag}...`);
    const blockResult = await translateBlockContent(
      enBlock.content,
      existingBlock,
      lang,
      `${relPath}#${blockTag}`
    );

    const links = checkLinkBoundaries(enBlock.content, cleanModelOutput(blockResult.content), true);
    const linkError = links.issues.find((issue) => !issue.fixable);
    if (linkError) console.error(`    [${blockTag}:${linkError.line}] ${linkError.message}`);
    let translatedBlock = localizeMdxPaths(links.text, lang, config.languages);
    if (strategy === "update_blocks") {
      translatedBlock = syncUpdateBlockDescription(translatedBlock, enBlock, lang.code);
    }

    const valid = !linkError && validateTranslatedBlock(strategy, enBlock, translatedBlock, {
      finishReason: blockResult.finishReason,
    });

    if (!valid) {
      console.log(
        `    [FAIL] Block ${blockTag}: truncated or invalid (finish_reason=${blockResult.finishReason ?? "n/a"}); leaving pending`
      );
      slot.content = existingBlock.trim() ? existingBlock : enBlock.content;
      // Every saved slot needs a label, including a new English fallback.
      const previous = oldBlockHashes[slot.label];
      const current = enBlockHashes[slot.label]!;
      hashesForMeta[slot.label] = previous && previous !== current ? previous : retryHash(current);
      failedLabels.push(slot.label);
    } else {
      slot.content = translatedBlock;
      hashesForMeta[slot.label] = enBlockHashes[slot.label]!;
      blocksTranslated++;
    }

    allMismatches.push(...blockResult.mismatches);
    await writeChunkedCheckpoint(
      targetPath,
      translatedFrontmatter,
      slots,
      checkpointFileHash(),
      enRel,
      hashesForMeta,
      strategy,
      blockTag
    );
  }

  const output = serializeChunkedDocument(
    translatedFrontmatter,
    applyChangelogBlockLocalizations(slots, enDoc.blocks, lang.code),
    failedLabels.length === 0 ? fileHash : aggregateDocumentHash(hashesForMeta),
    enRel,
    hashesForMeta,
    strategy
  );
  const didWork =
    blocksTranslated > 0 || frontmatterDirty || status.needsFrontmatter || status.needsReserialize;

  if (failedLabels.length > 0) {
    console.log(
      `    [FAIL] ${failedLabels.length} block(s) still pending: ${failedLabels.join(", ")}`
    );
    return {
      mismatches: allMismatches,
      status: "failed",
      blocksTranslated,
      output,
    };
  }

  return {
    mismatches: allMismatches,
    status: didWork ? "translated" : "up-to-date",
    blocksTranslated,
    output,
  };
}

// ---------------------------------------------------------------------------
// Translate a single file for one language
// ---------------------------------------------------------------------------

// Older readers only retain labels with an eight-digit hex hash. Store a
// deliberately stale value so they preserve section positions on retry too.
function retryHash(current: string): string {
  return current === "00000000" ? "00000001" : "00000000";
}

function retryPath(target: string): string {
  const key = createHash("sha256").update(relative(ROOT, target)).digest("hex");
  return join(ROOT, ".github/i18n-logs/link-retries", key);
}

async function translateFile(
  relPath: string,
  lang: LangConfig,
  force: boolean,
  snippetsMode: boolean
): Promise<{ mismatches: string[]; status: "translated" | "skipped" | "up-to-date" | "failed"; blocksTranslated?: number }> {
  const { enPath, targetPath, enRel } = makeMapping(lang, relPath, snippetsMode);

  if (!snippetsMode && isGeneratedRouterOwnedPath(relPath)) {
    console.log(
      `  skip generated Router page ${lang.code}/${relPath} (use npm run translate:router)`
    );
    return { mismatches: [], status: "skipped" };
  }

  const enContent = await readFileOr(enPath);
  if (!enContent) {
    return { mismatches: [], status: "skipped" };
  }

  if (enContent.length < 50) {
    await mkdir(dirname(targetPath), { recursive: true });
    await writeFile(targetPath, enContent);
    return { mismatches: [], status: "skipped" };
  }

  const existingContent = await readFileOr(targetPath);

  const chunkStrategy = !snippetsMode ? resolveFileChunkStrategy(relPath, enContent) : null;
  if (chunkStrategy) {
    const strategyLabel =
      chunkStrategy === "heading_sections" ? "SECTIONS" : "CHUNKED";
    console.log(`  → [${strategyLabel}] ${lang.code}/${relPath}`);
    const chunked = await translateChunkedFile(
      relPath,
      lang,
      chunkStrategy,
      force,
      enContent,
      existingContent,
      enRel,
      targetPath
    );
    if (chunked.status === "up-to-date" || !chunked.output) {
      return {
        mismatches: [],
        status: "up-to-date",
        blocksTranslated: 0,
      };
    }
    if (chunked.status === "failed") {
      await mkdir(dirname(targetPath), { recursive: true });
      await writeFile(targetPath, chunked.output);
      return {
        mismatches: chunked.mismatches,
        status: "failed",
        blocksTranslated: chunked.blocksTranslated,
      };
    }
    return {
      mismatches: chunked.mismatches,
      status: "translated",
      blocksTranslated: chunked.blocksTranslated,
    };
  }

  const hash = sourceHash(enContent);

  if (!force && existingContent && getExistingHash(existingContent) === hash &&
      (await readFileOr(retryPath(targetPath))) !== hash) {
    return { mismatches: [], status: "up-to-date" };
  }

  // A page that does not qualify for section mode can still be far larger than
  // one API call: generated Router code pages carry a single "Quick start"
  // heading above tens of thousands of characters of tabs and code blocks. Send
  // those through the block path so splitOversizedBlock() breaks them into
  // pieces, otherwise every response is cut short and the page can never sync.
  // The threshold is deliberately high: pages below it keep the single-call
  // behaviour, so only the handful of generated pages that cannot fit in one
  // response change strategy.
  const needsPieceSplitting = enContent.length > WHOLE_FILE_PIECE_SPLIT_CHARS;

  const result = IS_QWEN_MT
    ? await translateWithQwenMT(enContent, existingContent, lang)
    : needsPieceSplitting
      ? await translateBlockContent(enContent, existingContent, lang, relPath)
      : await translateWithLLM(enContent, existingContent, lang, relPath);

  let output = sanitizeMdxFrontmatter(cleanModelOutput(result.content));
  try {
    output = protectProseUrls(enContent, output);
  } catch (error) {
    if (force && existingContent && getExistingHash(existingContent) === hash) {
      const path = retryPath(targetPath);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, hash);
    }
    throw error;
  }
  output = localizeMdxPaths(output, lang, config.languages);

  // Non-chunked pages used to be written without structural validation. A
  // model response could therefore be accepted after being cut short even
  // when finish_reason was "stop". Reuse the same guard as chunked pages and
  // keep the previous translation intact when the response is unsafe.
  const valid = validateTranslatedBlock(
    "heading_sections",
    { label: "_intro", content: enContent },
    output,
    { finishReason: result.finishReason }
  );
  if (!valid) {
    console.log(
      `  [FAIL] [${lang.code}] ${relPath}: rejected truncated or invalid response; keeping existing translation`
    );
    return { mismatches: result.mismatches, status: "failed" };
  }

  if (snippetsMode) {
    output = setSnippetHash(output, hash);
  } else {
    output = setTranslationMeta(output, hash, enRel);
  }

  await mkdir(dirname(targetPath), { recursive: true });
  await writeFile(targetPath, output);
  try {
    await rm(retryPath(targetPath), { force: true });
  } catch (error) {
    console.warn(`  Saved ${targetPath}, but could not clear the local retry record:`, error);
  }

  return { mismatches: result.mismatches, status: "translated" };
}

// ---------------------------------------------------------------------------
// Concurrency pool
// ---------------------------------------------------------------------------

async function pool<T>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<void>
) {
  let i = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

// ---------------------------------------------------------------------------
// Collect English source files
// ---------------------------------------------------------------------------

async function collectEnglishFiles(snippetsMode: boolean, fileArgs: string[]): Promise<string[]> {
  if (fileArgs.length > 0) {
    return fileArgs
      .map((f) => stripLangPrefix(f, config.languages))
      .filter((f) =>
        snippetsMode
          ? isEnglishSnippetPath(f, pathFilterOpts)
          : isEnglishPagePath(f, pathFilterOpts)
      );
  }

  if (snippetsMode) {
    const all = await collectMdx(join(ROOT, "snippets"));
    return all
      .map((f) => relative(join(ROOT, "snippets"), f))
      .filter((f) => isEnglishSnippetPath(f, pathFilterOpts));
  }

  const all = await collectMdx(ROOT);
  return all
    .map((f) => relative(ROOT, f))
    .filter((f) => isEnglishPagePath(f, pathFilterOpts));
}

// ---------------------------------------------------------------------------
// docs.json navigation sync
// ---------------------------------------------------------------------------

async function runDocsJsonSync(
  selectedLangs: LangConfig[],
  dryRun: boolean,
  options: { translateLabels?: boolean } = {}
): Promise<boolean> {
  const translateLabels = options.translateLabels === true;
  if (!translateLabels) {
    console.log(
      "docs.json: syncing navigation paths only (existing tab/group labels are preserved)."
    );
  }
  const result = await syncDocsJsonFile({
    selectedCodes: selectedLangs.map((l) => l.code),
    dryRun,
    translateLabels,
  });
  console.log(formatNavSyncReport(result.changes));
  if (result.changed && dryRun) {
    console.log("(dry-run: docs.json not written)");
  } else if (result.changed) {
    console.log(`Updated ${result.docsJsonPath}`);
  }
  return result.changed;
}

// ---------------------------------------------------------------------------
// Translate phases (pages + snippets)
// ---------------------------------------------------------------------------

type TranslateJob = { relPath: string; lang: LangConfig };

interface TranslatePhasePlan {
  snippetsMode: boolean;
  fileArgs: string[];
  label: string;
}

function filterFileArgsForPhase(fileArgs: string[], snippetsMode: boolean): string[] {
  return fileArgs
    .map((f) => stripLangPrefix(f, config.languages))
    .filter((f) =>
      snippetsMode
        ? isEnglishSnippetPath(f.replace(/^snippets\//, ""), pathFilterOpts)
        : isEnglishPagePath(f, pathFilterOpts)
    );
}

function resolveTranslatePhases(
  snippetsOnly: boolean,
  pagesOnly: boolean,
  fileArgs: string[]
): TranslatePhasePlan[] {
  if (snippetsOnly) {
    return [{ snippetsMode: true, fileArgs, label: "snippets" }];
  }
  if (pagesOnly) {
    return [{ snippetsMode: false, fileArgs, label: "pages" }];
  }
  if (fileArgs.length > 0) {
    const plans: TranslatePhasePlan[] = [];
    const pageArgs = filterFileArgsForPhase(fileArgs, false);
    const snippetArgs = filterFileArgsForPhase(fileArgs, true);
    if (pageArgs.length > 0) {
      plans.push({ snippetsMode: false, fileArgs: pageArgs, label: "pages" });
    }
    if (snippetArgs.length > 0) {
      plans.push({ snippetsMode: true, fileArgs: snippetArgs, label: "snippets" });
    }
    return plans.length > 0 ? plans : [{ snippetsMode: false, fileArgs, label: "pages" }];
  }
  return [
    { snippetsMode: false, fileArgs: [], label: "pages" },
    { snippetsMode: true, fileArgs: [], label: "snippets" },
  ];
}

async function runTranslatePhase(options: {
  snippetsMode: boolean;
  fileArgs: string[];
  phaseLabel: string;
  selectedLangs: LangConfig[];
  dryRun: boolean;
  force: boolean;
  repairTruncated: boolean;
}): Promise<{ translatedJobs: TranslateJob[]; failed: number }> {
  const { snippetsMode, fileArgs, phaseLabel, selectedLangs, dryRun, force } = options;

  console.log(`\n=== ${phaseLabel} ===`);

  const files = (await collectEnglishFiles(snippetsMode, fileArgs))
    .filter((path) => snippetsMode || !isGeneratedRouterOwnedPath(path));
  if (files.length === 0) {
    console.log(`No ${phaseLabel} files to process.`);
    return { translatedJobs: [], failed: 0 };
  }

  const pending: TranslateJob[] = [];
  const upToDate: TranslateJob[] = [];

  for (const lang of selectedLangs) {
    for (const relPath of files) {
      const { enPath, targetPath } = makeMapping(lang, relPath, snippetsMode);
      const enContent = await readFileOr(enPath);
      if (!enContent || enContent.length < 50) continue;

      const job = { relPath, lang };
      if (force) {
        pending.push(job);
        continue;
      }

      const existing = await readFileOr(targetPath);

      const chunkStrategy = !snippetsMode ? resolveFileChunkStrategy(relPath, enContent) : null;
      if (chunkStrategy) {
        const chunkedStatus = getSectionSyncStatus(
          enContent,
          existing,
          chunkStrategy,
          false,
          lang.code
        );
        if (chunkedStatus.upToDate) upToDate.push(job);
        else pending.push(job);
        continue;
      }

      const hash = sourceHash(enContent);
      if (existing && getExistingHash(existing) === hash &&
          (await readFileOr(retryPath(targetPath))) !== hash) upToDate.push(job);
      else pending.push(job);
    }
  }

  console.log(
    `${phaseLabel}: ${files.length} EN sources × ${selectedLangs.length} lang(s) = ${files.length * selectedLangs.length} pairs; ` +
      `${upToDate.length} up-to-date, ${pending.length} pending`
  );

  if (dryRun) {
    console.log(`Would translate (${phaseLabel}):`);
    for (const { relPath, lang } of pending.slice(0, 40)) {
      const chunkStrategy = !snippetsMode
        ? resolveFileChunkStrategy(
            relPath,
            await readFileOr(makeMapping(lang, relPath, false).enPath)
          )
        : null;
      if (chunkStrategy) {
        const enContent = await readFileOr(makeMapping(lang, relPath, false).enPath);
        const existing = await readFileOr(makeMapping(lang, relPath, false).targetPath);
        const cs = getSectionSyncStatus(enContent, existing, chunkStrategy, false, lang.code);
        const parts: string[] = [];
        if (cs.needsFrontmatter) parts.push("frontmatter");
        if (cs.needsReserialize) parts.push("reserialize");
        if (cs.pendingBlocks.length > 0) {
          const unit =
            chunkStrategy === "heading_sections" ? "section(s)" : "version(s)";
          parts.push(`${cs.pendingBlocks.length} pending ${unit}`);
        }
        const detail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
        const tag = chunkStrategy === "heading_sections" ? "SECTIONS" : "CHUNKED";
        console.log(`  [${lang.code}] ${relPath} [${tag}]${detail}`);
      } else {
        console.log(`  [${lang.code}] ${relPath}`);
      }
    }
    if (pending.length > 40) console.log(`  ... and ${pending.length - 40} more`);
    return { translatedJobs: [], failed: 0 };
  }

  if (pending.length === 0) {
    console.log(`${phaseLabel}: everything up-to-date.`);
    return { translatedJobs: [], failed: 0 };
  }

  await mkdir(TRANSLATE_LOG_DIR, { recursive: true });
  const runMismatches: MismatchEntry[] = [];
  let translated = 0;
  let skipped = 0;
  let failed = 0;
  const translatedJobs: TranslateJob[] = [];
  const startTime = Date.now();

  await pool(pending, CONCURRENCY, async ({ relPath, lang }, idx) => {
    const tag = `[${phaseLabel} ${idx + 1}/${pending.length}]`;
    try {
      const result = await translateFile(relPath, lang, force, snippetsMode);
      const label = `[${lang.code}] ${relPath}`;
      if (result.status === "translated") {
        translated++;
        translatedJobs.push({ relPath, lang });
        const blockNote =
          result.blocksTranslated != null && result.blocksTranslated > 0
            ? ` (${result.blocksTranslated} block(s))`
            : "";
        const mismatchNote =
          result.mismatches.length > 0 ? ` (${result.mismatches.length} mismatches)` : "";
        console.log(`${tag} OK   ${label}${blockNote}${mismatchNote}`);
        if (result.mismatches.length > 0) {
          runMismatches.push({ enRel: relPath, lang: lang.code, issues: result.mismatches });
        }
      } else if (result.status === "failed") {
        failed++;
        translatedJobs.push({ relPath, lang });
        console.error(
          `${tag} FAIL ${label}: truncated/invalid block(s); left pending for retry` +
            (result.blocksTranslated != null
              ? ` (${result.blocksTranslated} block(s) ok)`
              : "")
        );
        if (result.mismatches.length > 0) {
          runMismatches.push({ enRel: relPath, lang: lang.code, issues: result.mismatches });
        }
      } else {
        skipped++;
        console.log(`${tag} SKIP ${label}`);
      }
    } catch (err: unknown) {
      failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`${tag} FAIL [${lang.code}] ${relPath}: ${msg}`);
    }
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `${phaseLabel} done in ${elapsed}s: ${translated} translated, ${skipped} skipped, ${failed} failed`
  );
  if (failed > 0) console.log("Re-run to retry failed files.");

  if (translatedJobs.length > 0) {
    const pairs = translatedJobs.map((j) => ({
      langCode: j.lang.code,
      enRel: j.relPath,
    }));
    const scannedPairs = pairs.map((p) => ({ lang: p.langCode, enRel: p.enRel }));

    await writeMismatchReport(runMismatches, scannedPairs);
    if (runMismatches.length > 0) {
      console.log(
        `Mismatch notes (${phaseLabel}): ${runMismatches.length} file(s) → ${TRANSLATE_LOG_REL}/mismatches.txt`
      );
    }

    const issues = await scanTruncationIssues({
      langs: selectedLangs,
      snippetsMode,
      pairs,
    });
    await writeTruncationReport(issues, { replacePairs: pairs });
    const newIssues = issues.filter((i) =>
      pairs.some((p) => p.langCode === i.lang && p.enRel === i.enRel)
    );
    if (newIssues.length > 0) {
      console.log(
        `Truncation check (${phaseLabel}): ${newIssues.length} issue(s) → ${TRANSLATE_LOG_REL}/truncation-issues.txt`
      );
    }
  }

  return { translatedJobs, failed };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const checkTruncation = args.includes("--check-truncation");
  const repairTruncated = args.includes("--repair-truncated");
  const syncDocsJsonOnly = args.includes("--sync-docs-json");
  // Opt-in: translate used to always rewrite docs.json (path casing + locale
  // nav mirror), which mixed unrelated nav diffs into single-file translate PRs
  // (e.g. changelog-only). Sync only when explicitly requested.
  const withDocsJsonSync = args.includes("--with-docs-json");
  const skipDocsJsonSync = args.includes("--no-sync-docs-json");
  const translateNavLabels = args.includes("--translate-nav-labels");
  const force = args.includes("--force") || repairTruncated;
  const snippetsOnly = args.includes("--snippets") || args.includes("--snippets-only");
  const pagesOnly = args.includes("--pages-only") || args.includes("--no-snippets");
  const noRouter = args.includes("--no-router");
  const selectedLangs = parseLangArg(args);
  let fileArgs = args.filter(
    (a, i) => !a.startsWith("--") && args[i - 1] !== "--lang"
  );
  const phases = resolveTranslatePhases(snippetsOnly, pagesOnly, fileArgs);
  const runDocsJsonAfter =
    withDocsJsonSync && !snippetsOnly && !skipDocsJsonSync;

  if (syncDocsJsonOnly) {
    if (translateNavLabels && !API_KEY) {
      console.warn(
        "--translate-nav-labels requires TRANSLATE_API_KEY in .env.local; syncing paths only."
      );
    }
    await runDocsJsonSync(selectedLangs, dryRun, {
      translateLabels: translateNavLabels && Boolean(API_KEY),
    });
    return;
  }

  if (checkTruncation) {
    const scanPhases = snippetsOnly
      ? [{ snippetsMode: true, fileArgs, label: "snippets" }]
      : pagesOnly
        ? [{ snippetsMode: false, fileArgs, label: "pages" }]
        : [
            { snippetsMode: false, fileArgs, label: "pages" },
            { snippetsMode: true, fileArgs, label: "snippets" },
          ];
    let allIssues: Awaited<ReturnType<typeof scanTruncationIssues>> = [];
    for (const phase of scanPhases) {
      const phaseFiles = filterFileArgsForPhase(fileArgs, phase.snippetsMode);
      const issues = await scanTruncationIssues({
        langs: selectedLangs,
        snippetsMode: phase.snippetsMode,
        fileArgs: phaseFiles.length > 0 ? phaseFiles : fileArgs,
      });
      allIssues = [...allIssues, ...issues];
    }
    await writeTruncationReport(allIssues, {
      replaceLangs:
        selectedLangs.length < config.languages.length
          ? selectedLangs.map((l) => l.code)
          : undefined,
    });
    console.log(`Truncation scan: ${allIssues.length} issue(s) → ${TRANSLATE_LOG_REL}/truncation-issues.txt`);
    if (allIssues.length > 0) {
      console.log("Repair: npm run translate:repair-truncated -- --lang <code>");
    }
    return;
  }

  if (!dryRun && !API_KEY) {
    console.error(
      "No API key. Set TRANSLATE_API_KEY or DEEPSEEK_API_KEY in .env.local"
    );
    process.exit(1);
  }

  if (repairTruncated) {
    const repairFiles = await readTruncationRepairList(
      selectedLangs.map((l) => l.code)
    );
    if (repairFiles.length === 0) {
      console.error(
        `No truncation issues in ${TRANSLATE_LOG_REL}/truncation-issues.json for selected language(s).`
      );
      console.error("Run: npm run translate:check-truncation -- --lang <code>");
      process.exit(1);
    }
    fileArgs = repairFiles;
    console.log(`Repair-truncated: ${repairFiles.length} file(s) from truncation log`);
  }

  const phaseSummary = phases.map((p) => p.label).join(" → ");
  console.log(
    `Config: model=${MODEL} concurrency=${CONCURRENCY} mode=${IS_QWEN_MT ? "qwen-mt" : "llm"}` +
      ` languages=${selectedLangs.map((l) => l.code).join(",")}` +
      ` phases=${phaseSummary}` +
      `${repairTruncated ? " [repair-truncated]" : ""}` +
      ` skip=[${SKIP_PATHS.join(", ")}]`
  );

  let totalFailed = 0;
  const translatedTargets: string[] = [];
  for (const phase of phases) {
    const result = await runTranslatePhase({
      snippetsMode: phase.snippetsMode,
      fileArgs: phase.fileArgs,
      phaseLabel: phase.label,
      selectedLangs,
      dryRun,
      force,
      repairTruncated,
    });
    totalFailed += result.failed;
    for (const job of result.translatedJobs) {
      const { targetPath } = makeMapping(job.lang, job.relPath, phase.snippetsMode);
      translatedTargets.push(targetPath);
    }
  }

  // Dedicated Router flow after pages/snippets: chrome + prose cache, no MDX rewrite.
  // Skip when --no-router, snippets-only, or the user named only non-Router paths.
  // Normalize localized paths (ja/..., optional .mdx) before ownership checks and --paths.
  const routerPathCandidates = fileArgs.map((f) => {
    const stripped = stripLangPrefix(f, config.languages).replace(/\\/g, "/");
    return stripped.endsWith(".mdx") ? stripped : `${stripped.replace(/\/$/, "")}.mdx`;
  });
  const routerPaths = routerPathCandidates.filter((f) => isGeneratedRouterOwnedPath(f));
  const runRouter =
    !noRouter &&
    !snippetsOnly &&
    (fileArgs.length === 0 || routerPaths.length > 0);
  if (runRouter) {
    console.log("");
    // Forward English-relative paths (no locale prefix) so the generator can match pages.
    const forwardPaths = routerPaths;
    const routerArgs = [
      join(ROOT, ".github/scripts/i18n/translate-router.ts"),
      "--lang",
      selectedLangs.map((l) => l.code).join(","),
      ...(dryRun ? ["--dry-run"] : []),
      ...(skipDocsJsonSync || runDocsJsonAfter ? ["--no-sync-docs-json"] : []),
      ...(force ? ["--force"] : []),
      ...(forwardPaths.length ? ["--paths", forwardPaths.join(",")] : []),
    ];
    const proc = Bun.spawn(["bun", ...routerArgs], {
      stdout: "inherit",
      stderr: "inherit",
      env: process.env,
    });
    const code = await proc.exited;
    if (code !== 0) totalFailed += 1;
  }

  if (totalFailed > 0) process.exitCode = 1;
  if (dryRun) {
    if (runDocsJsonAfter) {
      console.log("");
      await runDocsJsonSync(selectedLangs, true, {
        translateLabels: translateNavLabels && Boolean(API_KEY),
      });
    }
    return;
  }

  // Auto-fix anchor fragments after translation: translation localizes
  // heading text but keeps the English anchor fragment in links, so those
  // anchors die on the translated page. fixAnchorSlugs rewrites them to the
  // localized slug (see fix-anchor-slugs.ts). A full scan keeps check-anchors
  // green: not only this run's files but also untouched translated pages can
  // link to a heading whose localized slug changed in this run.
  if (translatedTargets.length > 0) {
    const { fixAnchorSlugs } = await import("./fix-anchor-slugs.ts");
    // Keep the language and content scope the user asked for; a full scan
    // would rewrite files outside the requested --lang / --snippets scope.
    const stats = await fixAnchorSlugs({
      langs: selectedLangs,
      snippetsMode: snippetsOnly,
      pagesOnly,
    });
    if (stats.unresolved > 0) {
      console.warn(
        `⚠️ Anchor repair: ${stats.fixed} fixed, ${stats.unresolved} need manual review ` +
          `(target structure drifted; check-anchors may still fail for those).`
      );
    } else {
      console.log(`Anchor repair: ${stats.fixed} fixed, 0 unresolved.`);
    }
  }

  if (repairTruncated && totalFailed === 0) {
    console.log("\nTruncation repair: all targeted files look OK.");
  }

  if (runDocsJsonAfter) {
    console.log("");
    await runDocsJsonSync(selectedLangs, false, {
      translateLabels: translateNavLabels && Boolean(API_KEY),
    });
  }
}

/**
 * Translate a free prose string for the code-page prose cache.
 * Reuses the same API + glossary/instructions path as block translation.
 * Long English prose is chunked at sentence/paragraph boundaries
 * ({@link translateProseByChunks}); `finish_reason=length` retries once per piece.
 */
export async function translateProseString(
  english: string,
  langCode: string
): Promise<string> {
  const lang = config.languages.find((l) => l.code === langCode);
  if (!lang) throw new Error(`Unknown language code: ${langCode}`);
  if (!API_KEY) {
    throw new Error(
      "No API key. Set TRANSLATE_API_KEY or DEEPSEEK_API_KEY (load .env.local before --fill-translations)."
    );
  }
  const { translateProseByChunks } = await import("./code-page-prose.ts");
  const pathTag = `code-page-prose:${langCode}`;
  return translateProseByChunks(
    english,
    (piece) => translateBlockContent(piece, "", lang, pathTag),
    { langCode }
  );
}

/** Router model code pages owned by the dedicated Router i18n flow. */
export function isGeneratedRouterCodePage(relPath: string): boolean {
  return isGeneratedRouterOwnedPath(relPath);
}

/**
 * Paths the Router flow owns (chrome + prose cache). The generic translator skips these.
 * Snippets under `snippets/comfy-router/` stay on the generic snippet phase.
 */
export function isGeneratedRouterOwnedPath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (normalized === "development/comfy-router/models.mdx") return true;
  if (normalized === "development/comfy-router/providers.mdx") return true;
  return /(^|\/)development\/comfy-router\/models\/[^/]+\/[^/]+\/code\.mdx$/.test(
    normalized
  );
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
