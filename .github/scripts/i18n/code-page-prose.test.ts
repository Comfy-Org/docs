import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  fillProseCache,
  loadProseCache,
  lookupProse,
  MissingProseCacheError,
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
