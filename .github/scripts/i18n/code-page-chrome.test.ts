import { describe, expect, test } from "bun:test";
import {
  assertChromeCoverage,
  fill,
  getChrome,
  LOCALE_CHROME,
  translationLocaleCodes,
} from "./code-page-chrome.ts";

describe("code-page-chrome", () => {
  test("covers every locale in translation-config.json with the same key set as en", () => {
    expect(() => assertChromeCoverage()).not.toThrow();
    const codes = translationLocaleCodes();
    expect(codes.length).toBeGreaterThanOrEqual(6);
    for (const code of codes) {
      expect(LOCALE_CHROME[code]).toBeDefined();
      expect(Object.keys(LOCALE_CHROME[code]!).sort()).toEqual(
        Object.keys(LOCALE_CHROME.en!).sort()
      );
    }
  });

  test("fill substitutes {name} tokens", () => {
    expect(fill("Use {name} with Comfy Router", { name: "Embroidery" })).toBe(
      "Use Embroidery with Comfy Router"
    );
    expect(fill("Call {model}", { model: "hi3d/embroidery" })).toBe("Call hi3d/embroidery");
  });

  test("getChrome rejects unknown locales", () => {
    expect(() => getChrome("nope")).toThrow(/No code-page chrome/);
  });
});
