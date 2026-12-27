import { describe, expect, test } from "bun:test";
import { buildTranslationInstructions } from "./translation-instructions.ts";

const langs = [
  { code: "zh", name: "Simplified Chinese" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "es", name: "Spanish" },
  { code: "de", name: "German" },
  { code: "ru", name: "Russian" },
];

describe("buildTranslationInstructions", () => {
  test("every locale keeps the model-first title formula", () => {
    for (const lang of langs) {
      const text = buildTranslationInstructions(lang, ["ComfyUI"]);
      expect(text).toContain("never with `ComfyUI`");
      expect(text).toContain("zh `{Model}：ComfyUI {capability}` (fullwidth `：`)");
      expect(text).toContain("ja `{Model}: ComfyUI {capability}` (ASCII `:`)");
      expect(text).toContain("ko `{Model}: ComfyUI {capability}` (ASCII `:`)");
    }
  });

  test("every locale caps the frontmatter description at 160 characters", () => {
    for (const lang of langs) {
      const text = buildTranslationInstructions(lang, []);
      expect(text).toContain("Frontmatter `description` in every locale is 40 to 160 characters");
    }
  });

  test("German prose uses German numeric separators", () => {
    const de = buildTranslationInstructions({ code: "de", name: "German" }, []);
    expect(de).toContain("`100.000`, `2.000.000`, `0,5 mm`");
    const zh = buildTranslationInstructions({ code: "zh", name: "Simplified Chinese" }, []);
    expect(zh).not.toContain("German separators");
  });

  test("Russian keeps the case after при", () => {
    const ru = buildTranslationInstructions({ code: "ru", name: "Russian" }, []);
    expect(ru).toContain("`при значении`");
    expect(ru).toContain("never `при значения`");
  });

  test("link preservation rules survive the extraction", () => {
    const text = buildTranslationInstructions(langs[0], []);
    expect(text).toContain("Keep Markdown reference definitions and their reference IDs unchanged");
    expect(text).toContain("Do not expand repeated references into inline links");
    expect(text).toContain("Preserve Markdown link destinations and translate only their labels");
  });

  test("title rule states precedence over preservation and over the formula", () => {
    const text = buildTranslationInstructions(langs[0], []);
    expect(text).toContain("a frontmatter `title` that violates the title rule below");
    expect(text).toContain("a title that already complies with the title rule is preserved as is");
    expect(text).toContain("on a model or tutorial page built around one model name leads with the official model name");
    expect(text).toContain("`Wan Animate 2: Motion Transfer`");
    expect(text).toContain("do not insert `ComfyUI` or the locale equivalent just to match the formula");
    expect(text).toContain("Interface, development and utility pages with no single model to lead with keep their own title shape");
  });

  test("description rule forbids padding short copy", () => {
    const text = buildTranslationInstructions(langs[0], []);
    expect(text).toContain("Do not pad a description that already states its facts");
  });

  test("German rule declares itself the numeric-preservation exception", () => {
    const de = buildTranslationInstructions({ code: "de", name: "German" }, []);
    expect(de).toContain("This is the one exception to exact numeric preservation");
    const base = buildTranslationInstructions({ code: "es", name: "Spanish" }, []);
    expect(base).toContain("The only exception is German running prose");
  });

  test("preserve terms are injected", () => {
    const text = buildTranslationInstructions(langs[0], ["ComfyUI", "LoRA"]);
    expect(text).toContain("Do NOT translate these technical terms: ComfyUI, LoRA");
  });
});
