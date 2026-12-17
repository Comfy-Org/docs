/**
 * Committed prose-translation cache for Router code pages.
 *
 * Free strings (schema field descriptions, code.yaml description/summary/intro,
 * etc.) are translated once and stored under
 * `.github/scripts/i18n/cache/code-pages.<lang>.json`. Keys are the first 16 hex
 * chars of sha256(lang + "\\0" + englishString), sorted for byte-stable rewrites.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const CACHE_DIR = join(import.meta.dir, "cache");

/** Locales whose script is non-Latin: a cache hit identical to English is almost always a failed translate. */
export const NON_LATIN_PROSE_LOCALES = new Set(["ru", "ja", "zh", "ko"]);

/**
 * Locales where an unchanged English cache value is treated as a failed translate
 * (all non-en Router locales). Latin locales still allow intentional English-only
 * literals after a retry warning; empty values are never persisted.
 */
export const REJECT_IDENTICAL_PROSE_LOCALES = new Set(["ru", "ja", "zh", "ko", "es", "de"]);

const CJK_PROSE_LOCALES = new Set(["ja", "zh", "ko"]);

export function proseCachePath(lang: string, root = ROOT): string {
  return join(root, ".github/scripts/i18n/cache", `code-pages.${lang}.json`);
}

export function proseCacheKey(lang: string, english: string): string {
  return createHash("sha256").update(`${lang}\0${english}`).digest("hex").slice(0, 16);
}

export type ProseCache = Record<string, string>;

export function loadProseCache(lang: string, root = ROOT): ProseCache {
  const path = proseCachePath(lang, root);
  if (!existsSync(path)) return {};
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`prose cache ${path} must be a JSON object`);
  }
  return raw as ProseCache;
}

/** Write cache with keys sorted so regeneration is byte-stable. */
export function saveProseCache(lang: string, cache: ProseCache, root = ROOT): void {
  const path = proseCachePath(lang, root);
  mkdirSync(dirname(path), { recursive: true });
  const sorted: ProseCache = {};
  for (const key of Object.keys(cache).sort()) sorted[key] = cache[key]!;
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`);
}

export class MissingProseCacheError extends Error {
  readonly lang: string;
  readonly english: string;
  readonly key: string;

  constructor(lang: string, english: string, key: string) {
    const preview = english.length > 120 ? `${english.slice(0, 117)}...` : english;
    super(
      `Missing prose cache entry for locale "${lang}" (key ${key}): ${JSON.stringify(preview)}`
    );
    this.name = "MissingProseCacheError";
    this.lang = lang;
    this.english = english;
    this.key = key;
  }
}

/**
 * Look up a translated string. Empty / whitespace-only English is returned as-is
 * (nothing to translate). Missing entries throw {@link MissingProseCacheError}.
 */
export function lookupProse(cache: ProseCache, lang: string, english: string): string {
  if (!english || !english.trim()) return english;
  if (lang === "en") return english;
  const key = proseCacheKey(lang, english);
  const hit = cache[key];
  if (hit === undefined) throw new MissingProseCacheError(lang, english, key);
  return hit;
}

export type ProseTranslator = (english: string, lang: string) => Promise<string>;

/** Trailing punctuation that usually means a truncated translation. */
const DANGLING_PUNCT = /(?:,|،|、|，|:|：)\s*$/;

/**
 * Alphabetic conjunctions / single-letter glue words. Require a whitespace or
 * opening-bracket boundary before the word so endings like Spanish `texto` or
 * English `color` / `and` inside a word are not flagged.
 */
const DANGLING_WORD =
  /(?:^|[\s([{「『])(?:and|or|und|oder|et|ou|y|o|e|и|или)\s*$/i;

/** CJK conjunctions that do not need a Latin word boundary. */
const DANGLING_CJK = /(?:と|や|및|또는|和|或)\s*$/;

export function hasDanglingTail(text: string): boolean {
  const s = text.trimEnd();
  return DANGLING_PUNCT.test(s) || DANGLING_WORD.test(s) || DANGLING_CJK.test(s);
}

/** Every backticked literal in English must appear unchanged in the translation. */
export function backtickLiteralsChanged(english: string, translated: string): string | null {
  // A closing fence must not pair with the next inline code span.
  const re = /(?<!`)`([^`]+)`(?!`)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(english))) {
    const lit = m[1]!;
    if (!translated.includes(`\`${lit}\``)) {
      return `changed or dropped backticked literal \`${lit}\``;
    }
  }
  return null;
}

// GFM autolinks can swallow full-width punctuation or an adjacent Korean
// particle. Take the URL boundary from the English source, not the translation.
// Leave code examples and existing Markdown links alone.
export function protectProseUrls(english: string, translated: string): string {
  if (!/https?:\/\//.test(english + translated)) return translated;
  const tokens = /```[\s\S]*?```|`[^`]*`|\[[^\]\n]*\]\((https?:\/\/[^\s)]+)\)|<(https?:\/\/[^\s>]+)>|(https?:\/\/[^\s<>`"()\[\]]+)/g;
  const urls: string[] = [];
  for (const [, link, auto, bare] of english.matchAll(tokens)) {
    const url = link ?? auto ?? bare?.replace(/[.,;:!?]+$/, "");
    if (url) urls.push(url);
  }
  // Prefer the longest match when two URLs share a prefix.
  urls.sort((a, b) => b.length - a.length);
  const result = translated.replace(tokens, (token, link, auto, bare) => {
    if (!link && !auto && !bare) return token;
    const index = urls.findIndex((url) => bare
      ? bare.startsWith(url) && /^(?:$|[.,;:!?]|[^\x00-\x7f])/.test(bare.slice(url.length))
      : url === (link ?? auto));
    if (index < 0) throw new Error("Unexpected external URL in translated prose");
    const [url] = urls.splice(index, 1);
    return bare ? `[${url}](${url})${bare.slice(url.length)}` : token;
  });
  if (urls.length) throw new Error("Missing external URL in translated prose");
  return result;
}

/** Target max chars per API piece for long prose (sentence/paragraph chunking). */
export const PROSE_CHUNK_MAX_CHARS = 1500;

/** Inclusive-exclusive [start, end) spans of inline `` `...` `` literals. */
function backtickSpans(text: string): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  const re = /`[^`]*`/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    spans.push([m.index, m.index + m[0].length]);
  }
  return spans;
}

function indexInSpans(index: number, spans: Array<[number, number]>): boolean {
  for (const [a, b] of spans) {
    if (index >= a && index < b) return true;
  }
  return false;
}

/**
 * Indices where a new piece may start (after a paragraph or sentence boundary),
 * never inside a backticked literal.
 */
function proseSplitPoints(text: string): number[] {
  const spans = backtickSpans(text);
  const points = new Set<number>();

  for (let i = 0; i < text.length - 1; i++) {
    if (indexInSpans(i, spans)) continue;
    // Paragraph break: split after the blank line(s).
    if (text[i] === "\n" && text[i + 1] === "\n") {
      let j = i + 2;
      while (j < text.length && text[j] === "\n") j++;
      if (j < text.length && !indexInSpans(j, spans)) points.add(j);
      continue;
    }
    // Sentence end: `.`/`!`/`?` then whitespace.
    const c = text[i];
    if ((c === "." || c === "!" || c === "?") && /\s/.test(text[i + 1]!)) {
      let j = i + 2;
      while (j < text.length && /[ \t]/.test(text[j]!)) j++;
      if (j < text.length && !indexInSpans(j, spans)) points.add(j);
    }
  }
  return [...points].sort((a, b) => a - b);
}

/** Last whitespace-or-punctuation soft break in `text.slice(start, limit]` outside backticks. */
function softBreakBefore(
  text: string,
  start: number,
  limit: number,
  spans: Array<[number, number]>
): number | null {
  for (let i = Math.min(limit, text.length) - 1; i > start; i--) {
    if (indexInSpans(i, spans)) continue;
    const ch = text[i]!;
    if (/\s/.test(ch) || ch === "," || ch === ";") {
      const next = i + 1;
      if (next < text.length && !indexInSpans(next, spans)) return next;
    }
  }
  return null;
}

/**
 * Split long English prose for API translation. Pieces concatenate with `""`
 * back to `text`. Prefer paragraph, then sentence boundaries; never cut inside
 * a backticked literal. Oversized atomic spans stay intact (may exceed maxChars).
 */
export function splitProseForTranslation(
  text: string,
  maxChars: number = PROSE_CHUNK_MAX_CHARS
): string[] {
  if (text.length <= maxChars) return [text];

  const spans = backtickSpans(text);
  const points = proseSplitPoints(text);
  const pieces: string[] = [];
  let start = 0;

  while (start < text.length) {
    const remaining = text.length - start;
    if (remaining <= maxChars) {
      pieces.push(text.slice(start));
      break;
    }

    const limit = start + maxChars;
    let best = -1;
    for (const p of points) {
      if (p <= start) continue;
      if (p > limit) break;
      best = p;
    }

    if (best <= start) {
      const soft = softBreakBefore(text, start, limit, spans);
      if (soft !== null && soft > start) {
        best = soft;
      } else {
        // Hard cut at limit, but never inside a backtick span: jump to span end.
        let cut = limit;
        if (indexInSpans(cut, spans)) {
          const span = spans.find(([a, b]) => cut >= a && cut < b)!;
          cut = span[1];
          if (cut <= start) {
            // Entire remaining text is one giant span; emit it whole.
            pieces.push(text.slice(start));
            break;
          }
        }
        best = cut;
      }
    }

    pieces.push(text.slice(start, best));
    start = best;
  }

  if (pieces.length === 0) return [text];
  if (pieces.join("") !== text) return [text];
  return pieces;
}

/**
 * Translate long prose piece-by-piece with a stubbable piece translator.
 * Per piece: `finish_reason=length` retries once, then throws (caller isolates).
 */
export async function translateProseByChunks(
  english: string,
  translatePiece: (piece: string) => Promise<{ content: string; finishReason: string | null }>,
  options?: {
    maxChars?: number;
    langCode?: string;
    onLengthRetry?: (piece: string) => void;
  }
): Promise<string> {
  const maxChars = options?.maxChars ?? PROSE_CHUNK_MAX_CHARS;
  const langCode = options?.langCode ?? "?";
  const pieces = splitProseForTranslation(english, maxChars);
  const out: string[] = [];

  for (const piece of pieces) {
    let result = await translatePiece(piece);
    if (result.finishReason === "length") {
      options?.onLengthRetry?.(piece);
      console.warn(
        `[${langCode}] prose piece hit token limit (finish_reason=length); retrying once`
      );
      result = await translatePiece(piece);
      if (result.finishReason === "length") {
        throw new Error(
          `Prose translation truncated for ${langCode} (finish_reason=length after retry); refusing to cache partial content`
        );
      }
    }
    out.push(result.content.trim());
  }

  return out.join(pieces.length > 1 ? " " : "").trim();
}

/**
 * Sanity-check a filled cache value: non-empty, and not cut mid-phrase when the
 * English source does not end that way. Length ratio vs English is a soft signal
 * for very short translations of long Latin-script sources (skipped for CJK).
 */
export function proseTranslationLooksBad(
  english: string,
  translated: string,
  lang?: string
): string | null {
  if (!translated || !translated.trim()) return "empty translation";
  const enTrim = english.trimEnd();
  const trTrim = translated.trimEnd();
  if (!hasDanglingTail(enTrim) && hasDanglingTail(trTrim)) {
    return "ends with a dangling comma/conjunction while English does not";
  }
  // Soft length check: skip for CJK (compact script). For Latin locales, a
  // translation under ~35% of a long English source is suspicious.
  if (
    !lang ||
    !CJK_PROSE_LOCALES.has(lang)
  ) {
    if (enTrim.length >= 400 && trTrim.length < enTrim.length * 0.35) {
      return `suspiciously short (${trTrim.length} vs ${enTrim.length} English chars)`;
    }
  }
  try {
    protectProseUrls(english, translated);
  } catch (error) {
    return (error as Error).message;
  }
  const bt = backtickLiteralsChanged(english, translated);
  if (bt) return bt;
  return null;
}

/** True when an existing/new cache value should be re-translated. */
export function proseCacheEntryNeedsRepair(
  lang: string,
  english: string,
  existing: string
): string | null {
  const identical =
    REJECT_IDENTICAL_PROSE_LOCALES.has(lang) && existing.trim() === english.trim();
  if (identical) return "identical to English";
  return proseTranslationLooksBad(english, existing, lang);
}

/**
 * Ensure every `english` string has a cache entry for `lang`, calling `translate`
 * for misses and for existing entries that fail {@link proseCacheEntryNeedsRepair}.
 * Truncation / empty / identical / backtick-drift results are retried once then
 * reported. Empty values are never written. A thrown translate error is isolated
 * (warn + continue; keep any prior cache value). Backtick-drift after retry is
 * not written (key left missing for a later run). Identical-to-English still
 * caches after a warning. Returns the number of newly filled entries.
 */
export async function fillProseCache(
  lang: string,
  englishStrings: Iterable<string>,
  translate: ProseTranslator,
  root = ROOT
): Promise<{ filled: number; cache: ProseCache; warnings: string[]; failures: string[] }> {
  const cache = loadProseCache(lang, root);
  let filled = 0;
  const warnings: string[] = [];
  const failures: string[] = [];
  const seen = new Set<string>();
  const todo: string[] = [];
  const rejectIdentical = REJECT_IDENTICAL_PROSE_LOCALES.has(lang);

  for (const english of englishStrings) {
    if (!english || !english.trim()) continue;
    const key = proseCacheKey(lang, english);
    if (seen.has(key)) continue;
    seen.add(key);
    const existing = cache[key];
    if (existing !== undefined) {
      const reason = proseCacheEntryNeedsRepair(lang, english, existing);
      if (!reason) continue;
      console.warn(`[${lang}] prose ${key}: repairing cache entry (${reason})`);
    }
    todo.push(english);
  }

  for (let i = 0; i < todo.length; i++) {
    const english = todo[i]!;
    const key = proseCacheKey(lang, english);
    const preview = english.length > 60 ? `${english.slice(0, 57)}...` : english;
    console.log(`[${lang}] prose ${i + 1}/${todo.length} (${english.length} chars): ${JSON.stringify(preview)}`);

    let translated: string;
    try {
      translated = (await translate(english, lang)).trim();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const line = `${lang} key ${key}: ${msg}`;
      warnings.push(line);
      failures.push(line);
      console.warn(`[${lang}] prose ${key}: translate failed; leaving uncached and continuing (${msg})`);
      continue;
    }

    let bad = proseTranslationLooksBad(english, translated, lang);
    let identical = rejectIdentical && translated === english.trim();
    if (bad || identical) {
      const reason = identical ? "identical to English source" : bad!;
      console.warn(`[${lang}] prose ${key}: ${reason}; retrying once`);
      try {
        translated = (await translate(english, lang)).trim();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const line = `${lang} key ${key}: ${msg}`;
        warnings.push(line);
        failures.push(line);
        console.warn(`[${lang}] prose ${key}: translate failed on retry; leaving uncached and continuing (${msg})`);
        continue;
      }
      bad = proseTranslationLooksBad(english, translated, lang);
      identical = rejectIdentical && translated === english.trim();
      if (bad || identical) {
        const finalReason = identical ? "identical to English source" : bad!;
        warnings.push(`${lang} key ${key}: ${finalReason}`);
        console.warn(`[${lang}] prose ${key}: still bad after retry (${finalReason})`);
      }
    }

    // Never persist an empty value after a warning.
    if (!translated.trim()) {
      if (cache[key] !== undefined) delete cache[key];
      saveProseCache(lang, cache, root);
      continue;
    }

    // Never persist altered literals or external links after a failed retry.
    if (bad && /backticked literal|external URL/.test(bad)) {
      if (cache[key] !== undefined) {
        delete cache[key];
        saveProseCache(lang, cache, root);
      }
      console.warn(`[${lang}] prose ${key}: skipping cache write (${bad})`);
      continue;
    }

    cache[key] = translated;
    filled++;
    // Save after each hit so a hung later call does not lose earlier work.
    saveProseCache(lang, cache, root);
  }

  if (failures.length) {
    console.warn(
      `[${lang}] prose fill finished with ${failures.length} failure(s) (isolated; other entries kept):\n  ${failures.join("\n  ")}`
    );
  }

  return { filled, cache, warnings, failures };
}

/** Re-export cache dir for tests that need a temp root. */
export const CODE_PAGE_PROSE_CACHE_DIR = CACHE_DIR;
