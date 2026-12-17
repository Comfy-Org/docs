/**
 * Active locale context for `gen-code-pages.ts` when rendering non-English
 * Router model code pages. English generation leaves this unset so existing
 * string literals stay on the hot path and remain byte-identical.
 */
import { protectProseUrls } from "./link-boundaries.ts";
import { collectAnchors, suggestAnchorFix } from "./fix-anchor-slugs.ts";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import {
  type CodePageChromeExt,
  fill,
  getChrome,
  translationLocaleCodes,
} from "./code-page-chrome.ts";
import {
  type ProseCache,
  loadProseCache,
  lookupProse,
  MissingProseCacheError,
  proseCacheEntryNeedsRepair,
  proseCacheKey,
  saveProseCache,
} from "./code-page-prose.ts";
import {
  aggregateDocumentHash,
  documentBlockHashes,
  parseDocument,
} from "./chunked-translate.ts";

export type LocaleRenderCtx = {
  lang: string;
  chrome: CodePageChromeExt;
  cache: ProseCache;
  /** Automatic runs collect misses only. Explicit repairs also recheck cached text. */
  fillMode: boolean | "missing";
  /** English strings seen during a fill pass that are not yet cached. */
  pending: Set<string>;
};

let active: LocaleRenderCtx | null = null;

export function getLocaleCtx(): LocaleRenderCtx | null {
  return active;
}

export function isLocalized(): boolean {
  return active !== null && active.lang !== "en";
}

export function withLocaleCtx<T>(ctx: LocaleRenderCtx | null, fn: () => T): T {
  const prev = active;
  active = ctx;
  try {
    return fn();
  } finally {
    active = prev;
  }
}

export function createLocaleCtx(
  lang: string,
  opts: { fillMode?: LocaleRenderCtx["fillMode"]; cache?: ProseCache; root?: string } = {}
): LocaleRenderCtx {
  if (lang === "en") {
    throw new Error("createLocaleCtx is for non-English locales; English uses the default path");
  }
  return {
    lang,
    chrome: getChrome(lang),
    cache: opts.cache ?? loadProseCache(lang, opts.root),
    fillMode: opts.fillMode ?? false,
    pending: new Set(),
  };
}

export function chrome(): CodePageChromeExt {
  if (!active) return getChrome("en");
  return active.chrome;
}

/** Translate free prose via the committed cache (or record a fill miss / repair). */
export function prose(english: string): string {
  if (!active || active.lang === "en") return english;
  if (!english || !english.trim()) return english;
  try {
    const hit = lookupProse(active.cache, active.lang, english);
    // During --fill-translations, also queue existing bad entries for repair.
    if (active.fillMode === true && proseCacheEntryNeedsRepair(active.lang, english, hit)) {
      active.pending.add(english);
      return english;
    }
    return protectProseUrls(english, hit).replace(/\]\((\/(?:development|tutorials)\/[^\s)]+)\)/g,
      (_, path) => `](${docsHref(path)})`
    );
  } catch (e) {
    if (e instanceof MissingProseCacheError && active.fillMode) {
      active.pending.add(english);
      return english; // placeholder during collection; fill pass rewrites
    }
    throw e;
  }
}

// These guides have different heading counts across locales, so positional
// anchor matching alone cannot resolve older translations.
const guideAnchors: Record<string, Record<string, string>> = {
  "/development/comfy-router/queue#idempotency-and-billing": {
    ja: "冪等性と課金", zh: "幂等性与计费", ko: "멱등성-및-과금",
    es: "idempotencia-y-facturación", de: "idempotenz-und-abrechnung", ru: "идемпотентность-и-выставление-счетов",
  },
  "/development/comfy-router/limitations#request-bodies-are-capped": {
    ja: "リクエストボディの上限", zh: "请求正文设有上限", ko: "요청-본문-크기-상한",
    es: "los-cuerpos-de-las-solicitudes-tienen-un-límite",
  },
};

/** Internal docs link, e.g. `/development/comfy-router/queue` → `/es/...` when localized. */
export function docsHref(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (!isLocalized() || !active) return normalized;
  const [page, anchor] = normalized.split("#");
  const target = `${active.lang}${page}`;
  if (!anchor) return `/${target}`;
  const mapped = guideAnchors[normalized]?.[active.lang];
  const file = `${target}.mdx`;
  const slug = mapped && collectAnchors(file).includes(mapped)
    ? mapped
    : suggestAnchorFix(file, anchor) ?? anchor;
  return `/${target}#${slug}`;
}

export function markdownLink(text: string, path: string): string {
  return `[${text}](${docsHref(path)})`;
}

export function footerImportPath(): string {
  if (!isLocalized() || !active) return "/snippets/comfy-router/model-code-footer.mdx";
  return `/snippets/${active.lang}/comfy-router/model-code-footer.mdx`;
}

export function boldLabel(label: string): string {
  const c = chrome();
  return `**${label}${c.labelColon}**`;
}

export function modelIdLine(model: string): string {
  return `${boldLabel(chrome().modelIdLabel)} \`${model}\``;
}

export function endpointLine(endpoint: string): string {
  return `${boldLabel(chrome().endpointLabel)} \`POST ${endpoint}\``;
}

export function modalityWord(m: string): string {
  const map = chrome().modalities as Record<string, string>;
  return map[m] ?? m.charAt(0).toUpperCase() + m.slice(1);
}

export function formatQueuedOnlyWarning(
  models: string[],
  routes: string,
  sync: string,
  withSnippets: boolean
): string {
  const c = chrome();
  const subject = models.length > 1 ? c.queuedOnlySubjectMany : c.queuedOnlySubjectOne;
  const queueLink = markdownLink(c.queueLinkText, "/development/comfy-router/queue");
  const body = fill(c.queuedOnlyBody, {
    routes,
    sync,
    snippetsClause: withSnippets ? c.queuedOnlySnippetsClause : "",
    queueLink,
  });
  // EN subject is a fragment ("This model is"); other locales use a full sentence.
  const sep = /[.。！？!?]$/.test(subject.trim()) ? " " : " ";
  return `\n<Warning>\n${subject}${sep}${body}\n</Warning>\n`;
}

export function localePagePath(enRel: string, lang: string): string {
  return `${lang}/${enRel}`;
}

/** Frontmatter translation meta matching existing localized code pages. */
export function translationMeta(enMdx: string, enRel: string): string {
  const doc = parseDocument(enMdx, "heading_sections");
  const blockHashes = documentBlockHashes(doc.blocks);
  const sourceHash = aggregateDocumentHash(blockHashes);
  const lines = [
    `translationSourceHash: ${sourceHash}`,
    `translationFrom: ${enRel}`,
    "translationBlockHashes:",
  ];
  for (const [label, hash] of Object.entries(blockHashes)) {
    lines.push(`  ${JSON.stringify(label)}: ${hash}`);
  }
  // Match existing pages: unquoted labels when safe (Quick start, Schema, …)
  // Re-emit with bare keys for simple labels.
  const pretty = [
    `translationSourceHash: ${sourceHash}`,
    `translationFrom: ${enRel}`,
    "translationBlockHashes:",
  ];
  for (const [label, hash] of Object.entries(blockHashes)) {
    const key = /^[A-Za-z_][\w ]*$/.test(label) ? label : JSON.stringify(label);
    // Existing pages use quoted keys only for _intro-style; actually they use:
    //   "_intro": 19d2820d
    //   "Quick start": b0d4613d
    pretty.push(`  ${JSON.stringify(label)}: ${hash}`);
  }
  return pretty.join("\n");
}

/** sha256 first 8 hex of English source content (legacy whole-file hash). */
export function sourceHash8(en: string): string {
  return createHash("sha256").update(en).digest("hex").slice(0, 8);
}

export function parseLangArg(argv: string[]): string[] {
  const allCodes = ["en", ...translationLocaleCodes()];
  const idx = argv.indexOf("--lang");
  if (idx === -1) return ["en"];
  const raw = argv[idx + 1];
  if (!raw || raw.startsWith("--")) {
    throw new Error("--lang requires a value (csv of locale codes, or `all`)");
  }
  // `all` means every configured translation locale (not English).
  if (raw === "all") return translationLocaleCodes();
  const parts = raw.split(",").map((s) => s.trim()).filter(Boolean);
  for (const p of parts) {
    if (p !== "en" && !translationLocaleCodes().includes(p) && !getChromeSafe(p)) {
      throw new Error(`Unknown locale for --lang: ${p}`);
    }
  }
  return parts;
}

function getChromeSafe(lang: string): boolean {
  try {
    getChrome(lang);
    return true;
  } catch {
    return false;
  }
}

/** Tokens that mean the catalog indexes, not a model page filter. */
export const CATALOG_ONLY_TOKENS = new Set([
  "models",
  "models.mdx",
  "development/comfy-router/models",
  "development/comfy-router/models.mdx",
  "providers",
  "providers.mdx",
  "development/comfy-router/providers",
  "development/comfy-router/providers.mdx",
]);

export function isCatalogOnlyToken(token: string): boolean {
  return CATALOG_ONLY_TOKENS.has(token);
}

export function parseOnlyArg(argv: string[]): Set<string> | null {
  const idxOnly = argv.indexOf("--only");
  const idxPaths = argv.indexOf("--paths");
  const idx = idxPaths !== -1 ? idxPaths : idxOnly;
  if (idx === -1) return null;
  const flag = idxPaths !== -1 ? "--paths" : "--only";
  const raw = argv[idx + 1];
  if (!raw || raw.startsWith("--")) throw new Error(`${flag} requires a csv of English paths or model ids`);
  return new Set(
    raw.split(",").map((s) =>
      s
        .trim()
        .replace(/^\.\//, "")
        .replace(/\.mdx$/, "")
        .replace(/^development\/comfy-router\/models\//, "")
        .replace(/\/code$/, "")
    ).filter(Boolean)
  );
}

/**
 * Split `--only`/`--paths` into model-page filters vs catalog-index intent.
 * Catalog tokens must not go through {@link pageMatchesOnly}: a token like
 * `development/comfy-router/models` would otherwise match every model page.
 */
export function partitionOnlyArg(only: Set<string> | null): {
  modelOnly: Set<string> | null;
  writeModels: boolean;
  writeProviders: boolean;
} {
  if (!only) return { modelOnly: null, writeModels: true, writeProviders: true };
  const modelOnly = new Set<string>();
  let writeModels = false;
  let writeProviders = false;
  for (const token of only) {
    if (!isCatalogOnlyToken(token)) modelOnly.add(token);
    else if (token.replace(/\.mdx$/, "").endsWith("providers")) writeProviders = true;
    else writeModels = true;
  }
  return {
    // Empty set = no model pages (catalog-only request). null = all pages.
    modelOnly: modelOnly.size > 0 ? modelOnly : new Set(),
    writeModels,
    writeProviders,
  };
}

/**
 * Match `--only`/`--paths` tokens against a page path and every model id the
 * page documents (curated specs list several `variants[].model` values).
 */
export function pageMatchesOnly(
  page: string,
  modelOrModels: string | readonly string[],
  only: Set<string> | null
): boolean {
  if (!only) return true;
  if (only.size === 0) return false;
  // Match at path / model-id boundaries only. Never use substring `includes`:
  // token `google/gemini` must not match `google/gemini-4-neon`.
  const pageBase = page.replace(/\/code$/, "");
  const models = typeof modelOrModels === "string" ? [modelOrModels] : modelOrModels;
  for (const token of only) {
    if (isCatalogOnlyToken(token)) continue;
    for (const model of models) {
      if (model === token) return true;
      if (!token.includes("/") && model.endsWith(`/${token}`)) return true;
    }
    if (pageBase === token || pageBase.endsWith(`/${token}`)) return true;
    if (pageBase === `development/comfy-router/models/${token}`) return true;
  }
  return false;
}

/** Aggregate English source hash used in localized frontmatter. */
export function englishSourceHash(enMdx: string): string {
  const doc = parseDocument(enMdx, "heading_sections");
  return aggregateDocumentHash(documentBlockHashes(doc.blocks));
}

/** Read `translationSourceHash` from a localized page's frontmatter. */
export function readTranslationSourceHash(localizedMdx: string): string | null {
  const m = localizedMdx.match(/^translationSourceHash:\s*([a-f0-9]+)\s*$/m);
  return m?.[1] ?? null;
}

/**
 * Legacy hash-only freshness (English block hashes). Locale generation now uses
 * rendered-content equality instead; this helper remains for callers that only
 * need the stored `translationSourceHash` signal.
 */
export function localePageNeedsRender(
  outPath: string,
  englishMdx: string,
  opts: { force?: boolean } = {}
): boolean {
  if (opts.force) return true;
  if (!existsSync(outPath)) return true;
  const stored = readTranslationSourceHash(readFileSync(outPath, "utf8"));
  if (!stored) return true;
  return stored !== englishSourceHash(englishMdx);
}

/**
 * True when the on-disk locale page is missing or not byte-identical to the
 * expected rendered content (chrome + prose cache + template + translation meta).
 */
export function localePageContentStale(outPath: string, expectedMdx: string): boolean {
  if (!existsSync(outPath)) return true;
  return readFileSync(outPath, "utf8") !== expectedMdx;
}

export { fill, proseCacheKey, saveProseCache, loadProseCache, MissingProseCacheError };
export type { ProseCache };
