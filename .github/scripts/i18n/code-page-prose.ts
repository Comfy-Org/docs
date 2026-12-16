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

/** Conjunction / dangling-comma endings that usually mean a truncated translation. */
const DANGLING_TAIL =
  /(?:,|،|、|，|und|oder|and|or|y|o|e|и|или|と|や|및|또는|和|或)\s*$/i;

/**
 * Sanity-check a filled cache value: non-empty, and not cut mid-phrase when the
 * English source does not end that way. Length ratio vs English is a soft signal
 * for very short translations of long sources.
 */
export function proseTranslationLooksBad(english: string, translated: string): string | null {
  if (!translated || !translated.trim()) return "empty translation";
  const enTrim = english.trimEnd();
  const trTrim = translated.trimEnd();
  if (!DANGLING_TAIL.test(enTrim) && DANGLING_TAIL.test(trTrim)) {
    return "ends with a dangling comma/conjunction while English does not";
  }
  // Soft length check: a translation under ~35% of a long English source is suspicious.
  if (enTrim.length >= 400 && trTrim.length < enTrim.length * 0.35) {
    return `suspiciously short (${trTrim.length} vs ${enTrim.length} English chars)`;
  }
  return null;
}

/**
 * Ensure every `english` string has a cache entry for `lang`, calling `translate`
 * for misses. For non-Latin locales, a value identical to English is retried once
 * then reported. Truncation / empty results are also retried once then reported.
 * Returns the number of newly filled entries.
 */
export async function fillProseCache(
  lang: string,
  englishStrings: Iterable<string>,
  translate: ProseTranslator,
  root = ROOT
): Promise<{ filled: number; cache: ProseCache; warnings: string[] }> {
  const cache = loadProseCache(lang, root);
  let filled = 0;
  const warnings: string[] = [];
  const seen = new Set<string>();
  const todo: string[] = [];
  const rejectIdentical = NON_LATIN_PROSE_LOCALES.has(lang);

  for (const english of englishStrings) {
    if (!english || !english.trim()) continue;
    const key = proseCacheKey(lang, english);
    if (seen.has(key)) continue;
    seen.add(key);
    const existing = cache[key];
    if (existing !== undefined) {
      // Patch non-Latin entries that stored the English source unchanged, and
      // truncated/empty values so --fill-translations can repair them.
      const identical = rejectIdentical && existing.trim() === english.trim();
      const bad = proseTranslationLooksBad(english, existing);
      if (!identical && !bad) continue;
      console.warn(
        `[${lang}] prose ${key}: repairing cache entry (${identical ? "identical to English" : bad})`
      );
    }
    todo.push(english);
  }

  for (let i = 0; i < todo.length; i++) {
    const english = todo[i]!;
    const key = proseCacheKey(lang, english);
    const preview = english.length > 60 ? `${english.slice(0, 57)}...` : english;
    console.log(`[${lang}] prose ${i + 1}/${todo.length} (${english.length} chars): ${JSON.stringify(preview)}`);

    let translated = (await translate(english, lang)).trim();
    let bad = proseTranslationLooksBad(english, translated);
    const identical = rejectIdentical && translated === english.trim();
    if (bad || identical) {
      const reason = identical ? "identical to English source" : bad!;
      console.warn(`[${lang}] prose ${key}: ${reason}; retrying once`);
      translated = (await translate(english, lang)).trim();
      bad = proseTranslationLooksBad(english, translated);
      const stillIdentical = rejectIdentical && translated === english.trim();
      if (bad || stillIdentical) {
        const finalReason = stillIdentical ? "identical to English source" : bad!;
        warnings.push(`${lang} key ${key}: ${finalReason}`);
        console.warn(`[${lang}] prose ${key}: still bad after retry (${finalReason}); keeping value`);
      }
    }

    cache[key] = translated;
    filled++;
    // Save after each hit so a hung later call does not lose earlier work.
    saveProseCache(lang, cache, root);
  }
  return { filled, cache, warnings };
}

/** Re-export cache dir for tests that need a temp root. */
export const CODE_PAGE_PROSE_CACHE_DIR = CACHE_DIR;
