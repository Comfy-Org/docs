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

/**
 * Ensure every `english` string has a cache entry for `lang`, calling `translate`
 * for misses. Returns the number of newly filled entries.
 */
export async function fillProseCache(
  lang: string,
  englishStrings: Iterable<string>,
  translate: ProseTranslator,
  root = ROOT
): Promise<{ filled: number; cache: ProseCache }> {
  const cache = loadProseCache(lang, root);
  let filled = 0;
  const seen = new Set<string>();
  const todo: string[] = [];
  for (const english of englishStrings) {
    if (!english || !english.trim()) continue;
    const key = proseCacheKey(lang, english);
    if (seen.has(key) || cache[key] !== undefined) {
      seen.add(key);
      continue;
    }
    seen.add(key);
    todo.push(english);
  }
  for (let i = 0; i < todo.length; i++) {
    const english = todo[i]!;
    const key = proseCacheKey(lang, english);
    const preview = english.length > 60 ? `${english.slice(0, 57)}...` : english;
    console.log(`[${lang}] prose ${i + 1}/${todo.length} (${english.length} chars): ${JSON.stringify(preview)}`);
    cache[key] = await translate(english, lang);
    filled++;
    // Save after each hit so a hung later call does not lose earlier work.
    saveProseCache(lang, cache, root);
  }
  return { filled, cache };
}

/** Re-export cache dir for tests that need a temp root. */
export const CODE_PAGE_PROSE_CACHE_DIR = CACHE_DIR;
