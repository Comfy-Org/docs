import { protectProseUrls } from "./link-boundaries.ts";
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
  PROSE_CHUNK_MAX_CHARS,
  proseCacheEntryNeedsRepair,
  proseCacheKey,
  proseTranslationLooksBad,
  saveProseCache,
  splitProseForTranslation,
  translateProseByChunks,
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

  test("splitProseForTranslation packs under maxChars and never cuts backticks", () => {
    const lit = "`thinking.type = disabled`";
    const sentence = `Configure ${lit}. `;
    const english = sentence.repeat(40); // well over 1500
    expect(english.length).toBeGreaterThan(PROSE_CHUNK_MAX_CHARS);

    const pieces = splitProseForTranslation(english);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join("")).toBe(english);
    for (const piece of pieces) {
      expect(piece.length).toBeLessThanOrEqual(PROSE_CHUNK_MAX_CHARS);
      // Every backtick in a piece is paired (no mid-literal cut).
      expect((piece.match(/`/g) ?? []).length % 2).toBe(0);
    }
    // Short strings stay one piece.
    expect(splitProseForTranslation("Short.")).toEqual(["Short."]);
  });

  test("translateProseByChunks splits long prose and reassembles with a stub", async () => {
    const unit = "Alpha sentence one. Beta sentence two. ";
    const english = unit.repeat(50);
    const seen: string[] = [];
    const translated = await translateProseByChunks(
      english,
      async (piece) => {
        seen.push(piece);
        return { content: `ES(${piece.trim()})`, finishReason: "stop" };
      },
      { maxChars: 80, langCode: "es" }
    );
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.join("")).toBe(english);
    expect(translated.startsWith("ES(")).toBe(true);
    expect(translated).toContain("ES(Alpha sentence one.");
  });

  test("fillProseCache isolates a throwing string and finishes the batch", async () => {
    const root = mkdtempSync(join(tmpdir(), "code-page-prose-iso-"));
    try {
      const { filled, cache, failures, warnings } = await fillProseCache(
        "es",
        ["Keep me", "Boom", "Also keep"],
        async (english) => {
          if (english === "Boom") throw new Error("finish_reason=length after retry");
          return `ES:${english}`;
        },
        root
      );
      expect(filled).toBe(2);
      expect(lookupProse(cache, "es", "Keep me")).toBe("ES:Keep me");
      expect(lookupProse(cache, "es", "Also keep")).toBe("ES:Also keep");
      expect(cache[proseCacheKey("es", "Boom")]).toBeUndefined();
      expect(failures.length).toBe(1);
      expect(warnings.some((w) => /Boom|finish_reason/.test(w))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("backtick-drift after retry leaves the key uncached", async () => {
    const root = mkdtempSync(join(tmpdir(), "code-page-prose-bt-"));
    try {
      const english = "Set `thinking.type = disabled` to skip.";
      const key = proseCacheKey("es", english);
      let calls = 0;
      const { filled, cache, warnings } = await fillProseCache(
        "es",
        [english],
        async () => {
          calls++;
          return "Configura thinking.type = disabled para omitir."; // dropped backticks
        },
        root
      );
      expect(calls).toBe(2);
      expect(filled).toBe(0);
      expect(cache[key]).toBeUndefined();
      expect(warnings.some((w) => /backticked literal/.test(w))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

test("fenced examples do not turn surrounding prose into code literals", () => {
  const source = "```json\n{}\n```\nUse `size`.";
  expect(backtickLiteralsChanged(source, source.replace("Use", "使用"))).toBeNull();
  expect(backtickLiteralsChanged(source, source.replace("size", "尺寸"))).toContain("size");
});

describe("external links in localized Router prose", () => {
  const url = "https://docs.byteplus.com/en/docs/byteplusvoice/audiotags";
  test("BytePlus URLs stop before CJK punctuation and Korean particles (#2873)", () => {
    for (const suffix of ["）。每个汉字按", "）。各漢字は", "；有关端点", "、次", "를 참조하세요."]) {
      expect(protectProseUrls(`See (${url}).`, `参照（${url}${suffix}`))
        .toBe(`参照（[${url}](${url})${suffix}`);
    }
  });
  test("keeps explicit links and inline code intact", () => {
    const text = `[${url}](${url}) and \`${url}\``;
    expect(protectProseUrls(text, text)).toBe(text);
  });
  test("rejects missing, added or changed destinations", () => {
    expect(() => protectProseUrls(url, "无链接")).toThrow("Missing external URL");
    expect(() => protectProseUrls("none", url)).toThrow("Unexpected external URL");
    expect(proseTranslationLooksBad(url, url + "/other", "zh")).toContain("external URL");
  });
});

test("soft warnings cannot hide a dropped URL on a cache fill retry", async () => {
  const root = mkdtempSync(join(tmpdir(), "prose-missing-url-"));
  try {
    const source = "Read https://example.org/documentation for details.";
    let attempts = 0;
    const result = await fillProseCache("zh", [source], async () => {
      attempts++;
      return "请阅读，";
    }, root);
    expect(attempts).toBe(2);
    expect(result.filled).toBe(0);
    expect(loadProseCache("zh", root)[proseCacheKey("zh", source)]).toBeUndefined();
    expect(result.warnings.join(" ")).toContain("Missing external URL");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
