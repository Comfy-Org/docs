import { describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  isOpaqueBody,
  isQueuedOnly,
  loadModelSchema,
  modalityCell,
  modalityLine,
  MODEL_NOTICES,
  modelNotices,
  MODEL_LINK_NOTES,
  modelLinkNotes,
  modelPageRedirects,
  modelsNav,
  opaqueOutputExample,
  outputContent,
  catalogSummary,
  outputSchemaFields,
  providerCoverage,
  providerRelationRows,
  queuedOnlyNotice,
  readModalities,
  readRelations,
  renderDerivedPage,
  renderDocsJson,
  renderModelsIndex,
  renderPage,
  renderProvidersPage,
  servingProvidersSection,
  withTranslationMeta,
  type Spec,
} from "./gen-code-pages.ts";
import {
  createLocaleCtx,
  englishSourceHash,
  localePageContentStale,
  localePageNeedsRender,
  pageMatchesOnly,
  parseOnlyArg,
  prose,
  partitionOnlyArg,
  readTranslationSourceHash,
  withLocaleCtx,
} from "../i18n/code-page-locale.ts";
import {
  loadProseCache,
  proseCacheKey,
  saveProseCache,
  type ProseCache,
} from "../i18n/code-page-prose.ts";

const ROOT = join(import.meta.dir, "../../..");

/** Assert generated MDX has no welded ParamField/Tab markup and balanced tags. */
function assertNoWeldedMarkup(mdx: string) {
  for (const line of mdx.split("\n")) {
    expect(line).not.toMatch(/<\/[A-Z][A-Za-z0-9]*>\S/);
    expect(line).not.toMatch(/<\/Tab><Tab/);
    // Doubled closing paren after a markdown link (common weld from bad templates).
    expect(line).not.toMatch(/\]\([^)\n]+\)\)/);
    if (/^<(ParamField|ResponseField)\b/.test(line.trim())) {
      expect(line.trim().endsWith(">")).toBe(true);
      expect(line.trim()).toMatch(/>$/);
      // Opening tag line must not carry prose after `>`
      expect(line.trim()).toMatch(/^<(ParamField|ResponseField)\b[^>]*>$/);
    }
  }
  for (const tag of ["ParamField", "ResponseField", "Tab", "Tabs", "Note", "Warning"]) {
    const open = [...mdx.matchAll(new RegExp(`<${tag}\\b`, "g"))].length;
    const close = [...mdx.matchAll(new RegExp(`</${tag}>`, "g"))].length;
    expect(close).toBe(open);
  }
}

function cacheFromPairs(lang: string, pairs: [string, string][]): ProseCache {
  const cache: ProseCache = {};
  for (const [en, tr] of pairs) cache[proseCacheKey(lang, en)] = tr;
  return cache;
}

/** Collect every English prose string a locale render needs, then seed a fake cache (offline). */
function seedProseCacheFromRender(lang: string, render: () => void): ProseCache {
  const collect = createLocaleCtx(lang, { cache: {}, fillMode: true });
  withLocaleCtx(collect, render);
  return cacheFromPairs(
    lang,
    [...collect.pending].map((en) => [en, `${lang.toUpperCase()}:${en}`] as [string, string])
  );
}

/**
 * A miniature of `ElevenLabsAudioResult`: the component declares
 * `x-comfy-router-output-media-type` in cloud, so the served 200 is keyed by a wildcard
 * media type rather than `application/json` and its schema is an opaque binary body.
 */
const BINARY_200 = {
  "*/*": {
    schema: {
      type: "string",
      format: "binary",
      description: "Raw audio bytes. The encoding follows the requested output_format.",
      example: "(binary audio bytes)",
    },
  },
};

const JSON_200 = { "application/json": { schema: { type: "object", properties: { id: { type: "string" } } } } };

const modelSchema = (content: Record<string, any>) => {
  const res = outputContent(content)!;
  return { authored: true, output: res.schema, outputExample: res.example ?? res.schema?.example, outputMediaType: res.mediaType, components: {} };
};

describe("outputContent: the 200's media type", () => {
  test("prefers application/json when the response offers it", () => {
    expect(outputContent({ ...JSON_200, ...BINARY_200 })!.mediaType).toBe("application/json");
  });

  test("falls back to the one non-JSON entry instead of reporting no schema", () => {
    const res = outputContent(BINARY_200)!;
    expect(res.mediaType).toBe("*/*");
    expect(res.schema.format).toBe("binary");
  });

  test("a 200 with no content at all still has no schema", () => {
    expect(outputContent(undefined)).toBeUndefined();
    expect(outputContent({})).toBeUndefined();
  });
});

describe("loadModelSchema: the ElevenLabs binary models", () => {
  for (const model of ["elevenlabs/eleven_v3", "elevenlabs/eleven_sfx_v2"]) {
    test(`${model} reads the schema published under its own media type`, () => {
      const doc = JSON.parse(readFileSync(join(ROOT, "router-schemas", `${model}.json`), "utf8"));
      const content = doc.paths[`/v2/models/${model}`].post.responses["200"].content;
      const s = loadModelSchema(model)!;
      // Wiring: whatever key the synced document uses is the one the page renders from.
      expect(Object.keys(content)).toContain(s.outputMediaType);
      expect(s.output).toEqual(content[s.outputMediaType!].schema);
      // The regression this covers. If a later sync republishes these under
      // `application/json`, this assertion is the intended signal to re-read the pages.
      expect(s.outputMediaType).toBe("*/*");
      expect(s.output.format).toBe("binary");
      expect(s.outputExample).toBe("(binary audio bytes)");
    });
  }

  test("a JSON model keeps reporting application/json", () => {
    const s = loadModelSchema("bria/image-edit-erase")!;
    expect(s.outputMediaType).toBe("application/json");
  });
});

describe("isOpaqueBody", () => {
  test("a scalar body is opaque", () => {
    expect(isOpaqueBody(BINARY_200["*/*"].schema, {})).toBe(true);
  });

  test("an object, an open object, an array and a union stay on the normal field walk", () => {
    expect(isOpaqueBody({ type: "object", properties: { a: {} } }, {})).toBe(false);
    expect(isOpaqueBody({ type: "object" }, {})).toBe(false);
    expect(isOpaqueBody({ type: "array", items: { type: "object" } }, {})).toBe(false);
    expect(isOpaqueBody({ oneOf: [{ type: "string" }, { type: "object" }] }, {})).toBe(false);
    expect(isOpaqueBody({ $ref: "#/components/schemas/R" }, { R: { type: "object", properties: { a: {} } } })).toBe(false);
  });

  test("an absent schema is not opaque, so the placeholder still wins", () => {
    expect(isOpaqueBody(undefined, {})).toBe(false);
  });
});

describe("rendering an opaque 200", () => {
  test("one ResponseField naming the media type, carrying the schema's own prose", () => {
    const out = outputSchemaFields(modelSchema(BINARY_200));
    expect(out).toBe(
      '<ResponseField name="*/*" type="string (binary)">\n  Raw audio bytes. The encoding follows the requested output_format.\n</ResponseField>'
    );
    expect(out).not.toContain("does not declare named properties");
  });

  test("a JSON 200 is untouched: still one field per named property", () => {
    expect(outputSchemaFields(modelSchema(JSON_200))).toBe('<ResponseField name="id" type="string">\n   \n</ResponseField>');
  });

  test("the Examples output is prose, never a JSON fence around the placeholder string", () => {
    const prose = opaqueOutputExample(modelSchema(BINARY_200));
    expect(prose).toContain("Binary body");
    expect(prose).toContain("`*/*`");
    expect(prose).not.toContain("```");
    expect(prose).not.toContain("(binary audio bytes)");
  });
});

describe("the generated pages the Router serves as binary", () => {
  for (const page of ["eleven-v3", "eleven-sfx-v2"]) {
    test(`${page} documents the binary body instead of claiming none is published`, () => {
      const mdx = readFileSync(join(ROOT, "development/comfy-router/models/elevenlabs", page, "code.mdx"), "utf8");
      expect(mdx).not.toContain("Router does not publish an output schema");
      expect(mdx).toContain('<ResponseField name="*/*" type="string (binary)">');
      expect(mdx).toContain("Binary body: raw bytes rather than a JSON document");
    });
  }
});

describe("modelPageRedirects: a pruned page keeps answering on its URL", () => {
  const INDEX = "/development/comfy-router/models";
  const retired = "development/comfy-router/models/kling/kling-v1/code";
  const retiredToo = "development/comfy-router/models/byteplus/seedream-3-0-t2i-250415/code";
  const alive = "development/comfy-router/models/kling/kling-v3/code";
  const handWritten = { source: "/comfy-router-quickstart", destination: "/development/comfy-router/quickstart" };

  test("every pruned page gets a redirect to the catalog landing page, appended in a stable order", () => {
    const out = modelPageRedirects([handWritten], [alive], [retired, retiredToo]);
    expect(out).toEqual([
      handWritten,
      { source: `/${retiredToo}`, destination: INDEX },
      { source: `/${retired}`, destination: INDEX },
    ]);
  });

  test("the source is the form the redirect check compares against: leading slash, no .mdx", () => {
    const [r] = modelPageRedirects([], [], [retired]);
    expect(r.source).toBe("/development/comfy-router/models/kling/kling-v1/code");
    expect(r.source.replace(/^\//, "")).toBe(retired);
  });

  test("a redirect someone already wrote for the pruned page is kept as written, not duplicated", () => {
    const better = { source: `/${retired}`, destination: `/${alive}`, permanent: true };
    const out = modelPageRedirects([better], [alive], [retired]);
    expect(out).toEqual([better]);
  });

  test("a model that comes back loses the redirect that would shadow its page", () => {
    const stale = { source: `/${alive}`, destination: INDEX };
    expect(modelPageRedirects([handWritten, stale], [alive], [])).toEqual([handWritten]);
  });

  test("a page that is both live and pruned is live: no redirect is written over it", () => {
    expect(modelPageRedirects([], [alive], [alive])).toEqual([]);
  });

  test("with nothing pruned and nothing stale, the redirects are returned unchanged", () => {
    const existing = [handWritten, { source: `/${retired}`, destination: INDEX }];
    expect(modelPageRedirects(existing, [alive], [])).toEqual(existing);
  });
});

describe("generated model pages omit Swift examples", () => {
  const page = readFileSync(join(ROOT, "development/comfy-router/models/black-forest-labs/flux-1-kontext/code.mdx"), "utf8");

  test("every delivery mode has Python, TypeScript, and cURL tabs", () => {
    const python = [...page.matchAll(/^```python Python\n/gm)].length;
    const typescript = [...page.matchAll(/^```typescript TypeScript\n/gm)].length;
    const curl = [...page.matchAll(/^```bash cURL\n/gm)].length;

    expect(python).toBeGreaterThan(0);
    expect(typescript).toBe(python);
    expect(curl).toBe(python);
  });

  test("the page has no Swift snippets or setup copy", () => {
    expect(page).not.toContain("Swift");
    expect(page).not.toContain("ComfySwiftSDK");
    expect(page).not.toContain("```swift");
  });

  test("Python examples use the async SDK for both delivery modes", () => {
    expect(page).toContain("from comfy_sdk import AsyncComfy");
    expect(page).toContain("async with AsyncComfy() as client:");
    expect(page).toContain("await client.models.run(");
    expect(page).toContain("await client.models.submit(");
    expect(page).toContain("async for update in handle.iter_events():");
    expect(page).toContain("result = await handle.get()");
    expect(page).toContain("asyncio.run(main())");
    expect(page).not.toContain("from comfy_sdk import Comfy");
  });
});

describe("renderDocsJson: the redirect lands in the real docs.json", () => {
  // A page no provider will ever ship. The real `docs.json` already carries a
  // redirect for every model the generator has retired so far, so a real
  // retired id would find its redirect already present and append nothing.
  const retired = "development/comfy-router/models/test-provider/never-shipped/code";
  const before = JSON.parse(readFileSync(join(ROOT, "docs.json"), "utf8"));
  const nav = modelsNav([{ model: "kling/kling-v3", page: "development/comfy-router/models/kling/kling-v3/code" }]);

  test("a pruned page appends exactly one redirect and leaves the others alone", () => {
    expect(before.redirects.some((r: { source: string }) => r.source === `/${retired}`)).toBe(false);
    const after = JSON.parse(renderDocsJson(nav, { live: [], pruned: [retired] }));
    expect(after.redirects.length).toBe(before.redirects.length + 1);
    expect(after.redirects.slice(0, -1)).toEqual(before.redirects);
    expect(after.redirects.at(-1)).toEqual({ source: `/${retired}`, destination: "/development/comfy-router/models" });
  });

  test("retiring a model removes its localized links but preserves live neighbors", () => {
    const originalLinks = JSON.stringify(before.navigation);
    const localized = [...new Set([...originalLinks.matchAll(/"ja\/(development\/comfy-router\/models\/[^"]+\/code)"/g)].map((m) => m[1]))];
    expect(localized.length).toBeGreaterThan(1);
    const [removed, kept] = localized;
    const after = JSON.parse(renderDocsJson(nav, {
      live: [kept],
      pruned: [{ page: removed, destination: "/" + kept }],
    }));
    const links = JSON.stringify(after.navigation);
    for (const { language } of before.navigation.languages) {
      if (language === "en") continue;
      const retiredLink = JSON.stringify(`${language}/${removed}`);
      const liveLink = JSON.stringify(`${language}/${kept}`);
      expect(originalLinks).toContain(retiredLink);
      expect(originalLinks).toContain(liveLink);
      expect(links).not.toContain(retiredLink);
      expect(links).toContain(liveLink);
    }
  });

  test("nothing pruned means the redirects are byte-for-byte what was there", () => {
    const after = JSON.parse(renderDocsJson(nav, { live: [], pruned: [] }));
    expect(after.redirects).toEqual(before.redirects);
    // Preserve the authored key order, including settings added after redirects.
    expect(Object.keys(after)).toEqual(Object.keys(before));
    const enBefore = before.navigation.languages.find((l: { language: string }) => l.language === "en");
    const enAfter = after.navigation.languages.find((l: { language: string }) => l.language === "en");
    expect(enAfter.tabs.filter((t: { tab: string }) => t.tab !== "Comfy Router"))
      .toEqual(enBefore.tabs.filter((t: { tab: string }) => t.tab !== "Comfy Router"));
    const routerBefore = enBefore.tabs.find((t: { tab: string }) => t.tab === "Comfy Router");
    const routerAfter = enAfter.tabs.find((t: { tab: string }) => t.tab === "Comfy Router");
    expect(routerAfter.pages.find((p: { group?: string }) => p.group === "Models")).toEqual(nav);
    expect(routerAfter.pages.filter((p: { group?: string }) => p.group !== "Models"))
      .toEqual(routerBefore.pages.filter((p: { group?: string }) => p.group !== "Models"));
  });
});

// ---------------------------------------------------------------------------
// Alt-provider legs: `x-comfy-router-alt-providers` on a native document,
// `x-comfy-router-alias-of` on the alias document the exporter publishes for it.
// Fixtures are inline: `router-schemas/` is sync-owned, so a fixture document
// cannot live there, and none of the functions below reads the disk.
// ---------------------------------------------------------------------------

const NATIVE = "vertexai/gemini-3-pro-image";
const NATIVE_PAGE = "development/comfy-router/models/google/nano-banana-pro/code";
const FAL_LEG = { provider: "fal", model_id: "fal/fal-nano-banana-pro" };
const WAVESPEED_LEG = { provider: "wavespeed", model_id: "wavespeed/wavespeed-nano-banana-pro" };
const TENCENT_HELD_LEG = { provider: "tencent" };

describe("readRelations: the two extensions BE-15959 publishes", () => {
  test("a native document lists its legs, sorted by provider so the page does not churn", () => {
    const r = readRelations(NATIVE, { paths: {}, "x-comfy-router-alt-providers": [WAVESPEED_LEG, FAL_LEG] });
    expect(r.alias).toBeUndefined();
    expect(r.altProviders).toEqual([FAL_LEG, WAVESPEED_LEG]);
  });

  test("an alias document names its native target and the provider serving it", () => {
    const r = readRelations("fal/fal-nano-banana-pro", {
      paths: {},
      "x-comfy-router-alias-of": NATIVE,
      "x-comfy-router-alias-provider": "fal",
    });
    expect(r).toEqual({ altProviders: [], alias: { aliasOf: NATIVE, provider: "fal" } });
  });

  test("an alias with no `alias-provider` falls back to its own namespace", () => {
    const r = readRelations("fal/fal-nano-banana-pro", { paths: {}, "x-comfy-router-alias-of": NATIVE });
    expect(r.alias).toEqual({ aliasOf: NATIVE, provider: "fal" });
  });

  test("a document from before the extensions existed has no relationship at all", () => {
    expect(readRelations(NATIVE, { paths: {} })).toEqual({ altProviders: [] });
  });

  test("malformed values are dropped rather than rendered as `undefined`", () => {
    const r = readRelations(NATIVE, {
      paths: {},
      "x-comfy-router-alt-providers": [
        null,
        "fal",
        { model_id: "fal/x" },
        { provider: "", model_id: "fal/x" },
        { provider: "fal", model_id: "no-slash" },
        FAL_LEG,
        { provider: "fal", model_id: "fal/duplicate-provider" },
      ],
    });
    expect(r.altProviders).toEqual([FAL_LEG]);
  });

  // BE-22964 (`DirectHeld`): a leg published under its native model while its own
  // catalog id stays embargoed is listed by provider alone.
  test("a leg with no `model_id` is kept, named by provider alone", () => {
    const r = readRelations(NATIVE, { paths: {}, "x-comfy-router-alt-providers": [TENCENT_HELD_LEG, FAL_LEG] });
    expect(r.altProviders).toEqual([FAL_LEG, TENCENT_HELD_LEG]);
    expect(r.altProviders[1]).not.toHaveProperty("model_id");
  });

  test("a `model_id` that is present but malformed still drops the entry", () => {
    const r = readRelations(NATIVE, {
      paths: {},
      "x-comfy-router-alt-providers": [{ provider: "tencent", model_id: "" }, { provider: "tencent", model_id: 42 }],
    });
    expect(r.altProviders).toEqual([]);
  });

  test("a non-array `alt-providers` is ignored, not spread", () => {
    expect(readRelations(NATIVE, { paths: {}, "x-comfy-router-alt-providers": { provider: "fal" } }).altProviders).toEqual([]);
  });

  // A self-reference would redirect a page to itself, or claim a model is served
  // by an alternate provider that is the page the reader is already on.
  test("a document that names itself is neither an alias nor its own leg", () => {
    expect(readRelations(NATIVE, { paths: {}, "x-comfy-router-alias-of": NATIVE }).alias).toBeUndefined();
    expect(readRelations(NATIVE, { paths: {}, "x-comfy-router-alt-providers": [{ provider: "fal", model_id: NATIVE }] }).altProviders).toEqual([]);
  });

  test("an `alias-of` that is not a `provider/model` id is ignored", () => {
    expect(readRelations(NATIVE, { paths: {}, "x-comfy-router-alias-of": "gemini-3-pro-image" }).alias).toBeUndefined();
    expect(readRelations(NATIVE, { paths: {}, "x-comfy-router-alias-of": 42 as unknown as string }).alias).toBeUndefined();
  });
});

describe("servingProvidersSection: the block on the native model's page", () => {
  test("a model with two legs lists Comfy first, then one row per leg", () => {
    const out = servingProvidersSection([{ model: NATIVE, legs: [FAL_LEG, WAVESPEED_LEG] }]);
    expect(out).toContain("## Serving providers");
    expect(out).toContain("- **Comfy** (default): `POST https://api.comfy.org/v2/models/vertexai/gemini-3-pro-image`");
    expect(out).toContain(
      "- **fal**, as `fal/fal-nano-banana-pro`: `POST https://api.comfy.org/v2/models/vertexai/gemini-3-pro-image?model_provider=fal`"
    );
    expect(out).toContain(
      "- **WaveSpeed**, as `wavespeed/wavespeed-nano-banana-pro`: `POST https://api.comfy.org/v2/models/vertexai/gemini-3-pro-image?model_provider=wavespeed`"
    );
    // Comfy is first, and the call example is the NATIVE endpoint throughout.
    expect(out.indexOf("**Comfy**")).toBeLessThan(out.indexOf("**fal**"));
    expect(out).not.toContain("/v2/models/fal/fal-nano-banana-pro");
  });

  test("it says what `strict_mode` defaults to and links the three routing parameters", () => {
    const out = servingProvidersSection([{ model: NATIVE, legs: [FAL_LEG] }]);
    expect(out).toContain("`strict_mode` defaults to false");
    expect(out).toContain(
      "[`model_provider`, `strict_mode` and `fallback_provider`](/development/comfy-router/reference#post-v2modelsprovidermodel)"
    );
    expect(out).toContain("[Serving providers](/development/comfy-router/providers)");
  });

  test("a leg with no `model_id` gets a row with no `as <id>`, so a held-back id is never printed", () => {
    const out = servingProvidersSection([{ model: NATIVE, legs: [FAL_LEG, TENCENT_HELD_LEG] }]);
    expect(out).toContain(
      "- **fal**, as `fal/fal-nano-banana-pro`: `POST https://api.comfy.org/v2/models/vertexai/gemini-3-pro-image?model_provider=fal`"
    );
    expect(out).toContain("- **Tencent**: `POST https://api.comfy.org/v2/models/vertexai/gemini-3-pro-image?model_provider=tencent`");
    expect(out).not.toContain("undefined");
    expect(out).not.toContain("tencent/");
  });

  test("a native model with no legs renders no section at all", () => {
    expect(servingProvidersSection([{ model: NATIVE, legs: [] }])).toBe("");
    expect(servingProvidersSection([])).toBe("");
  });

  test("a curated page covering several models heads each one, and skips the ones with no leg", () => {
    const out = servingProvidersSection([
      { model: NATIVE, legs: [FAL_LEG] },
      { model: "vertexai/gemini-3.1-flash-image", legs: [{ provider: "fal", model_id: "fal/fal-nano-banana-2" }] },
      { model: "vertexai/gemini-2-5-flash-image", legs: [] },
    ]);
    expect(out).toContain("**`vertexai/gemini-3-pro-image`**");
    expect(out).toContain("**`vertexai/gemini-3.1-flash-image`**");
    expect(out).not.toContain("gemini-2-5-flash-image");
  });

  test("a single-model page carries no redundant model heading above its rows", () => {
    expect(servingProvidersSection([{ model: NATIVE, legs: [FAL_LEG] }])).not.toContain(`**\`${NATIVE}\`**`);
  });

  // The repo's prose rule (AGENTS.md): em dashes read as generic AI copy.
  test("the generated prose carries no em dash", () => {
    expect(servingProvidersSection([{ model: NATIVE, legs: [FAL_LEG, WAVESPEED_LEG] }])).not.toContain("—");
  });
});

describe("the Providers page", () => {
  const rows = [
    { provider: "wavespeed", model: NATIVE, aliasId: WAVESPEED_LEG.model_id, page: NATIVE_PAGE, title: "Nano Banana Pro" },
    { provider: "fal", model: NATIVE, aliasId: FAL_LEG.model_id, page: NATIVE_PAGE, title: "Nano Banana Pro" },
    { provider: "fal", model: "openai/gpt-image-2", aliasId: "fal/fal-gpt-image-2", page: "development/comfy-router/models/openai/gpt-image-2/code", title: "GPT Image 2" },
  ];

  test("providers come out alphabetically by label, each with its own models", () => {
    const grouped = providerCoverage(rows);
    expect(grouped.map((g) => g.label)).toEqual(["fal", "WaveSpeed"]);
    // Rows sort by the page they link, as the catalog index does.
    expect(grouped[0].rows.map((r) => r.aliasId)).toEqual(["fal/fal-nano-banana-pro", "fal/fal-gpt-image-2"]);
  });

  test("models are rows and providers are columns", () => {
    const page = renderProvidersPage(rows);
    expect(page).toContain("| Model / provider | **Comfy (default)** | **fal** | **WaveSpeed** |");
    expect(page).toContain(`| [Nano Banana Pro](/${NATIVE_PAGE}) | ✓ | ✓ | ✓ |`);
    expect(page).not.toContain(FAL_LEG.model_id);
    expect(page).not.toContain(WAVESPEED_LEG.model_id);
    expect(page).not.toContain("## fal");
  });

  test("Comfy is listed first, as the default that covers the whole catalog", () => {
    const page = renderProvidersPage(rows);
    expect(page).toContain("**Comfy (default)**");
  });

  test("its frontmatter follows the repo's title/description rules", () => {
    const page = renderProvidersPage(rows);
    const description = page.match(/^description: "(.+)"$/m)![1];
    expect(page).toContain('title: "Comfy Router serving providers"');
    expect(page).toContain('sidebarTitle: "Serving providers"');
    expect(description.length).toBeGreaterThanOrEqual(40);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(page).not.toContain("—");
  });
});

// ---------------------------------------------------------------------------
// Per-leg limits (BE-23008's `limits` object on an alt-provider entry). The
// fixture is the Tencent leg on Kling V3: silent 720P only, 3 to 15 seconds,
// the std tier only, text-to-video only. Its own catalog id is held back, so the
// one id that must never reach a page is in the fixture too, where the exporter
// could plausibly leak it (a `reason`).
// ---------------------------------------------------------------------------

const KLING = "kling/kling-v3";
const KLING_PAGE = "development/comfy-router/models/kling/kling-v3/code";
const HELD_ID = "tencent-kling-v3";
const TENCENT_LIMITS = {
  resolutions: ["720P"],
  audio: ["silent"],
  duration_seconds: { min: 3, max: 15, default: 5 },
  aspect_ratios: ["16:9", "9:16", "1:1"],
  rejected_inputs: [
    { field: "image", rule: "set", reason: `text-to-video only (${HELD_ID})` },
    { field: "image_tail", rule: "set", reason: "text-to-video only" },
    { field: "sound", rule: "equals", values: ["on"], example: "on", reason: "no audio yet" },
    { field: "mode", rule: "not_in", values: ["std"], example: "pro", reason: "std tier only" },
    { field: "multi_shot", rule: "set", example: true, reason: "single shot" },
    { field: "multi_prompt", rule: "set", reason: "single shot" },
    { field: "shot_type", rule: "set", example: "customize", reason: "single shot" },
  ],
  rejected_with: "400 invalid_input",
  fallback: { provider: "kling", default: true, opt_out: "fallback_provider=false" },
};
const HIGGSFIELD_KLING_LEG = { provider: "higgsfield", model_id: "higgsfield/higgsfield-kling-3-std" };
const KLING_DOC = {
  paths: {},
  "x-comfy-router-alt-providers": [HIGGSFIELD_KLING_LEG, { provider: "tencent", limits: TENCENT_LIMITS }],
};
const EXPECTED_TENCENT_ROWS = [
  "- **Tencent**: `POST https://api.comfy.org/v2/models/kling/kling-v3?model_provider=tencent`",
  "  - Limits: 720P, silent; 3–15 seconds (default 5); aspect ratio 16:9, 9:16 or 1:1",
  '  - Rejected with `400 invalid_input`: `image`, `image_tail`, `sound: "on"`, `mode` other than `std` (e.g. `"pro"`), `multi_shot`, `multi_prompt`, `shot_type`',
  "  - Fallback: if Tencent fails, the request retries once on Kling (the default provider). Send `fallback_provider=false` to opt out. Rejected inputs and BYOK requests don't fall back.",
].join("\n");

describe("alt-provider leg limits", () => {
  const legs = () => readRelations(KLING, KLING_DOC).altProviders;

  test("readRelations keeps a well-formed `limits` on its leg and none on a leg without one", () => {
    const [higgsfield, tencent] = legs();
    expect(higgsfield).toEqual(HIGGSFIELD_KLING_LEG);
    expect(tencent.provider).toBe("tencent");
    expect(tencent).not.toHaveProperty("model_id");
    expect(tencent.limits?.duration_seconds).toEqual({ min: 3, max: 15, default: 5 });
    expect(tencent.limits?.rejected_inputs).toHaveLength(7);
  });

  test("the Tencent leg renders its row plus the four limit lines, under the row", () => {
    const out = servingProvidersSection([{ model: KLING, legs: legs() }]);
    expect(out).toContain(EXPECTED_TENCENT_ROWS);
    expect(out).not.toContain("—");
  });

  test("a leg without `limits` renders byte-identically to before limits existed", () => {
    const before = [
      "- **Comfy** (default): `POST https://api.comfy.org/v2/models/kling/kling-v3`",
      "- **Higgsfield**, as `higgsfield/higgsfield-kling-3-std`: `POST https://api.comfy.org/v2/models/kling/kling-v3?model_provider=higgsfield`",
      "- **Tencent**:",
    ].join("\n");
    expect(servingProvidersSection([{ model: KLING, legs: legs() }])).toContain(before);
    const plain = [{ model: KLING, legs: [HIGGSFIELD_KLING_LEG] }];
    expect(servingProvidersSection(plain)).not.toContain("  - ");
  });

  test("a malformed `limits` is dropped and the leg row is kept", () => {
    const bad = [
      "720P",
      [],
      { resolutions: "720P" },
      { resolutions: ["720P"], duration_seconds: { min: 15, max: 3 } },
      { duration_seconds: { min: 3, max: 15, default: 30 } },
      { rejected_inputs: [{ field: "mode", rule: "not_in" }] },
      { rejected_inputs: [{ field: "mode", rule: "unknown_rule" }] },
      { fallback: { provider: "kling" } },
      { fallback: { provider: "kling", default: true, opt_out: "`rm -rf`" } },
      // A fallback provider is printed on the page: MDX syntax must not pass as a slug.
      { fallback: { provider: "{x}", default: true } },
      { fallback: { provider: "<b>kling</b>", default: true } },
      { aspect_ratios: ["<b>16:9</b>"] },
      // A `provider/model` id smuggled into a printed value.
      { resolutions: [`tencent/${HELD_ID}`] },
      // A misspelled key must not leave the recognized ones published without its rule.
      { resolutions: ["720P"], rejected_input: [{ field: "mode", rule: "set" }] },
      { resolutions: ["720P"], rejected_inputs: [{ field: "mode", rule: "set", valeus: ["pro"] }] },
      { resolutions: ["720P"], fallback: { provider: "kling", default: true, optout: "x=y" } },
      {},
    ];
    for (const limits of bad) {
      const [leg] = readRelations(KLING, { paths: {}, "x-comfy-router-alt-providers": [{ provider: "tencent", limits }] }).altProviders;
      expect(leg).toEqual({ provider: "tencent" });
      expect(servingProvidersSection([{ model: KLING, legs: [leg] }])).toContain(
        "- **Tencent**: `POST https://api.comfy.org/v2/models/kling/kling-v3?model_provider=tencent`\n\n`strict_mode`"
      );
    }
  });

  test("a limited leg prints no price line: Router prices live at router.comfy.org", () => {
    const out = servingProvidersSection([{ model: KLING, legs: legs() }]);
    expect(out).toContain("  - Limits: 720P, silent");
    expect(out).not.toContain("Price:");
    expect(out).not.toContain("credits");
  });

  test("the providers matrix marks the limited cell `✓*`, adds the footnote, and leaves other cells alone", () => {
    const pages = new Map([[KLING, { page: KLING_PAGE, title: "Kling V3" }]]);
    const { rows, problems } = providerRelationRows(new Map([[KLING, legs()]]), [], pages);
    expect(problems).toEqual([]);
    const page = renderProvidersPage(rows);
    expect(page).toContain("| Model / provider | **Comfy (default)** | **Higgsfield** | **Tencent** |");
    expect(page).toContain(`| [Kling V3](/${KLING_PAGE}) | ✓ | ✓ | ✓* |`);
    expect(page).toContain("\n\\* This provider serves the model with narrower limits than the default; see the model page.\n");
    expect(page).not.toContain(HELD_ID);
    // With no limited leg anywhere, the page is exactly what it was.
    const plain = providerRelationRows(new Map([[KLING, [HIGGSFIELD_KLING_LEG]]]), [], pages).rows;
    expect(plain[0]).not.toHaveProperty("limited");
    expect(renderProvidersPage(plain)).not.toContain("✓*");
    expect(renderProvidersPage(plain)).not.toContain("narrower limits");
  });

  test("the held-back leg id appears nowhere in a whole run", () => {
    const schema = { authored: false, components: {}, ...readRelations(KLING, KLING_DOC) };
    const page = renderDerivedPage(KLING, schema);
    expect(page).toContain("Rejected with `400 invalid_input`");
    const pages = new Map([[KLING, { page: KLING_PAGE, title: "Kling V3" }]]);
    const providers = renderProvidersPage(providerRelationRows(new Map([[KLING, schema.altProviders]]), [], pages).rows);
    for (const out of [servingProvidersSection([{ model: KLING, legs: schema.altProviders }]), page, providers]) {
      expect(out).not.toContain(HELD_ID);
      expect(out).not.toContain("tencent/");
      expect(out).not.toContain("undefined");
    }
  });
});

describe("modelsNav: pricing and provider indexes sit beside the catalog", () => {
  const live = [{ model: "kling/kling-v3", page: "development/comfy-router/models/kling/kling-v3/code" }];

  test("with legs, pricing and provider indexes precede the All Models group", () => {
    const pages = modelsNav(live, true).pages;
    expect(pages.slice(0, 3)).toEqual([
      "development/comfy-router/models",
      "development/comfy-router/pricing",
      "development/comfy-router/providers",
    ]);
    expect(pages[3]).toEqual({
      group: "All Models",
      pages: [{
        group: "Kling",
        pages: ["development/comfy-router/models/kling/kling-v3/code"],
      }],
    });
  });

  test("without legs, pricing remains available and providers are omitted", () => {
    expect(modelsNav(live, false).pages.slice(0, 2)).toEqual([
      "development/comfy-router/models",
      "development/comfy-router/pricing",
    ]);
    expect(JSON.stringify(modelsNav(live))).not.toContain("providers");
  });
});

describe("modelPageRedirects: an alias page redirects to its native page", () => {
  const aliasPage = "development/comfy-router/models/fal/fal-nano-banana-pro/code";

  test("the pruned alias page points at the native model's page, not the catalog index", () => {
    const [r] = modelPageRedirects([], [NATIVE_PAGE], [{ page: aliasPage, destination: `/${NATIVE_PAGE}` }]);
    expect(r).toEqual({ source: `/${aliasPage}`, destination: `/${NATIVE_PAGE}` });
  });

  test("per-page and default destinations mix in one run, still sorted by source", () => {
    const retired = "development/comfy-router/models/kling/kling-v1/code";
    expect(modelPageRedirects([], [], [{ page: aliasPage, destination: `/${NATIVE_PAGE}` }, retired])).toEqual([
      { source: `/${aliasPage}`, destination: `/${NATIVE_PAGE}` },
      { source: `/${retired}`, destination: "/development/comfy-router/models" },
    ]);
  });

  test("a redirect already written for that URL still wins over the generated one", () => {
    const existing = { source: `/${aliasPage}`, destination: "/somewhere-else", permanent: true };
    expect(modelPageRedirects([existing], [], [{ page: aliasPage, destination: `/${NATIVE_PAGE}` }])).toEqual([existing]);
  });

  test("two entries for one URL resolve to one redirect, independent of order", () => {
    const dupes = [
      { page: aliasPage, destination: `/${NATIVE_PAGE}` },
      { page: aliasPage, destination: "/development/comfy-router/models" },
    ];
    expect(modelPageRedirects([], [], dupes)).toEqual([{ source: `/${aliasPage}`, destination: `/${NATIVE_PAGE}` }]);
  });

  test("the alias destination wins even when the catalog fallback is scanned first", () => {
    const dupes = [aliasPage, { page: aliasPage, destination: `/${NATIVE_PAGE}` }];
    expect(modelPageRedirects([], [], dupes)).toEqual([{ source: `/${aliasPage}`, destination: `/${NATIVE_PAGE}` }]);
  });
});

describe("resolving the alt-provider relationship to Providers rows", () => {
  const pages = new Map([[NATIVE, { page: NATIVE_PAGE, title: "Nano Banana Pro" }]]);

  test("a native document's legs each become one row against the native page", () => {
    const { rows, problems } = providerRelationRows(new Map([[NATIVE, [FAL_LEG, WAVESPEED_LEG]]]), [], pages);
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      { provider: "fal", model: NATIVE, aliasId: FAL_LEG.model_id, page: NATIVE_PAGE, title: "Nano Banana Pro" },
      { provider: "wavespeed", model: NATIVE, aliasId: WAVESPEED_LEG.model_id, page: NATIVE_PAGE, title: "Nano Banana Pro" },
    ]);
  });

  test("a leg with no `model_id` still earns a Providers row", () => {
    const { rows, problems } = providerRelationRows(new Map([[NATIVE, [FAL_LEG, TENCENT_HELD_LEG]]]), [], pages);
    expect(problems).toEqual([]);
    expect(rows.map((r) => r.provider)).toEqual(["fal", "tencent"]);
    expect(rows[1].aliasId).toBe("");
  });

  test("an alias document for a leg the native lists without a `model_id` is a reported conflict", () => {
    const aliasDocs = [{ model: "tencent/held", aliasOf: NATIVE, provider: "tencent" }];
    const { rows, problems } = providerRelationRows(new Map([[NATIVE, [TENCENT_HELD_LEG]]]), aliasDocs, pages);
    expect(rows).toHaveLength(1);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("listed without a model id");
  });

  test("a native leg and the matching alias document are one row, not two", () => {
    const aliasDocs = [{ model: FAL_LEG.model_id, aliasOf: NATIVE, provider: "fal" }];
    const { rows, problems } = providerRelationRows(new Map([[NATIVE, [FAL_LEG]]]), aliasDocs, pages);
    expect(problems).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  test("an alias document alone still earns a row, for a native list that has not caught up", () => {
    const aliasDocs = [{ model: FAL_LEG.model_id, aliasOf: NATIVE, provider: "fal" }];
    const { rows } = providerRelationRows(new Map(), aliasDocs, pages);
    expect(rows).toEqual([{ provider: "fal", model: NATIVE, aliasId: FAL_LEG.model_id, page: NATIVE_PAGE, title: "Nano Banana Pro" }]);
  });

  test("the two sides disagreeing on one provider's alias id is a reported conflict", () => {
    const aliasDocs = [{ model: "fal/fal-nano-banana-pro-v2", aliasOf: NATIVE, provider: "fal" }];
    const { rows, problems } = providerRelationRows(new Map([[NATIVE, [FAL_LEG]]]), aliasDocs, pages);
    // The native document's list is canonical, so its alias id is the row that stands.
    expect(rows.map((r) => r.aliasId)).toEqual([FAL_LEG.model_id]);
    expect(problems).toEqual([
      `${NATIVE}: provider \`fal\` is aliased as both \`${FAL_LEG.model_id}\` and \`fal/fal-nano-banana-pro-v2\`; the native model's alt-providers list is canonical`,
    ]);
  });

  // A row whose link would 404 is worse than no row, but the relation is still
  // checked: the duplicate test runs before the page lookup, so a spec bug is
  // reported even while the model it serves is undocumented here.
  test("a leg on an undocumented native model yields no row", () => {
    const { rows, problems } = providerRelationRows(new Map([["vertexai/not-here", [FAL_LEG]]]), [], new Map());
    expect(rows).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("two alias documents claiming one provider conflict even with no native page", () => {
    const aliasDocs = [
      { model: "fal/fal-unsynced", aliasOf: "vertexai/not-here", provider: "fal" },
      { model: "fal/fal-unsynced-v2", aliasOf: "vertexai/not-here", provider: "fal" },
    ];
    const { rows, problems } = providerRelationRows(new Map(), aliasDocs, new Map());
    expect(rows).toEqual([]);
    expect(problems).toEqual([
      "vertexai/not-here: provider `fal` is aliased as both `fal/fal-unsynced` and `fal/fal-unsynced-v2`; the native model's alt-providers list is canonical",
    ]);
  });

  test("one provider serving two different native models is two rows, not a conflict", () => {
    const other = "openai/gpt-image-2";
    const otherPage = "development/comfy-router/models/openai/gpt-image-2/code";
    const { rows, problems } = providerRelationRows(
      new Map([
        [NATIVE, [FAL_LEG]],
        [other, [{ provider: "fal", model_id: "fal/fal-gpt-image-2" }]],
      ]),
      [],
      new Map([...pages, [other, { page: otherPage, title: "GPT Image 2" }]])
    );
    expect(problems).toEqual([]);
    expect(rows.map((r) => r.model)).toEqual([NATIVE, other]);
  });

  test("the provider/model key cannot be forged by a punctuated model id", () => {
    // The two halves of the key are separated by NUL, which no slug can contain.
    const { problems } = providerRelationRows(
      new Map([
        ["a/b", [{ provider: "fal", model_id: "fal/one" }]],
        ["b", [{ provider: "fal/a", model_id: "fal/two" }]],
      ]),
      [],
      new Map()
    );
    expect(problems).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Modalities: `x-comfy-router-input-modalities` / `-output-modalities` on the
// schema document root. Fixtures are inline for the same reason as above.
// ---------------------------------------------------------------------------

/** The minimax-h3 shape: text and image in, a video with its own soundtrack out. */
const WITH_MODALITIES = {
  paths: {},
  "x-comfy-router-input-modalities": ["text", "image"],
  "x-comfy-router-output-modalities": ["video", "audio"],
};
/** A document synced before the extensions existed. */
const WITHOUT_MODALITIES = { paths: {} };

const H3 = "minimax/minimax-h3";
const H3_PAGE = "development/comfy-router/models/minimax/minimax-h3/code";
const OLD = "minimax/minimax-old";
const OLD_PAGE = "development/comfy-router/models/minimax/minimax-old/code";

const indexPages = () => {
  const h3 = readModalities(WITH_MODALITIES);
  const old = readModalities(WITHOUT_MODALITIES);
  return [
    { model: H3, page: H3_PAGE, title: "MiniMax H3", input: h3.inputModalities, output: h3.outputModalities },
    { model: OLD, page: OLD_PAGE, title: "MiniMax Old", input: old.inputModalities, output: old.outputModalities },
    { model: "openai/gpt-image-2", page: "development/comfy-router/models/openai/gpt-image-2/code", title: "GPT Image 2", input: ["text", "image"], output: ["image"] },
  ];
};

describe("readModalities", () => {
  test("copies both lists through in the published order", () => {
    expect(readModalities(WITH_MODALITIES)).toEqual({ inputModalities: ["text", "image"], outputModalities: ["video", "audio"] });
  });

  test("a document that predates the extensions has neither", () => {
    expect(readModalities(WITHOUT_MODALITIES)).toEqual({ inputModalities: undefined, outputModalities: undefined });
  });

  test("a malformed or empty list is unknown, not rendered", () => {
    const bad = readModalities({ paths: {}, "x-comfy-router-input-modalities": "text" as unknown as string[], "x-comfy-router-output-modalities": [] });
    expect(bad).toEqual({ inputModalities: undefined, outputModalities: undefined });
  });
});

describe("modalityCell and modalityLine", () => {
  test("output joins secondaries onto the primary, input is a plain list", () => {
    expect(modalityCell(["video", "audio"], "output")).toBe("Video + Audio");
    expect(modalityCell(["text", "image"], "input")).toBe("Text, Image");
    expect(modalityCell(["3d"], "output")).toBe("3D");
  });

  test("an unknown list renders as an em dash", () => {
    expect(modalityCell(undefined, "input")).toBe("\u2014");
  });

  test("the page line needs both lists", () => {
    expect(modalityLine(["text", "image"], ["video", "audio"])).toBe("**Input:** Text, Image \u00b7 **Output:** Video + Audio");
    expect(modalityLine(["text"], undefined)).toBe("");
    expect(modalityLine(undefined, ["video"])).toBe("");
  });
});

describe("renderModelsIndex: modality columns and Find by output", () => {
  const index = renderModelsIndex(indexPages(), false);

  test("each provider section is a Model | ID | Input | Output table", () => {
    expect(index).toContain("## MiniMax\n\n| Model | ID | Input | Output |\n| --- | --- | --- | --- |\n");
    expect(index).toContain(`| [MiniMax H3](/${H3_PAGE}) | \`${H3}\` | Text, Image | Video + Audio |`);
  });

  test("a model with no published modalities shows the fallback in both cells", () => {
    expect(index).toContain(`| [MiniMax Old](/${OLD_PAGE}) | \`${OLD}\` | \u2014 | \u2014 |`);
  });

  test("a modality containing a pipe is escaped so it cannot split the row", () => {
    const piped = renderModelsIndex([{ model: OLD, page: OLD_PAGE, title: "MiniMax Old", input: ["text|image"], output: ["audio|video"] }], false);
    expect(piped).toContain(`| [MiniMax Old](/${OLD_PAGE}) | \`${OLD}\` | Text\\|image | Audio\\|video |`);
  });

  test("a video+audio model is listed under both Video and Audio", () => {
    const accordion = (title: string) => index.match(new RegExp(`<Accordion title="${title}">([\\s\\S]*?)</Accordion>`))?.[1] ?? "";
    expect(accordion("Video \\(1\\)")).toContain(`\`${H3}\``);
    expect(accordion("Audio \\(1\\)")).toContain(`\`${H3}\``);
    expect(accordion("Image \\(1\\)")).toContain("`openai/gpt-image-2`");
    expect(accordion("Image \\(1\\)")).not.toContain(`\`${H3}\``);
  });

  test("the jump list sits above the provider groups, in the fixed modality order, skipping empty ones", () => {
    const find = index.indexOf("## Find by output");
    expect(find).toBeGreaterThan(-1);
    expect(find).toBeLessThan(index.indexOf("## MiniMax"));
    const titles = [...index.matchAll(/<Accordion title="([^"]+)">/g)].map((m) => m[1]);
    expect(titles).toEqual(["Video (1)", "Image (1)", "Audio (1)"]);
    expect(index).not.toContain(`[MiniMax Old](/${OLD_PAGE}): `);
  });

  test("accordion tags start at column 0 so MDX does not fold a closing tag into the last list item", () => {
    expect(index).toMatch(/^<Accordion title="Video \(1\)">$/m);
    expect(index).toMatch(/^<\/Accordion>$/m);
    expect(index).not.toMatch(/^[ \t]+<\/?Accordion[ >]/m);
  });

  test("with no model publishing an output list there is no empty jump section", () => {
    const bare = renderModelsIndex([{ model: OLD, page: OLD_PAGE, title: "MiniMax Old" }], false);
    expect(bare).not.toContain("Find by output");
    expect(bare).not.toContain("AccordionGroup");
  });

  test("the intro states the unique-model total and the per-output counts above the existing intro", () => {
    const summary =
      "Comfy Router serves 3 models, all listed on this page. By output: 1 video, 1 image, 1 audio. " +
      "A model with more than one output, such as video with audio, counts once in the total and once under each of its outputs. " +
      "1 model publishes no output modality and is not counted by output.";
    expect(index).toContain(`\n\n${summary}\n\nEvery model below`);
  });

  test("catalogSummary counts each model ID once, keeps 3D upper case, and drops the overlap note when no model has two outputs", () => {
    const single = [
      { model: "a/one", page: "p/a", title: "A", output: ["image"] },
      { model: "a/one", page: "p/a2", title: "A again", output: ["image"] },
      { model: "b/two", page: "p/b", title: "B", output: ["3d"] },
    ];
    expect(catalogSummary(single)).toBe("Comfy Router serves 2 models, all listed on this page. By output: 1 image, 1 3D.");
    expect(catalogSummary([{ model: OLD, page: OLD_PAGE, title: "MiniMax Old" }])).toBe("Comfy Router serves 1 model, listed on this page.");
  });

  test("the description names the modality columns", () => {
    expect(index).toContain('description: "Every model available through Comfy Router, grouped by provider, with the input and output modality of each."');
  });
});

describe("Tatami requests", () => {
  const schema = { authored: true, components: {}, altProviders: [] };

  test("both delivery modes use the signed download URL in all three clients", () => {
    const image_url = "https://example.invalid/material/brick.png";
    const page = renderDerivedPage("comfy-cloud/comfy-tatami-image-to-material", {
      ...schema, inputExample: { image_url },
    });
    expect(page).not.toContain(image_url);
    expect(page).toContain("https://api.comfy.org/customers/storage");
    expect(page).toContain('upload["upload_url"], headers=upload["required_headers"]');
    expect(page).toContain('print(upload["download_url"])');
    expect(page).toContain("export COMFY_IMAGE_URL");
    const python = [...page.matchAll(/^```python Python\n([\s\S]*?)^```$/gm)];
    expect(python).toHaveLength(2);
    for (const [, snippet] of python) {
      expect(snippet).toMatch(/^(?:import asyncio\n)?import os\n/);
      expect(snippet).toContain('os.environ["COMFY_IMAGE_URL"]');
    }
    for (const value of ["process.env.COMFY_IMAGE_URL!", "$COMFY_IMAGE_URL"]) {
      expect(page.split(value)).toHaveLength(3);
    }
  });

  test("the text workflow runs from the prompt alone", () => {
    const page = renderDerivedPage("comfy-cloud/comfy-tatami-text-to-material", {
      ...schema, inputExample: { prompt: "Weathered brick" },
    });
    expect(page).toContain('"prompt": "Weathered brick"');
    expect(page).toContain("client.models.submit(");
    expect(page).not.toContain("COMFY_IMAGE_URL");
  });
});

describe("renderDerivedPage: the modality line under the intro", () => {
  const page = (doc: typeof WITH_MODALITIES | typeof WITHOUT_MODALITIES) =>
    renderDerivedPage(H3, { authored: false, components: {}, altProviders: [], ...readModalities(doc) });

  test("follows the intro line when both lists are published", () => {
    expect(page(WITH_MODALITIES)).toContain(
      `API Reference for \`${H3}\`, served by Comfy Router from MiniMax.\n\n**Input:** Text, Image \u00b7 **Output:** Video + Audio\n`
    );
  });

  test("is omitted entirely on a document that predates the extensions", () => {
    const text = page(WITHOUT_MODALITIES);
    expect(text).not.toContain("**Input:**");
    expect(text).not.toContain("**Output:**");
  });
});

describe("per-model notices", () => {
  const ROOT = join(import.meta.dir, "../../..");
  test("the retiring xAI image models carry the migration notice on their generated pages", () => {
    for (const model of ["xai/grok-imagine-image-quality", "xai/grok-imagine-image-pro"]) {
      expect(MODEL_NOTICES[model]).toContain("https://docs.x.ai/developers/migration/imagine-image-quality-nov-2");
      const page = readFileSync(join(ROOT, `development/comfy-router/models/${model}/code.mdx`), "utf8");
      expect(page).toContain(`<Warning>\n${MODEL_NOTICES[model]}\n</Warning>`);
      expect(renderDerivedPage(model, loadModelSchema(model)!)).toContain(MODEL_NOTICES[model]);
    }
  });

  test("each notice names the model and date it describes", () => {
    expect(MODEL_NOTICES["xai/grok-imagine-image-quality"]).toContain("`grok-imagine-image-quality` on Nov 2, 2026");
    expect(MODEL_NOTICES["xai/grok-imagine-image-pro"]).toContain("`grok-imagine-image-pro` on [May 15, 2026](https://docs.x.ai/developers/migration/may-15-retirement)");
    expect(MODEL_NOTICES["xai/grok-imagine-image-pro"]).toContain("`grok-imagine-image-quality` on Nov 2, 2026");
  });

  test("a model without an entry renders nothing, and a repeated notice renders once per page", () => {
    expect(modelNotices(["xai/grok-imagine-image-2.0"])).toBe("");
    expect(modelNotices(["xai/grok-imagine-image-quality", "xai/grok-imagine-image-quality"]).match(/<Warning>/g)).toHaveLength(1);
  });
});

describe("per-model link notes", () => {
  const ROOT = join(import.meta.dir, "../../..");
  const KLING = "kling/kling-4.0";
  const PASSTHROUGH = "development/comfy-router/native-passthrough.mdx";

  test("a note renders nothing while its linked page is absent", () => {
    expect(modelLinkNotes([KLING], () => false)).toBe("");
  });

  test("a note whose linked page exists renders as an informational <Note>", () => {
    const out = modelLinkNotes([KLING], () => true);
    expect(out).toContain("<Note>");
    expect(out).toContain("](/development/comfy-router/native-passthrough)");
    expect(out).not.toContain("<Warning>");
  });

  test("a model without an entry renders nothing, and a repeated model renders once", () => {
    expect(modelLinkNotes(["kling/kling-4.0-flash"], () => true)).toBe("");
    expect(modelLinkNotes([KLING, KLING], () => true).match(/<Note>/g)).toHaveLength(1);
  });

  test("every entry links the page it is gated on", () => {
    for (const notes of Object.values(MODEL_LINK_NOTES)) {
      for (const note of notes) expect(note.body).toContain(`](/${note.page.replace(/\.mdx$/, "")})`);
    }
  });

  test("the Kling 4.0 page carries the note exactly when the pass-through page is in the repo", () => {
    const page = renderDerivedPage(KLING, loadModelSchema(KLING)!);
    expect(page.includes("](/development/comfy-router/native-passthrough)")).toBe(existsSync(join(ROOT, PASSTHROUGH)));
  });
});

describe("queued-only models", () => {
  const QUEUED_SUMMARY = "Queued-only: this route answers 403 not_enabled for ltx/ltx-video-upscale; use POST /v2/models/ltx/ltx-video-upscale/requests.";
  const schema = (queuedOnly: boolean) => ({
    authored: true,
    input: { type: "object", properties: { video_uri: { type: "string" } }, required: ["video_uri"] },
    inputExample: { video_uri: "https://example.com/in.mp4" },
    components: {},
    altProviders: [],
    queuedOnly,
  });

  test("isQueuedOnly keys on the summary marker, not on a model list", () => {
    expect(isQueuedOnly(QUEUED_SUMMARY)).toBe(true);
    expect(isQueuedOnly("Run ltx/ltx-2-5-pro synchronously")).toBe(false);
    expect(isQueuedOnly("Run x/y. Queued-only elsewhere.")).toBe(false);
    expect(isQueuedOnly(undefined)).toBe(false);
  });

  test("a queued-only page warns at the top and leads with the /requests endpoint", () => {
    const model = "acme/slow-video";
    const page = renderDerivedPage(model, schema(true));
    const warning = page.indexOf("<Warning>\nThis model is queued-only.");
    expect(warning).toBeGreaterThan(-1);
    expect(warning).toBeLessThan(page.indexOf("## Quick start"));
    expect(page).toContain(queuedOnlyNotice([model]));
    expect(page).toContain("`403` / `not_enabled`");
    expect(page).toContain(`**Endpoint:** \`POST https://api.comfy.org/v2/models/${model}/requests\``);
    expect(page).not.toContain(`**Endpoint:** \`POST https://api.comfy.org/v2/models/${model}\`\n`);
    // No synchronous call to copy: the refused tab is gone, the queued snippets remain.
    expect(page).not.toContain("Wait for the result");
    expect(page).not.toContain("client.models.run(");
    expect(page).not.toContain("comfy.models.run(");
    expect(page).toContain("client.models.submit(");
    expect(page).toContain("comfy.models.submit(");
  });

  test("a normal page is unchanged: no warning, synchronous endpoint, both delivery tabs", () => {
    const model = "acme/fast-image";
    const page = renderDerivedPage(model, schema(false));
    expect(page).not.toContain("queued-only");
    expect(page).not.toContain("<Warning>");
    expect(page).toContain(`**Endpoint:** \`POST https://api.comfy.org/v2/models/${model}\`\n`);
    expect(page).toContain('<Tab title="Wait for the result">');
    expect(page).toContain('<Tab title="Queue and collect later">');
  });

  test("a queued-only page with no request example points at queued delivery, not the sync quickstart", () => {
    const page = renderDerivedPage("acme/slow-video", { ...schema(true), inputExample: undefined });
    expect(page).toContain("## Request setup");
    expect(page).toContain(queuedOnlyNotice(["acme/slow-video"], false));
    expect(page).not.toContain("as the snippets below do");
    expect(page).toContain("then use it with [queued delivery](/development/comfy-router/queue).");
    expect(page).not.toContain("[Router quickstart]");
  });

  test("every synced schema marked queued-only gets the warning and the /requests endpoint on its page", () => {
    const dir = join(ROOT, "router-schemas");
    const models = readdirSync(dir, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -".json".length));
    const queued = models.filter((m) => loadModelSchema(m)?.queuedOnly);
    expect(queued.length).toBeGreaterThan(0);
    for (const model of queued) {
      const page = renderDerivedPage(model, loadModelSchema(model)!);
      expect(page).toContain(queuedOnlyNotice([model]));
      expect(page).toContain(`**Endpoint:** \`POST https://api.comfy.org/v2/models/${model}/requests\``);
    }
  });
});

describe("locale-aware code page generation", () => {
  test("--only/--paths matches model ids at path boundaries, not substrings", () => {
    const only = parseOnlyArg([
      "--only",
      "hi3d/embroidery,google/gemini,development/comfy-router/models.mdx",
    ]);
    const { modelOnly, writeModels, writeProviders } = partitionOnlyArg(only);
    expect(writeModels).toBe(true);
    expect(writeProviders).toBe(false);
    expect([...modelOnly!]).toEqual(["hi3d/embroidery", "google/gemini"]);
    expect(
      pageMatchesOnly(
        "development/comfy-router/models/google/gemini/code",
        "vertexai/gemini-3.1-pro-preview",
        modelOnly
      )
    ).toBe(true);
    expect(
      pageMatchesOnly(
        "development/comfy-router/models/google/gemini-4-neon/code",
        "vertexai/gemini-4-neon",
        modelOnly
      )
    ).toBe(false);
    expect(
      pageMatchesOnly(
        "development/comfy-router/models/hi3d/embroidery/code",
        "hi3d/embroidery",
        modelOnly
      )
    ).toBe(true);
  });

  test("English --check path stays fresh at 354 (smoke via committed pages)", () => {
    // Full CLI check is the gate; this asserts the embroidery English page still
    // matches a fresh render so locale changes did not drift the default path.
    const model = "hi3d/embroidery";
    const rendered = renderDerivedPage(model, loadModelSchema(model)!);
    const committed = readFileSync(
      join(ROOT, "development/comfy-router/models/hi3d/embroidery/code.mdx"),
      "utf8"
    );
    expect(rendered).toBe(committed);
  });

  test("a locale render has no welded markup and balanced tags", () => {
    // Derived page: seed the prose cache from a fillMode collect pass (offline, no network).
    const model = "hi3d/embroidery";
    const schema = loadModelSchema(model)!;
    const renderDerived = () => renderDerivedPage(model, schema);
    const derivedCache = seedProseCacheFromRender("es", renderDerived);
    expect(Object.keys(derivedCache).length).toBeGreaterThan(0);
    const derived = withLocaleCtx(createLocaleCtx("es", { cache: derivedCache, fillMode: false }), renderDerived);
    expect(derived).toContain("## Inicio rápido");
    expect(derived).toContain("**ID del modelo:**");
    expect(derived).toContain("**Entrada:**");
    expect(derived).toContain("/snippets/es/comfy-router/model-code-footer.mdx");
    expect(derived).toContain("/es/development/comfy-router/queue");
    assertNoWeldedMarkup(derived);

    // Curated page: same weld rules on a code.yaml-backed render.
    const curatedRel = "development/comfy-router/models/google/gemini/code.yaml";
    const curatedSpec = Bun.YAML.parse(readFileSync(join(ROOT, curatedRel), "utf8")) as Spec;
    const curatedDir = "development/comfy-router/models/google/gemini";
    const renderCurated = () => renderPage(curatedSpec, curatedDir);
    const curatedCache = seedProseCacheFromRender("es", renderCurated);
    expect(Object.keys(curatedCache).length).toBeGreaterThan(0);
    const curated = withLocaleCtx(createLocaleCtx("es", { cache: curatedCache, fillMode: false }), renderCurated);
    expect(curated).toContain("## Inicio rápido");
    expect(curated).toContain("/snippets/es/comfy-router/model-code-footer.mdx");
    assertNoWeldedMarkup(curated);
  });

  test("missing prose cache entry fails offline with a named error", () => {
    const model = "hi3d/embroidery";
    const ctx = createLocaleCtx("es", { cache: {}, fillMode: false });
    expect(() => withLocaleCtx(ctx, () => renderDerivedPage(model, loadModelSchema(model)!))).toThrow(
      /Missing prose cache entry for locale "es"/
    );
  });

  test("fillMode records pending strings instead of throwing", () => {
    const model = "hi3d/embroidery";
    const ctx = createLocaleCtx("es", { cache: cacheFromPairs("es", []), fillMode: true });
    withLocaleCtx(ctx, () => renderDerivedPage(model, loadModelSchema(model)!));
    expect(ctx.pending.size).toBeGreaterThan(0);
    expect([...ctx.pending].some((s) => /thread colors/i.test(s))).toBe(true);
  });

  test("pageMatchesOnly matches any curated variant model id", () => {
    const only = new Set(["vertexai/gemini-2.5-flash"]);
    expect(
      pageMatchesOnly(
        "development/comfy-router/models/google/gemini/code",
        [
          "vertexai/gemini-3.1-pro-preview",
          "vertexai/gemini-3.5-flash",
          "vertexai/gemini-2.5-pro",
          "vertexai/gemini-2.5-flash",
        ],
        only
      )
    ).toBe(true);
    expect(
      pageMatchesOnly(
        "development/comfy-router/models/google/gemini/code",
        ["vertexai/gemini-3.1-pro-preview"],
        only
      )
    ).toBe(false);
  });

  test("ja/zh setup without request example does not duplicate the snippet sentence", () => {
    // Pick a derived model with no request example (unauthored / no example body).
    const candidates = ["openai/gpt-image-1", "bfl/flux-pro", "hi3d/embroidery"];
    let found = false;
    for (const model of candidates) {
      const schema = loadModelSchema(model);
      if (!schema) continue;
      // Force the no-example branch by clearing the example if present via a local copy.
      const s = { ...schema, inputExample: undefined as undefined };
      for (const lang of ["ja", "zh"] as const) {
        const cache = seedProseCacheFromRender(lang, () => renderDerivedPage(model, s as typeof schema));
        const page = withLocaleCtx(createLocaleCtx(lang, { cache, fillMode: false }), () =>
          renderDerivedPage(model, s as typeof schema)
        );
        const snippetClause =
          lang === "ja"
            ? "Python と TypeScript のスニペット"
            : "Python 和 TypeScript 代码片段";
        const clientsClause =
          lang === "ja" ? "Python では `pip install" : "Python 请运行 `pip install";
        const snippetHits = page.split(snippetClause).length - 1;
        expect(snippetHits).toBe(0);
        expect(page).toContain(clientsClause);
        found = true;
      }
      if (found) break;
    }
    expect(found).toBe(true);
  });

  test("opaque output descriptions route through prose()", () => {
    const english = "Raw audio bytes. The encoding follows the requested output_format.";
    const schema = modelSchema(BINARY_200);
    expect(isOpaqueBody(schema.output, schema.components)).toBe(true);
    const cache = cacheFromPairs("es", [[english, "ES_OPAQUE_DESC"]]);
    const fields = withLocaleCtx(createLocaleCtx("es", { cache, fillMode: false }), () =>
      outputSchemaFields(schema)
    );
    expect(fields).toContain("ES_OPAQUE_DESC");
    expect(fields).not.toContain(english);
  });

  test("localePageNeedsRender: up-to-date hash is untouched; missing file needs render", () => {
    const en = "---\ntitle: T\n---\n\nHello.\n";
    const hash = englishSourceHash(en);
    const root = mkdtempSync(join(tmpdir(), "locale-fresh-"));
    try {
      const out = join(root, "es/page.mdx");
      expect(localePageNeedsRender(out, en)).toBe(true);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `---\ntranslationSourceHash: ${hash}\ntitle: T\n---\n\nHola.\n`);
      expect(readTranslationSourceHash(readFileSync(out, "utf8"))).toBe(hash);
      expect(localePageNeedsRender(out, en)).toBe(false);
      expect(localePageNeedsRender(out, en, { force: true })).toBe(true);
      expect(localePageNeedsRender(out, en + "\nchanged\n")).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("translation metadata follows the original title and page fields", () => {
    const header = ['title: "模型"', 'description: "模型说明"', 'sidebarTitle: "模型"'].join("\n");
    const mdx = `---\n${header}\n---\n\n正文\n---\n更多内容\n`;
    const result = withTranslationMeta(mdx, "---\ntitle: Model\n---\n\nBody", "models.mdx");
    expect(result.startsWith(`---\n${header}\ntranslationSourceHash: `)).toBe(true);
    expect(result).toContain("translationFrom: models.mdx");
    expect(result.endsWith("---\n\n正文\n---\n更多内容\n")).toBe(true);
  });

  test("catalog counts and modality changes need no translations", () => {
    const ctx = createLocaleCtx("zh", { cache: {} });
    const page = { model: "a", page: "a", title: "A", output: ["video", "audio"] };
    const summary = withLocaleCtx(ctx, () => catalogSummary([page, { ...page, model: "b" }]));
    expect(summary).toContain("2 个模型");
    expect(summary).toContain("视频 (2)");
  });

  test("localized prose follows translated anchors and leaves external URLs alone", () => {
    const source = "[Queue](/development/comfy-router/queue#idempotency-and-billing) [API](https://example.org)";
    const cache = { [proseCacheKey("zh", source)]: "[队列](/development/comfy-router/queue#idempotency-and-billing) [API](https://example.org)" };
    const text = withLocaleCtx(createLocaleCtx("zh", { cache }), () => prose(source));
    expect(text).toContain("/zh/development/comfy-router/queue#幂等性与计费");
    expect(text).toContain("https://example.org");
  });

  test("generated snippets translate both whole-line and trailing comments", () => {
    const ctx = createLocaleCtx("zh");
    const model = "hi3d/embroidery";
    const text = withLocaleCtx(ctx, () => renderDerivedPage(model, loadModelSchema(model)!));
    expect(text).toContain("# 从环境变量中读取 COMFY_API_KEY。");
    expect(text).toContain("// 加上模型 ID，就是另一个进程所需的全部信息");
    expect(text).not.toContain("with the model ID, all another process needs");
  });

  test("catalog path selection is symmetric", () => {
    for (const index of ["models", "providers"]) {
      const only = parseOnlyArg(["--paths", `development/comfy-router/${index}.mdx`]);
      expect(partitionOnlyArg(only)).toEqual({
        modelOnly: new Set(), writeModels: index === "models", writeProviders: index === "providers",
      });
    }
  });

  test("missing cache skips offline, fails checks and explicit fills, and dry-run never writes", () => {
    const cwd = mkdtempSync(join(tmpdir(), "router-cli-"));
    try {
      for (const dir of [".github/scripts/i18n", ".github/scripts/snippets"]) {
        cpSync(join(ROOT, dir), join(cwd, dir), { recursive: true });
      }
      const spec = "development/comfy-router/models/google/nano-banana-pro/code.yaml";
      cpSync(join(ROOT, spec), join(cwd, spec));
      const schema = "router-schemas/hi3d/embroidery.json";
      cpSync(join(ROOT, schema), join(cwd, schema));
      saveProseCache("ja", {}, cwd);
      const run = (...flags: string[]) => Bun.spawnSync(
        ["bun", ".github/scripts/snippets/gen-code-pages.ts", "--lang", "ja", "--only", "hi3d/embroidery", ...flags],
        { cwd, env: { PATH: process.env.PATH }, stdout: "pipe", stderr: "pipe" }
      );
      const skip = run();
      expect(skip.exitCode, skip.stderr.toString()).toBe(0);
      expect(skip.stderr.toString()).toContain("missing prose cache");
      expect(run("--check-cache").exitCode).toBe(1);
      expect(run("--check").exitCode).toBe(1);
      const failed = run("--fill-translations");
      expect(failed.exitCode).toBe(1);
      expect(failed.stderr.toString()).toContain("No API key");
      expect(run("--fill-translations", "--dry-run").exitCode).toBe(0);
      expect(loadProseCache("ja", cwd)).toEqual({});
      expect(existsSync(join(cwd, "ja"))).toBe(false);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  test("locale freshness uses rendered content: cache drift fails --check", () => {
    const gen = join(ROOT, ".github/scripts/snippets/gen-code-pages.ts");
    const cachePath = join(ROOT, ".github/scripts/i18n/cache/code-pages.es.json");
    const english = "created, queueing, processing, success or failed.";
    const key = proseCacheKey("es", english);
    const original = readFileSync(cachePath, "utf8");
    try {
      const cache = loadProseCache("es");
      expect(cache[key]).toBeDefined();
      cache[key] = `${cache[key]} CACHE_DRIFT_MARKER`;
      saveProseCache("es", cache);

      const check = Bun.spawnSync(
        ["bun", gen, "--lang", "es", "--only", "hi3d/embroidery", "--check"],
        { cwd: ROOT, stdout: "pipe", stderr: "pipe" }
      );
      expect(check.exitCode).toBe(1);
      const out = `${check.stdout.toString()}${check.stderr.toString()}`;
      expect(out).toMatch(/stale|embroidery/i);
    } finally {
      writeFileSync(cachePath, original);
    }
  });

  test("localePageContentStale compares expected bytes", () => {
    const root = mkdtempSync(join(tmpdir(), "locale-content-"));
    try {
      const out = join(root, "es/page.mdx");
      expect(localePageContentStale(out, "a")).toBe(true);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, "a");
      expect(localePageContentStale(out, "a")).toBe(false);
      expect(localePageContentStale(out, "b")).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("localized providers link uses andWord, not English and", () => {
    const rows = [
      {
        provider: "fal",
        model: "hi3d/embroidery",
        aliasId: "",
        page: "development/comfy-router/models/hi3d/embroidery/code",
        title: "Embroidery",
      },
    ];
    const page = withLocaleCtx(createLocaleCtx("ja", { cache: {}, fillMode: true }), () =>
      renderProvidersPage(rows)
    );
    expect(page).toContain("`strict_mode` および `fallback_provider`");
    expect(page).not.toContain("`strict_mode` and `fallback_provider`");
  });
});
