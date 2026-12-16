import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  backtickLiteralsChanged,
  fillProseCache,
  hasDanglingTail,
  loadProseCache,
  lookupProse,
  MissingProseCacheError,
  proseCacheEntryNeedsRepair,
  proseCacheKey,
  proseTranslationLooksBad,
  saveProseCache,
} from "./code-page-prose.ts";

describe("code-page-prose cache", () => {
  test("proseCacheKey is 16 hex chars of sha256(lang + NUL + english)", () => {
    const key = proseCacheKey("es", "hello");
    expect(key).toMatch(/^[a-f0-9]{16}$/);
    expect(key).not.toBe(proseCacheKey("de", "hello"));
    expect(key).not.toBe(proseCacheKey("es", "hello!"));
  });

  test("missing cache entry throws a named error", () => {
    expect(() => lookupProse({}, "es", "Maximum number of thread colors.")).toThrow(
      MissingProseCacheError
    );
    try {
      lookupProse({}, "es", "Maximum number of thread colors.");
    } catch (e) {
      expect(e).toBeInstanceOf(MissingProseCacheError);
      const err = e as MissingProseCacheError;
      expect(err.lang).toBe("es");
      expect(err.english).toBe("Maximum number of thread colors.");
      expect(err.message).toContain("es");
      expect(err.message).toContain("Maximum number of thread colors.");
    }
  });

  test("--fill-translations path works with a stubbed translator (no network)", async () => {
    const root = mkdtempSync(join(tmpdir(), "code-page-prose-"));
    try {
      const calls: string[] = [];
      const { filled, cache } = await fillProseCache(
        "es",
        ["Alpha", "Beta", "Alpha"],
        async (english, lang) => {
          calls.push(`${lang}:${english}`);
          return `ES:${english}`;
        },
        root
      );
      expect(filled).toBe(2);
      expect(calls).toEqual(["es:Alpha", "es:Beta"]);
      expect(lookupProse(cache, "es", "Alpha")).toBe("ES:Alpha");
      expect(lookupProse(loadProseCache("es", root), "es", "Beta")).toBe("ES:Beta");

      // Second fill is a no-op when entries exist.
      const again = await fillProseCache(
        "es",
        ["Alpha", "Beta"],
        async () => {
          throw new Error("should not call translator");
        },
        root
      );
      expect(again.filled).toBe(0);

      // Keys are sorted on disk.
      saveProseCache("es", { z: "1", a: "2" }, root);
      const raw = await Bun.file(
        join(root, ".github/scripts/i18n/cache/code-pages.es.json")
      ).text();
      expect(raw.indexOf('"a"')).toBeLessThan(raw.indexOf('"z"'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("proseTranslationLooksBad flags empty and dangling tails", () => {
    expect(proseTranslationLooksBad("Hello world.", "")).toBe("empty translation");
    expect(proseTranslationLooksBad("Hello world.", "Hallo,")).toContain("dangling");
    expect(proseTranslationLooksBad("Hello,", "Hallo,")).toBeNull();
  });

  test("dangling-tail requires a word boundary before alphabetic conjunctions", () => {
    // False positives from the old suffix match (texto / text / color / and inside words).
    expect(hasDanglingTail("texto")).toBe(false);
    expect(hasDanglingTail("text")).toBe(false);
    expect(hasDanglingTail("color")).toBe(false);
    expect(hasDanglingTail("The value is standard")).toBe(false);
    expect(proseTranslationLooksBad("Hello world.", "texto")).toBeNull();
    expect(proseTranslationLooksBad("Hello world.", "text")).toBeNull();
    // Real dangling conjunctions / punctuation still flag.
    expect(hasDanglingTail("something or")).toBe(true);
    expect(hasDanglingTail("something and")).toBe(true);
    expect(hasDanglingTail("quelque chose e")).toBe(true);
    expect(hasDanglingTail("something und")).toBe(true);
    expect(hasDanglingTail("cut mid,")).toBe(true);
    expect(proseTranslationLooksBad("A full English sentence.", "Una frase o")).toContain(
      "dangling"
    );
  });

  test("length guard skips compact CJK prose", () => {
    const english = "x".repeat(400);
    const short = "あ".repeat(50); // under 35% of 400
    expect(proseTranslationLooksBad(english, short, "es")).toContain("suspiciously short");
    expect(proseTranslationLooksBad(english, short, "ja")).toBeNull();
    expect(proseTranslationLooksBad(english, short, "zh")).toBeNull();
    expect(proseTranslationLooksBad(english, short, "ko")).toBeNull();
  });

  test("backticked literals must be preserved", () => {
    const en = "Send `created` or `failed`.";
    expect(backtickLiteralsChanged(en, "Envía `created` o `failed`.")).toBeNull();
    expect(backtickLiteralsChanged(en, "Envía creado o fallido.")).toContain("created");
    expect(proseTranslationLooksBad(en, "Envía creado o `failed`.")).toContain("created");
  });

  test("fillProseCache never persists an empty translation", async () => {
    const root = mkdtempSync(join(tmpdir(), "code-page-prose-empty-"));
    try {
      const key = proseCacheKey("es", "Hello");
      saveProseCache("es", { [key]: "   " }, root);
      const { filled, cache, warnings } = await fillProseCache(
        "es",
        ["Hello"],
        async () => "",
        root
      );
      expect(filled).toBe(0);
      expect(cache[key]).toBeUndefined();
      expect(warnings.some((w) => /empty/.test(w))).toBe(true);
      expect(proseCacheEntryNeedsRepair("es", "Hello", "")).toBe("empty translation");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("non-Latin fill retries identical-to-English once then warns", async () => {
    const root = mkdtempSync(join(tmpdir(), "code-page-prose-id-"));
    try {
      let calls = 0;
      const { filled, warnings } = await fillProseCache(
        "ru",
        ["Optional. Asks for an image task."],
        async (english) => {
          calls++;
          return english; // simulate failed translate
        },
        root
      );
      expect(filled).toBe(1);
      expect(calls).toBe(2);
      expect(warnings.some((w) => /identical to English/.test(w))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
