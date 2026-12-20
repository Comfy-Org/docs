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

  test("preserve terms are injected", () => {
    const text = buildTranslationInstructions(langs[0], ["ComfyUI", "LoRA"]);
    expect(text).toContain("Do NOT translate these technical terms: ComfyUI, LoRA");
  });
});
