#!/usr/bin/env bun
/**
 * Generate the per-model "Code" pages (development/comfy-router/models/<provider>/<model>/code.mdx)
 * from their code.yaml specs.
 *
 *   bun .github/scripts/snippets/gen-code-pages.ts            # write every English code.mdx
 *   bun .github/scripts/snippets/gen-code-pages.ts --check    # exit 1 if any English code.mdx is stale
 *   bun .github/scripts/snippets/gen-code-pages.ts --validate # also syntax-check the emitted snippets
 *   bun .github/scripts/snippets/gen-code-pages.ts --prune    # also delete the page of a model that left the catalog, redirecting its URL
 *   bun .github/scripts/snippets/gen-code-pages.ts --lang es  # write localized pages from chrome + prose cache
 *   bun .github/scripts/snippets/gen-code-pages.ts --lang all --check  # offline locale freshness
 *   bun .github/scripts/snippets/gen-code-pages.ts --lang es --fill-translations  # fill missing prose cache via translate API
 *   bun .github/scripts/snippets/gen-code-pages.ts --lang es --only hi3d/embroidery,google/gemini
 *
 * The template below is the only place the page shape lives. Python, TypeScript,
 * and cURL are emitted from the same `example` object, so the three cannot
 * disagree about the request body, and both delivery modes (wait for the
 * result, or queue it and collect later) are emitted from that one object too.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { tmpdir } from "node:os";
import { fill } from "../i18n/code-page-chrome.ts";
import {
  boldLabel,
  chrome,
  createLocaleCtx,
  docsHref,
  endpointLine,
  footerImportPath,
  formatQueuedOnlyWarning,
  getLocaleCtx,
  isLocalized,
  localePageContentStale,
  localePagePath,
  markdownLink,
  modalityWord,
  modelIdLine,
  pageMatchesOnly,
  parseLangArg,
  parseOnlyArg,
  partitionOnlyArg,
  prose,
  translationMeta,
  withLocaleCtx,
  MissingProseCacheError,
  type LocaleRenderCtx,
} from "../i18n/code-page-locale.ts";
import { fillProseCache, loadProseCache, saveProseCache } from "../i18n/code-page-prose.ts";

const ROOT = join(import.meta.dir, "../../..");
const SPEC_GLOB = "development/comfy-router/models/**/code.yaml";
const SCHEMA_GLOB = "router-schemas/*/*.json";
const MODELS_DIR = "development/comfy-router/models";
const DOCS_JSON = "docs.json";
/** Where a retired model's page URL redirects: the generated catalog landing page. */
const MODELS_INDEX_URL = `/${MODELS_DIR}`;
/** The generated serving-provider index, written only while some model has an alt-provider leg. */
const PROVIDERS_PAGE = "development/comfy-router/providers";
const PROVIDERS_URL = `/${PROVIDERS_PAGE}`;
const PRICING_PAGE = "development/comfy-router/pricing";
const REFERENCE_URL = "/development/comfy-router/reference";
/**
 * The three query parameters that select and control an alternate serving provider.
 * They are documented on the reference page's `POST /v2/models/{provider}/{model}`
 * section; that heading's Mintlify slug is what this anchor names.
 */
const ROUTING_PARAMS_LINK = `[\`model_provider\`, \`strict_mode\` and \`fallback_provider\`](${REFERENCE_URL}#post-v2modelsprovidermodel)`;

/** Localized routing-parameter link; English keeps {@link ROUTING_PARAMS_LINK}. */
function routingParamsLink(): string {
  if (!isLocalized()) return ROUTING_PARAMS_LINK;
  const c = chrome();
  return `[\`model_provider\`, \`strict_mode\` ${c.andWord} \`fallback_provider\`](${docsHref(REFERENCE_URL)}#post-v2modelsprovidermodel)`;
}

const PREVIEW_NOTICE = "snippets/comfy-router/preview-notice.mdx";
const QUEUE_NOTICE = "snippets/comfy-router/queue-preview-notice.mdx";
const BASE_URL = "https://api.comfy.org";
const ROUTE = "/v2/models";

/**
 * Router provider slug -> the directory its pages live under, where the two
 * differ. A curated page is filed under the provider's display name; a derived
 * page for the same provider has to land in that same directory or the sidebar
 * shows one provider twice (`bfl` next to "Black Forest Labs").
 */
const PROVIDER_DIR: Record<string, string> = { bfl: "black-forest-labs", vertexai: "google" };

/**
 * Router provider slug -> sidebar group label. A slug that is not listed is
 * title-cased, so a provider the catalog gains still renders a sane group
 * without a code change; add a row when the cased form is wrong (`xai` -> `xAI`).
 */
const PROVIDER_LABEL: Record<string, string> = {
  anthropic: "Anthropic",
  beeble: "Beeble",
  bfl: "Black Forest Labs",
  bria: "Bria",
  byteplus: "BytePlus",
  fal: "fal",
  freepik: "Freepik",
  "gemini-interactions": "Gemini Interactions",
  heygen: "HeyGen",
  ideogram: "Ideogram",
  kling: "Kling",
  krea: "Krea",
  ltx: "LTX",
  luma: "Luma",
  luma_2: "Luma 2",
  meshy: "Meshy",
  minimax: "MiniMax",
  moonvalley: "Moonvalley",
  openai: "OpenAI",
  qwen: "Qwen",
  recraft: "Recraft",
  runway: "Runway",
  tencent: "Tencent",
  veo: "Veo",
  vertexai: "Google",
  wan: "Wan",
  wavespeed: "WaveSpeed",
  xai: "xAI",
};

/**
 * Provider slug -> the site that provider's schema prose links into.
 *
 * Field descriptions are copied verbatim out of the provider's own specification,
 * where a link like `[structured outputs](/docs/guides/structured-outputs)` resolves
 * on THEIR domain. Rendered here it resolves to docs.comfy.org and 404s — 64 of them
 * across the OpenAI pages on the first run of this generator. A provider with no entry
 * has such links flattened to plain text, so a new provider cannot reintroduce the rot.
 *
 * OpenAI is the only provider whose synced schemas use the root-relative form today,
 * and those same documents already spell other links `https://platform.openai.com/...`,
 * which is where this points.
 */
const PROVIDER_DOC_BASE: Record<string, string> = { openai: "https://platform.openai.com" };

/**
 * Provider slug -> that provider's own API reference.
 *
 * A model with no authored input schema is documented by the provider and nobody
 * else, so the Note that says so links there rather than leaving the reader to
 * search. Every URL here was fetched and returned 200 on 2026-09-04; a provider
 * with no entry keeps the unlinked wording, which is why `ltx` is absent (its
 * docs answer 403 to a plain fetch, so the link could not be verified). Verify
 * before adding a row: a docs link that rots is worse than no link.
 */
const PROVIDER_API_DOCS: Record<string, string> = {
  anthropic: "https://docs.claude.com/en/api/messages",
  bfl: "https://docs.bfl.ai/",
  bria: "https://docs.bria.ai/",
  byteplus: "https://docs.byteplus.com/",
  "gemini-interactions": "https://cloud.google.com/vertex-ai/generative-ai/docs/model-reference/inference",
  kling: "https://app.klingai.com/global/dev/document-api",
  krea: "https://docs.krea.ai/",
  luma: "https://docs.lumalabs.ai/docs/api",
  luma_2: "https://docs.lumalabs.ai/docs/api",
  meshy: "https://docs.meshy.ai/",
  minimax: "https://platform.minimax.io/docs/api-reference",
  openai: "https://platform.openai.com/docs/api-reference",
  recraft: "https://www.recraft.ai/docs",
  runway: "https://docs.dev.runwayml.com/",
  veo: "https://cloud.google.com/vertex-ai/generative-ai/docs/model-reference/veo-video-generation",
  vertexai: "https://cloud.google.com/vertex-ai/generative-ai/docs/model-reference/inference",
  xai: "https://docs.x.ai/docs/api-reference",
};

/**
 * Display titles for derived pages.
 *
 * Neither `GET /v2/models` nor the per-model schema publishes a human name — the
 * catalog record is `{id, model, provider, billing}` and `info.title` is the id —
 * so a derived page's sidebar entry would otherwise read `claude-haiku-4-5-20251001`.
 * `modelTitle` derives one from the id with rules that hold across this catalog,
 * and anything the rules get wrong is spelled out in {@link MODEL_TITLE}. Fixing a
 * name is one row there; the id itself is never guessed at, and stays visible on
 * the page (frontmatter description, the intro line, and **Model ID**) so a search
 * for the exact slug still lands.
 *
 * If Router ever publishes a display name, read it instead and delete the rules.
 */
const MODEL_TITLE: Record<string, string> = {
  // OpenAI's reasoning models are lower-case by their own convention.
  "openai/o1": "o1",
  "openai/o1-pro": "o1-pro",
  "openai/o3": "o3",
  "openai/o4-mini": "o4-mini",
  "beeble/switchx": "SwitchX",
  "wan/wan2.7-videoedit": "Wan 2.7 Video Edit",
};

/** Tokens whose casing the generic title-case rule gets wrong. */
const TOKEN_CASE: Record<string, string> = {
  "3d": "3D",
  ai: "AI",
  api: "API",
  asr: "ASR",
  flux: "FLUX",
  gpt: "GPT",
  hd: "HD",
  i2i: "I2I",
  i2v: "I2V",
  ir: "IR",
  ltx: "LTX",
  minimax: "MiniMax",
  r2v: "R2V",
  svg: "SVG",
  t2i: "T2I",
  t2v: "T2V",
  tts: "TTS",
  v2v: "V2V",
  vto: "VTO",
  xl: "XL",
};

/**
 * `kling/kling-v2-5-turbo` -> `Kling V2.5 Turbo`.
 *
 * Three rules, each earning its place on this catalog: a one-or-two digit run
 * joined to the digit before it by `-`/`_` is a version, so `v2-5` is `V2.5` and
 * `recraftv4_1` is `V4.1` (a longer run is a date — `claude-…-4-5-20251001` keeps
 * `20251001` as its own word); a token ending `v<digit>` splits there, so
 * `recraftv3` is `Recraft V3`; and a token of three or more letters followed by
 * digits splits too, so `wan2.5` is `Wan 2.5` while `o1` is left alone.
 */
function modelTitle(modelId: string): string {
  const override = MODEL_TITLE[modelId];
  if (override) return override;
  let name = modelOf(modelId);
  for (let prev = ""; prev !== name; ) {
    prev = name;
    name = name.replace(/(\d)[-_](\d{1,2})(?!\d)/, "$1.$2");
  }
  return name
    .split(/[-_]/)
    .map((token) =>
      token
        .replace(/^([a-z]{2,})v(\d)/, "$1 V$2")
        .replace(/^([a-z]{3,})(\d)/, "$1 $2")
        .split(" ")
        .map((word) => TOKEN_CASE[word.toLowerCase()] ?? (/^[a-z]/.test(word) ? word[0].toUpperCase() + word.slice(1) : word))
        .join(" ")
    )
    .join(" ");
}

const providerOf = (modelId: string) => modelId.split("/")[0];
const modelOf = (modelId: string) => modelId.slice(modelId.indexOf("/") + 1);
const providerDir = (slug: string) => PROVIDER_DIR[slug] ?? slug;
const providerLabel = (slug: string) =>
  PROVIDER_LABEL[slug] ?? slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** `kling/kling-3.0-turbo` -> `kling/kling-3-0-turbo`: one URL-safe directory per model. */
const pageDir = (modelId: string) =>
  `${MODELS_DIR}/${providerDir(providerOf(modelId))}/${modelOf(modelId).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

type Variant = { title: string; model: string; example?: Record<string, unknown>; input?: any; output?: any; provider_spec?: { url: string } };
export type Spec = {
  name: string;
  provider: string;
  description: string;
  task?: string;
  variants: Variant[];
  example: Record<string, unknown>;
  fields?: string;
  input?: any;
  output?: any;
  provider_spec?: { url: string };
  result: { path: string; label: string; example: unknown; note?: string };
  summary: string;
  intro?: string;
};

// ---------------------------------------------------------------------------
// Snippet emitters. `@file:<path>` values are read from disk and base64 encoded.
// ---------------------------------------------------------------------------

type FileInput = { key: string; path: string; varName: string };

function fileInputs(example: Record<string, unknown>): FileInput[] {
  return Object.entries(example)
    .filter(([, v]) => typeof v === "string" && v.startsWith("@file:"))
    .map(([key, v]) => ({ key, path: (v as string).slice("@file:".length), varName: key }));
}

function camel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function shellVar(s: string): string {
  return s.toUpperCase();
}

/** Result path like `candidates[0].content.parts[0].inlineData.data` -> segments. */
function pathSegments(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const part of path.split(".")) {
    const m = part.match(/^([^[]+)((?:\[\d+\])*)$/);
    if (!m) throw new Error(`bad result path segment: ${part}`);
    out.push(m[1]);
    for (const idx of m[2].matchAll(/\[(\d+)\]/g)) out.push(Number(idx[1]));
  }
  return out;
}

function pyPath(path: string): string {
  return pathSegments(path).map((p) => (typeof p === "number" ? `[${p}]` : `[${JSON.stringify(p)}]`)).join("");
}

function tsPath(path: string): string {
  return pathSegments(path).map((p) => (typeof p === "number" ? `[${p}]` : `.${p}`)).join("");
}

function tsResultType(path: string): string {
  const segs = pathSegments(path);
  let t = "string";
  for (let i = segs.length - 1; i >= 0; i--) {
    const p = segs[i];
    t = typeof p === "number" ? `${t}[]` : `{ ${p}: ${t} }`;
  }
  return t;
}

const uploadedImage = Symbol("uploadedImage");

/** JSON value -> Python literal, multi-line, at the given indent. */
function pyLiteral(v: unknown, indent: number, files: FileInput[], topKey?: string): string {
  const pad = " ".repeat(indent);
  const f = topKey !== undefined ? files.find((x) => x.key === topKey) : undefined;
  if (f) return f.varName;
  if (v === uploadedImage) return 'os.environ["COMFY_IMAGE_URL"]';
  if (v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number" || typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== "object" || x === null)) return `[${v.map((x) => pyLiteral(x, indent, files)).join(", ")}]`;
    return `[\n${v.map((x) => `${pad}    ${pyLiteral(x, indent + 4, files)},`).join("\n")}\n${pad}]`;
  }
  const entries = Object.entries(v as Record<string, unknown>);
  return `{\n${entries.map(([k, x]) => `${pad}    ${JSON.stringify(k)}: ${pyLiteral(x, indent + 4, files)},`).join("\n")}\n${pad}}`;
}

/** JSON value -> TypeScript object literal, multi-line, at the given indent. */
function tsLiteral(v: unknown, indent: number, files: FileInput[], topKey?: string): string {
  const pad = " ".repeat(indent);
  const f = topKey !== undefined ? files.find((x) => x.key === topKey) : undefined;
  if (f) return camel(f.varName);
  if (v === uploadedImage) return "process.env.COMFY_IMAGE_URL!";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== "object" || x === null)) return `[${v.map((x) => tsLiteral(x, indent, files)).join(", ")}]`;
    return `[\n${v.map((x) => `${pad}  ${tsLiteral(x, indent + 2, files)},`).join("\n")}\n${pad}]`;
  }
  const entries = Object.entries(v as Record<string, unknown>);
  const key = (k: string) => (/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
  return `{\n${entries.map(([k, x]) => `${pad}  ${key(k)}: ${tsLiteral(x, indent + 2, files)},`).join("\n")}\n${pad}}`;
}

function pythonSnippet(model: string, example: Record<string, unknown>, files: FileInput[], resultPath: string, label: string): string {
  const reads = files
    .map((f) => `with open(${JSON.stringify(f.path)}, "rb") as f:\n    ${f.varName} = base64.b64encode(f.read()).decode()`)
    .join("\n\n");
  const body = Object.entries(example)
    .map(([k, v]) => `                ${JSON.stringify(k)}: ${pyLiteral(v, 16, files, k)},`)
    .join("\n");
  return `import asyncio
${files.length ? "import base64\n" : ""}from comfy_sdk import AsyncComfy
${reads ? `\n${reads}\n` : ""}
# Reads COMFY_API_KEY from the environment.
# The SDK automatically creates an idempotency key and reuses it for automatic retries.
async def main():
    async with AsyncComfy() as client:
        result = await client.models.run(
            "${model}",
            {
${body}
            },
        )

    print("${label}:", result${pyPath(resultPath)})

asyncio.run(main())`;
}

function typescriptSnippet(model: string, example: Record<string, unknown>, files: FileInput[], resultPath: string, label: string): string {
  const imports = `import { comfy } from "@comfyorg/sdk";\n${files.length ? `import { readFile } from "node:fs/promises";\n` : ""}`;
  const reads = files
    .map((f) => `const ${camel(f.varName)} = (await readFile(${JSON.stringify(f.path)})).toString("base64");`)
    .join("\n");
  const body = Object.entries(example)
    .map(([k, v]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${tsLiteral(v, 2, files, k)},`)
    .join("\n");
  return `${imports}
${reads ? `${reads}\n\n` : ""}// Reads COMFY_API_KEY from the environment.
// The SDK automatically creates an idempotency key and reuses it for automatic retries.
type Result = ${tsResultType(resultPath)};
const result = await comfy.models.run<Result>("${model}", {
${body}
});
if (result.kind !== "json") throw new Error("expected a JSON result");

console.log("${label}:", result.data${tsPath(resultPath)});`;
}

function curlSnippet(model: string, example: Record<string, unknown>, files: FileInput[]): string {
  const reads = files.map((f) => `${shellVar(f.varName)}=$(base64 < ${f.path} | tr -d '\\n')`).join("\n");
  const esc = (v: unknown) => JSON.stringify(v).replace(/[\\$`"]/g, (c) => `\\${c}`);
  const entries = Object.entries(example).map(([k, v]) => {
    const f = files.find((x) => x.key === k);
    if (v === uploadedImage) return `${esc(k)}: \\"$COMFY_IMAGE_URL\\"`;
    const value = f ? `\\"$${shellVar(f.varName)}\\"` : esc(v);
    return `${esc(k)}: ${value}`;
  });
  const json = `{${entries.join(", ")}}`;
  return `${reads ? `${reads}\n\n` : ""}curl ${BASE_URL}${ROUTE}/${model} \\
  -H "X-API-Key: $COMFY_API_KEY" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -H "Content-Type: application/json" \\
  -d "${json}"`;
}

// ---------------------------------------------------------------------------
// Queued delivery
//
// Every runnable page carries its request twice: through `models.run`, which
// holds the connection until the result is ready, and through `models.submit`,
// which returns a request handle at once and collects the result later. The
// queued builders take the same `example` and file inputs as the synchronous
// ones above, so the two tabs cannot disagree about the body either.
// ---------------------------------------------------------------------------

/**
 * Python, queued. An empty `resultPath` means the page has no authored result
 * path (a derived page), so the snippet prints the whole payload.
 */
function pythonQueueSnippet(model: string, example: Record<string, unknown>, files: FileInput[], resultPath: string, label: string): string {
  const reads = files
    .map((f) => `with open(${JSON.stringify(f.path)}, "rb") as f:\n    ${f.varName} = base64.b64encode(f.read()).decode()`)
    .join("\n\n");
  const body = Object.entries(example)
    .map(([k, v]) => `                ${JSON.stringify(k)}: ${pyLiteral(v, 16, files, k)},`)
    .join("\n");
  const show = resultPath ? `print("${label}:", result${pyPath(resultPath)})` : "print(result)";
  return `import asyncio
${example.image_url === uploadedImage ? "import os\n" : ""}${files.length ? "import base64\n" : ""}from comfy_sdk import AsyncComfy
${reads ? `\n${reads}\n` : ""}
# Reads COMFY_API_KEY from the environment.
# Each submit() call mints its own Idempotency-Key and reuses it for automatic retries.
async def main():
    async with AsyncComfy() as client:
        handle = await client.models.submit(
            "${model}",
            {
${body}
            },
        )
        print("request_id:", handle.request_id)  # ${prose("with the model ID, all another process needs")}

        # Poll until the request completes, waiting the Retry-After the server names.
        async for update in handle.iter_events():
            print(update.status, update.queue_position)

        # The provider's own payload, the same value models.run() returns.
        # A request that failed or was cancelled raises the typed Router error here.
        result = await handle.get()

    ${show}

asyncio.run(main())`;
}

/** TypeScript, queued. As `pythonQueueSnippet`, an empty `resultPath` prints the whole payload. */
function typescriptQueueSnippet(model: string, example: Record<string, unknown>, files: FileInput[], resultPath: string, label: string): string {
  const imports = `import { comfy } from "@comfyorg/sdk";\n${files.length ? `import { readFile } from "node:fs/promises";\n` : ""}`;
  const reads = files
    .map((f) => `const ${camel(f.varName)} = (await readFile(${JSON.stringify(f.path)})).toString("base64");`)
    .join("\n");
  const body = Object.entries(example)
    .map(([k, v]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${tsLiteral(v, 2, files, k)},`)
    .join("\n");
  const typed = resultPath ? `type Result = ${tsResultType(resultPath)};\n` : "";
  const generic = resultPath ? "<Result>" : "";
  const show = resultPath
    ? `const result = await handle.get();
if (result.kind !== "json") throw new Error("expected a JSON result");

console.log("${label}:", result.data${tsPath(resultPath)});`
    : `const result = await handle.get();

console.log(result.data);`;
  return `${imports}
${reads ? `${reads}\n\n` : ""}// Reads COMFY_API_KEY from the environment.
// Each submit() call mints its own Idempotency-Key and reuses it for automatic retries.
${typed}const handle = await comfy.models.submit${generic}("${model}", {
${body}
});
console.log("requestId:", handle.requestId); // ${prose("with the model ID, all another process needs")}

// Poll until the request completes, waiting the Retry-After the server names.
for await (const update of handle.events()) {
  console.log(update.status, update.queuePosition);
}

// The same result models.run() returns. A request that failed or was cancelled rejects here.
${show}`;
}

/** cURL, queued: submit, then poll and collect by request id. */
function curlQueueSnippet(model: string, example: Record<string, unknown>, files: FileInput[]): string {
  const reads = files.map((f) => `${shellVar(f.varName)}=$(base64 < ${f.path} | tr -d '\\n')`).join("\n");
  const esc = (v: unknown) => JSON.stringify(v).replace(/[\\$`"]/g, (c) => `\\${c}`);
  const entries = Object.entries(example).map(([k, v]) => {
    const f = files.find((x) => x.key === k);
    if (v === uploadedImage) return `${esc(k)}: \\"$COMFY_IMAGE_URL\\"`;
    const value = f ? `\\"$${shellVar(f.varName)}\\"` : esc(v);
    return `${esc(k)}: ${value}`;
  });
  const json = `{${entries.join(", ")}}`;
  const requests = `${BASE_URL}${ROUTE}/${model}/requests`;
  return `${reads ? `${reads}\n\n` : ""}# 1. Submit. Router answers 201 with request_id, status_url, response_url and cancel_url.
curl ${requests} \\
  -H "X-API-Key: $COMFY_API_KEY" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -H "Content-Type: application/json" \\
  -d "${json}"

# 2. Poll until status is COMPLETED, waiting the Retry-After seconds each response names.
REQUEST_ID="<request_id from the 201 body>"
curl -i ${requests}/$REQUEST_ID/status \\
  -H "X-API-Key: $COMFY_API_KEY"

# 3. Collect. 200 with the model's native output, 202 with the status body while it is still running.
curl ${requests}/$REQUEST_ID \\
  -H "X-API-Key: $COMFY_API_KEY"`;
}

/** The three languages of one delivery mode. */
function codeGroup(python: string, typescript: string, curl: string): string {
  const localize = (code: string) => isLocalized()
    ? code.replace(/^([ \t]*(?:#|\/\/) )(.+)$/gm, (_, prefix, comment) => prefix + prose(comment))
    : code;
  return `<CodeGroup>
\`\`\`python Python
${localize(python)}
\`\`\`

\`\`\`typescript TypeScript
${localize(typescript)}
\`\`\`

\`\`\`bash cURL
${localize(curl)}
\`\`\`
</CodeGroup>`;
}

/**
 * The two delivery modes of one request as a tab pair: `sync` waits for the
 * result, `queued` submits the same body and collects it later. The queued tab
 * opens with the rollout notice while `snippets/comfy-router/queue-preview-notice.mdx`
 * exists (see `queueNotice` below).
 */
function deliveryTabs(model: string, sync: string, queued: string): string {
  if (!isLocalized()) {
    return `<Tabs defaultTabIndex={1}>
  <Tab title="Wait for the result">
${sync}
  </Tab>
  <Tab title="Queue and collect later">
${queueNotice().body}The same body, sent to \`POST ${BASE_URL}${ROUTE}/${model}/requests\`. Router answers \`201\` with a \`request_id\` as soon as the run is admitted, and the result is collected once it is ready, from this process or another one. [Queued delivery](/development/comfy-router/queue) walks through status, cancellation and collection.

${queued}
  </Tab>
</Tabs>`;
  }
  const c = chrome();
  const lead = fill(c.queueTabLead, {
    endpoint: `${BASE_URL}${ROUTE}/${model}/requests`,
    queueLink: markdownLink(c.queueLinkText, "/development/comfy-router/queue"),
  });
  return `<Tabs defaultTabIndex={1}>
  <Tab title="${c.tabWait}">
${sync}
  </Tab>
  <Tab title="${c.tabQueue}">
${queueNotice().body}${lead}

${queued}
  </Tab>
</Tabs>`;
}

/**
 * True when a model's synchronous operation is marked queued-only. Router
 * publishes the marker as the start of that operation's `summary` ("Queued-only:
 * this route answers 403 not_enabled for <model>; use POST .../requests."), so a
 * model Router moves onto the queue picks up the page treatment on the next sync
 * with no list to maintain here.
 */
export function isQueuedOnly(summary: unknown): boolean {
  return typeof summary === "string" && /^\s*queued-only\b/i.test(summary);
}

/** The route a page prints as its **Endpoint:**: the queued submit route for a queued-only model. */
export function endpointRoute(model: string, queuedOnly: boolean): string {
  return `${BASE_URL}${ROUTE}/${model}${queuedOnly ? "/requests" : ""}`;
}

/**
 * The top-of-page warning for a queued-only model: the synchronous route the rest
 * of the catalog uses answers `403` / `not_enabled` for it, so a reader copying a
 * synchronous call from another page gets an error.
 */
export function queuedOnlyNotice(models: string[], withSnippets = true): string {
  if (!models.length) return "";
  const routes = models.map((model) => `\`POST ${endpointRoute(model, true)}\``).join(" or ");
  const sync = models.map((model) => `\`POST ${ROUTE}/${model}\``).join(" and ");
  if (!isLocalized()) {
    return `\n<Warning>\n${models.length > 1 ? "These models are" : "This model is"} queued-only. Submit the request to ${routes} and poll for the result${withSnippets ? ", as the snippets below do" : ""}. The synchronous route (${sync}) answers \`403\` / \`not_enabled\`. [Queued delivery](/development/comfy-router/queue) walks through status, cancellation and collection.\n</Warning>\n`;
  }
  return formatQueuedOnlyWarning(models, routes, sync, withSnippets);
}

/**
 * The delivery block for a model: both tabs, or for a queued-only model the
 * queued snippets alone, since its "Wait for the result" call would only be refused.
 */
function delivery(model: string, sync: string, queued: string, queuedOnly: boolean): string {
  if (!queuedOnly) return deliveryTabs(model, sync, queued);
  const answers = isLocalized() ? chrome().answers201 : "Router answers `201` with a `request_id` as soon as the run is admitted, and the result is collected once it is ready, from this process or another one.";
  return `${queueNotice().body}${answers}

${queued}`;
}

function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}


// ---------------------------------------------------------------------------
// Per-model schema documents. `router-schemas/<provider>/<model>.json` is the
// exact body of `GET /v2/models/<provider>/<model>/openapi.json` (a standalone
// OpenAPI document), dropped in by the spec-sync bot. When present and
// authored, the Input schema / Input example sections render from it; when
// absent or unauthored, the page falls back to the spec's hand-written fields.
// ---------------------------------------------------------------------------

type SchemaDoc = {
  paths: Record<string, { post?: { requestBody?: { content?: Record<string, { schema?: any; example?: unknown }> }; responses?: Record<string, { content?: Record<string, { schema?: any; example?: unknown }> }> } }>;
  components?: { schemas?: Record<string, any> };
  "x-comfy-router-model-id"?: string;
  "x-comfy-input-schema-authored"?: boolean;
  "x-comfy-router-alt-providers"?: unknown;
  "x-comfy-router-alias-of"?: unknown;
  "x-comfy-router-alias-provider"?: unknown;
  "x-comfy-router-input-modalities"?: string[];
  "x-comfy-router-output-modalities"?: string[];
};

/**
 * One alternate serving provider for a native model, from `x-comfy-router-alt-providers`.
 * `model_id` is absent for a leg reachable only through `?model_provider=` on the
 * native model (Router's `DirectHeld`, BE-22964): its own catalog id is held back,
 * publishes no document, and must not be printed on a public page.
 */
export type AltProvider = { provider: string; model_id?: string; limits?: LegLimits };

/**
 * One native input a leg refuses before dispatch. `set` refuses any non-empty
 * value, `equals` refuses each value in `values`, `not_in` refuses any value
 * outside `values`; `example` is a value that triggers the refusal.
 */
export type RejectedInput = { field: string; rule: "set" | "equals" | "not_in"; values?: string[]; example?: string | number | boolean };

/**
 * What an alternate-provider leg accepts when it is materially narrower than its
 * native model: the `limits` object of an `x-comfy-router-alt-providers` entry
 * (BE-23008, built in cloud from the constants the leg's translator enforces).
 * Every field is optional; an absent one means "no narrower than the native schema".
 * `rejected_with` is normalized to the one string the page prints (`400 invalid_input`).
 */
export type LegLimits = {
  resolutions?: string[];
  audio?: string[];
  duration_seconds?: { min: number; max: number; default?: number };
  aspect_ratios?: string[];
  rejected_inputs?: RejectedInput[];
  rejected_with?: string;
  fallback?: { provider: string; default: boolean; opt_out?: string };
};

/** What an alias document says it is a leg of, from `x-comfy-router-alias-of` / `-alias-provider`. */
export type AliasRelation = { aliasOf: string; provider: string };

/**
 * The alt-provider relationship a schema document publishes, if any.
 *
 * A NATIVE document lists its legs in `x-comfy-router-alt-providers`; an ALIAS
 * document names its native target in `x-comfy-router-alias-of` and the provider
 * that serves it in `x-comfy-router-alias-provider`. A document carries one or
 * the other, never both, and a document from before those extensions existed
 * carries neither, which is the same as an empty relationship.
 */
export type ModelRelations = { altProviders: AltProvider[]; alias?: AliasRelation };

type ModelSchema = {
  authored: boolean;
  input?: any;
  inputExample?: unknown;
  output?: any;
  outputExample?: unknown;
  /** Media type the 200 response is keyed under; unset only when the 200 publishes no content. */
  outputMediaType?: string;
  components: Record<string, any>;
  /** From `x-comfy-router-input-modalities`; unset on a document that predates it. */
  inputModalities?: string[];
  /** From `x-comfy-router-output-modalities`, primary modality first; unset on a document that predates it. */
  outputModalities?: string[];
  /** True when the synchronous operation's summary carries the queued-only marker (see `isQueuedOnly`). */
  queuedOnly?: boolean;
  // Partial so a caller that only needs the output half (the schema-rendering
  // tests) can still build one; `loadModelSchema` always fills both in.
} & Partial<ModelRelations>;

/**
 * The 200 response's content entry, whatever media type Router keyed it under.
 *
 * Most models answer `application/json`, but a Router output component may declare
 * `x-comfy-router-output-media-type` (cloud `services/comfy-api/routerschema/routerschema.go`,
 * whose own example is `video/mp4`) and then the served 200 is keyed by that instead: the two
 * ElevenLabs models that return raw audio bytes publish theirs under the wildcard type. Reading only
 * `application/json` made a published schema look unpublished on exactly those pages.
 */
export function outputContent(
  content: Record<string, { schema?: any; example?: unknown }> | undefined
): { mediaType: string; schema?: any; example?: unknown } | undefined {
  if (!content) return undefined;
  // Prefer JSON when it is offered; otherwise take the one remaining entry. A document with
  // several non-JSON media types is not something Router emits today, and picking the first
  // keyed entry keeps the page deterministic rather than dropping the schema entirely.
  const mediaType = "application/json" in content ? "application/json" : Object.keys(content)[0];
  if (mediaType === undefined) return undefined;
  return { ...content[mediaType], mediaType };
}

/**
 * The alt-provider relationship published on one schema document.
 *
 * Read defensively: these two extensions arrive from the exporter through the
 * spec sync, so a malformed or half-written value must leave the page exactly as
 * it is today rather than emit a section built out of `undefined`. An entry that
 * is not `{provider: string, model_id?: string}` is dropped (a `model_id` that is
 * present must be a `provider/model` id; one that is absent marks a leg named by
 * provider alone, whose own id is held back), a duplicate provider
 * keeps its first row, and a document that names ITSELF as its own alias target
 * or as one of its own legs is ignored: that would otherwise write a redirect
 * from a page to itself, or a "served by" row pointing at the page it sits on.
 *
 * Legs are sorted by provider slug so the generated section does not churn when
 * the exporter reorders the array.
 */
/** A single path segment: non-empty, no whitespace or URI-reserved characters. */
const isSlug = (v: unknown): v is string => typeof v === "string" && /^[^\s/?#]+$/.test(v);

/** A `<provider>/<model>` model ID: exactly two non-empty, slug-shaped segments. */
const isModelId = (v: unknown): v is string => typeof v === "string" && /^[^\s/?#]+\/[^\s/?#]+$/.test(v);

/**
 * A value printed as-is on the page: no Markdown, MDX, or URL syntax, and no `/`, so
 * nothing in `limits` can spell a `provider/model` catalog id onto a public page.
 */
const isLimitToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9 _:.+-]*$/.test(v);
/** A request field name, dotted for a nested one. */
const isFieldName = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z_][A-Za-z0-9_.]*$/.test(v);
/** True when every key of `o` is one of `keys`: a misspelled key must not silently drop its rule. */
const onlyKeys = (o: object, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k));
const tokenList = (v: unknown): string[] | null =>
  Array.isArray(v) && v.length > 0 && v.every(isLimitToken) ? [...v] : null;

/**
 * A leg's `limits`, or `undefined` when it is absent, empty, or malformed in any
 * field. All-or-nothing on purpose: a half-read object would print a leg as
 * narrower in one way and silently as wide as its native model in another, so a
 * bad value drops the whole object and the leg row renders exactly as it did
 * before limits existed.
 */
function readLimits(raw: unknown): LegLimits | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!onlyKeys(r, ["resolutions", "audio", "aspect_ratios", "duration_seconds", "rejected_inputs", "rejected_with", "fallback"])) return undefined;
  const out: LegLimits = {};
  for (const key of ["resolutions", "audio", "aspect_ratios"] as const) {
    if (r[key] === undefined) continue;
    const list = tokenList(r[key]);
    if (!list) return undefined;
    out[key] = list;
  }
  if (r.duration_seconds !== undefined) {
    const d = r.duration_seconds as Record<string, unknown> | null;
    const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
    if (!d || typeof d !== "object" || !onlyKeys(d, ["min", "max", "default"]) || !num(d.min) || !num(d.max) || d.min > d.max) return undefined;
    if (d.default !== undefined && (!num(d.default) || d.default < d.min || d.default > d.max)) return undefined;
    out.duration_seconds = d.default === undefined ? { min: d.min, max: d.max } : { min: d.min, max: d.max, default: d.default };
  }
  if (r.rejected_inputs !== undefined) {
    if (!Array.isArray(r.rejected_inputs) || !r.rejected_inputs.length) return undefined;
    const rejected: RejectedInput[] = [];
    for (const entry of r.rejected_inputs) {
      const e = (entry ?? {}) as Record<string, unknown>;
      if (typeof e !== "object" || !onlyKeys(e, ["field", "rule", "values", "example", "reason"])) return undefined;
      if (!isFieldName(e.field) || (e.rule !== "set" && e.rule !== "equals" && e.rule !== "not_in")) return undefined;
      const item: RejectedInput = { field: e.field, rule: e.rule };
      if (e.values !== undefined || e.rule !== "set") {
        const values = tokenList(e.values);
        if (!values) return undefined;
        item.values = values;
      }
      if (e.example !== undefined) {
        const ok = typeof e.example === "boolean" || (typeof e.example === "number" && Number.isFinite(e.example)) || isLimitToken(e.example);
        if (!ok) return undefined;
        item.example = e.example as RejectedInput["example"];
      }
      rejected.push(item);
    }
    out.rejected_inputs = rejected;
  }
  if (r.rejected_with !== undefined) {
    // A string (`"400 invalid_input"`) or its parts (`{status: 400, code: "invalid_input"}`).
    const w = r.rejected_with as Record<string, unknown> | string | null;
    const text = typeof w === "string" ? w
      : w && typeof w === "object" && onlyKeys(w, ["status", "code"]) && Number.isInteger(w.status) && isLimitToken(w.code) ? `${w.status} ${w.code}`
      : undefined;
    if (!isLimitToken(text)) return undefined;
    out.rejected_with = text;
  }
  if (r.fallback !== undefined) {
    const f = r.fallback as Record<string, unknown> | null;
    // The provider is printed on the page, so it must be a plain slug (`kling`, `luma_2`), not merely a path segment.
    if (!f || typeof f !== "object" || !onlyKeys(f, ["provider", "default", "opt_out"]) || typeof f.provider !== "string" || !/^[a-z0-9][a-z0-9_-]*$/.test(f.provider) || typeof f.default !== "boolean") return undefined;
    if (f.opt_out !== undefined && (typeof f.opt_out !== "string" || !/^[a-z_]+=[A-Za-z0-9_]+$/.test(f.opt_out))) return undefined;
    out.fallback = f.opt_out === undefined ? { provider: f.provider, default: f.default } : { provider: f.provider, default: f.default, opt_out: f.opt_out };
  }
  return Object.keys(out).length ? out : undefined;
}

export function readRelations(model: string, doc: SchemaDoc): ModelRelations {
  const aliasOf = doc["x-comfy-router-alias-of"];
  if (isModelId(aliasOf) && aliasOf !== model) {
    const provider = doc["x-comfy-router-alias-provider"];
    return { altProviders: [], alias: { aliasOf, provider: isSlug(provider) ? provider : providerOf(model) } };
  }
  const raw = doc["x-comfy-router-alt-providers"];
  if (!Array.isArray(raw)) return { altProviders: [] };
  const seen = new Set<string>();
  const altProviders: AltProvider[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { provider, model_id, limits: rawLimits } = entry as Record<string, unknown>;
    if (!isSlug(provider)) continue;
    if (model_id !== undefined && (!isModelId(model_id) || model_id === model)) continue;
    if (seen.has(provider)) continue;
    seen.add(provider);
    const leg: AltProvider = model_id === undefined ? { provider } : { provider, model_id };
    // A malformed `limits` costs the leg its limits, never its row.
    const limits = readLimits(rawLimits);
    if (limits) leg.limits = limits;
    altProviders.push(leg);
  }
  altProviders.sort((a, b) => (a.provider < b.provider ? -1 : a.provider > b.provider ? 1 : 0));
  return { altProviders };
}

export function loadModelSchema(model: string): ModelSchema | null {
  const file = join(ROOT, "router-schemas", `${model}.json`);
  if (!existsSync(file)) return null;
  let doc: SchemaDoc;
  try {
    doc = JSON.parse(readFileSync(file, "utf8")) as SchemaDoc;
  } catch (e) {
    throw new Error(`router-schemas/${model}.json: cannot parse JSON: ${(e as Error).message}`);
  }
  const op = doc.paths?.[`${ROUTE}/${model}`]?.post;
  if (!op) throw new Error(`router-schemas/${model}.json: no POST ${ROUTE}/${model} operation`);
  const req = op.requestBody?.content?.["application/json"];
  const res = outputContent(op.responses?.["200"]?.content);
  return {
    authored: doc["x-comfy-input-schema-authored"] !== false,
    input: req?.schema,
    inputExample: req?.example ?? req?.schema?.example,
    output: res?.schema,
    outputExample: res?.example ?? res?.schema?.example,
    outputMediaType: res?.mediaType,
    components: doc.components?.schemas ?? {},
    queuedOnly: isQueuedOnly(op.summary),
    ...readModalities(doc),
    ...readRelations(model, doc),
  };
}

// ---------------------------------------------------------------------------
// Modalities
//
// Router publishes what a model takes and what it returns as two root
// extensions on its schema document. The output list is ordered: the first
// entry is the primary artifact (a video model that also returns a soundtrack
// is `["video", "audio"]`). A document from before the extensions existed
// carries neither, and every consumer below renders that as unknown rather
// than guessing.
// ---------------------------------------------------------------------------

const MODALITY_LABEL: Record<string, string> = { text: "Text", image: "Image", video: "Video", audio: "Audio", "3d": "3D" };

/** The order the "Find by output" list walks, most-browsed first. */
const OUTPUT_ORDER = ["video", "image", "audio", "3d", "text"];

const modalityLabel = (m: string) =>
  isLocalized() ? modalityWord(m) : (MODALITY_LABEL[m] ?? m.charAt(0).toUpperCase() + m.slice(1));

/** A modality list as published, or undefined when it is absent or not a list of strings. */
const modalityList = (v: unknown): string[] | undefined =>
  Array.isArray(v) && v.length > 0 && v.every((m) => typeof m === "string" && m !== "") ? (v as string[]) : undefined;

export function readModalities(doc: SchemaDoc): { inputModalities?: string[]; outputModalities?: string[] } {
  return {
    inputModalities: modalityList(doc["x-comfy-router-input-modalities"]),
    outputModalities: modalityList(doc["x-comfy-router-output-modalities"]),
  };
}

/**
 * One modality list as a table cell: input as `Text, Image`, output as
 * `Video + Audio` (the primary first, secondaries joined on). Unknown is `—`.
 */
export function modalityCell(list: string[] | undefined, kind: "input" | "output"): string {
  if (!list) return "\u2014";
  return list.map(modalityLabel).join(kind === "output" ? " + " : ", ");
}

/** The `**Input:** … · **Output:** …` line under a page's intro, or `""` unless both lists are known. */
export function modalityLine(input: string[] | undefined, output: string[] | undefined): string {
  if (!input || !output) return "";
  if (!isLocalized()) {
    return `**Input:** ${modalityCell(input, "input")} \u00b7 **Output:** ${modalityCell(output, "output")}`;
  }
  const c = chrome();
  return `${boldLabel(c.modalityInput)} ${modalityCell(input, "input")} \u00b7 ${boldLabel(c.modalityOutput)} ${modalityCell(output, "output")}`;
}

function deref(schema: any, components: Record<string, any>, depth = 0): any {
  if (!schema || depth > 8) return schema ?? {};
  if (schema.$ref) {
    const name = String(schema.$ref).split("/").pop()!;
    return deref(components[name], components, depth + 1);
  }
  if (schema.allOf) {
    return schema.allOf.reduce((acc: any, part: any) => {
      const d = deref(part, components, depth + 1);
      return { ...acc, ...d, properties: { ...(acc.properties ?? {}), ...(d.properties ?? {}) }, required: [...(acc.required ?? []), ...(d.required ?? [])] };
    }, {});
  }
  return schema;
}

function typeLabel(schema: any, components: Record<string, any>): string {
  const s = deref(schema, components);
  if (s.oneOf || s.anyOf) {
    return [...new Set((s.oneOf ?? s.anyOf).map((x: any) => typeLabel(x, components)))].join(" | ");
  }
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (s.enum) return s.enum.map((v: unknown) => `\`${String(v)}\``).join(", ");
  if (s.type === "array") return `${typeLabel(s.items ?? {}, components)}[]`;
  if (s.type === "string" && s.format) return `string (${s.format})`;
  return s.type ?? "object";
}

function constraints(s: any): string {
  const out: string[] = [];
  if (s.default !== undefined) out.push(`default \`${JSON.stringify(s.default)}\``);
  if (s.minimum !== undefined || s.maximum !== undefined) out.push(`${s.minimum ?? ""}..${s.maximum ?? ""}`);
  if (s.minLength !== undefined || s.maxLength !== undefined) out.push(`length ${s.minLength ?? ""}..${s.maxLength ?? ""}`);
  if (s.minItems !== undefined || s.maxItems !== undefined) out.push(`items ${s.minItems ?? ""}..${s.maxItems ?? ""}`);
  return out.join(", ");
}

const attr = (v: unknown) => String(v ?? "").replace(/"/g, "&quot;").replace(/\s+/g, " ").trim();

/** Rewrite a provider's root-relative markdown links onto its own site, or flatten them. */
const resolveProviderLinks = (text: string, docBase?: string) =>
  text.replace(/\[([^\]]*)\]\(\/([^)\s]*)\)/g, (_, label: string, path: string) =>
    docBase ? `[${label}](${docBase}/${path})` : label
  );

/** Escape the characters MDX reads as syntax in prose, leaving `code spans` alone. */
const mdxText = (v: unknown) =>
  String(v).split(/(`[^`]*`)/).map((part, i) => (i % 2 ? part : part.replace(/[{<]/g, "\\$&"))).join("");

/** Render a JSON Schema object as Mintlify ParamField (input) or ResponseField (output) blocks. */
function schemaFields(schema: any, components: Record<string, any>, kind: "param" | "response", docBase?: string): string {
  const root = deref(schema, components);
  const variants = Object.entries<string>(root.discriminator?.mapping ?? {});
  if (variants.length) {
    return variants
      .map(([name, ref]) => {
        const heading = isLocalized()
          ? fill(chrome().variantHeading, { name })
          : `#### \`${name}\` variant`;
        return `${heading}\n\n${schemaFields({ $ref: ref }, components, kind, docBase)}`;
      })
      .join("\n\n");
  }
  const blocks: string[] = [];
  const walk = (s: any, prefix: string, depth: number) => {
    s = deref(s, components);
    const required = new Set<string>(s.required ?? []);
    for (const [name, raw] of Object.entries<any>(s.properties ?? {})) {
      const prop = deref(raw, components);
      const path = prefix ? `${prefix}.${name}` : name;
      const tag = kind === "param" ? "ParamField" : "ResponseField";
      const nameAttr = kind === "param" ? `body="${path}"` : `name="${path}"`;
      const type = attr(typeLabel({ ...prop, enum: undefined }, components));
      const attrs = [nameAttr, `type="${type}"`];
      if (required.has(name)) attrs.push("required");
      if (prop.default !== undefined) attrs.push(`default="${attr(JSON.stringify(prop.default))}"`);
      const body: string[] = [];
      // An array property usually carries no description of its own: the prose sits on the
      // component its `items` point at (OpenAPI 3.0 ignores a sibling `description` next to a
      // `$ref`, so that is the only place an author can put it). Without this fallback the whole
      // Gemini request body renders as empty ParamFields.
      const itemsDesc = prop.type === "array" && prop.items ? deref(prop.items, components).description : undefined;
      const description = prop.description ?? itemsDesc;
      if (description) {
        const raw = String(description).trim();
        body.push(mdxText(resolveProviderLinks(isLocalized() ? prose(raw) : raw, docBase)));
      }
      if (prop.enum) {
        const values = prop.enum.map((v: unknown) => `\`${String(v)}\``).join(", ");
        body.push(
          isLocalized() ? `${chrome().possibleValues} ${values}` : `Possible values: ${values}`
        );
      }
      // A union (`integer | "auto"`) carries its bounds on the numeric branch, not on the field.
      const alts: any[] = prop.anyOf ?? prop.oneOf ?? [];
      const bound = (k: "minimum" | "maximum") => {
        if (prop[k] !== undefined) return prop[k];
        const ns = alts.map((a) => a[k]).filter((n) => n !== undefined).map(Number);
        return ns.length ? (k === "minimum" ? Math.min(...ns) : Math.max(...ns)) : undefined;
      };
      const [min, max] = [bound("minimum"), bound("maximum")];
      if (min !== undefined || max !== undefined) {
        const minS = String(min ?? "…");
        const maxS = String(max ?? "…");
        body.push(
          isLocalized()
            ? fill(chrome().range, { min: minS, max: maxS })
            : `Range: \`${minS}\` to \`${maxS}\``
        );
      }
      if (prop.format) {
        body.push(
          isLocalized()
            ? `${chrome().formatLabel} \`${prop.format}\``
            : `Format: \`${prop.format}\``
        );
      }
      // Keep opening tag on its own line with nothing after `>` (avoids welded markup).
      const content = body.length ? `  ${body.join("\n\n  ")}` : isLocalized() ? "" : "   ";
      blocks.push(`<${tag} ${attrs.join(" ")}>\n${content}\n</${tag}>`);
      if (depth < 4) {
        if (prop.type === "object" || prop.properties) walk(prop, path, depth + 1);
        else if (prop.type === "array") {
          const items = deref(prop.items ?? {}, components);
          if (items.properties) walk(items, `${path}[]`, depth + 1);
        }
      }
    }
  };
  walk(schema, "", 0);
  if (!blocks.length) {
    return isLocalized() ? chrome().noNamedProperties : "_This schema does not declare named properties._";
  }
  return blocks.join("\n\n");
}

/**
 * True when a response schema describes an OPAQUE body — a scalar payload such as
 * `{type: "string", format: "binary"}` — rather than a JSON document with named properties.
 *
 * `schemaFields` walks `properties`, so it has nothing to list for one of these and would
 * fall through to its "does not declare named properties" line. An object (open or not), an
 * array and a discriminated union all stay on the normal path; only a scalar root is opaque.
 */
export function isOpaqueBody(schema: any, components: Record<string, any>): boolean {
  const root = deref(schema, components);
  if (!root || root.discriminator || root.properties || root.oneOf || root.anyOf) return false;
  return typeof root.type === "string" && root.type !== "object" && root.type !== "array";
}

/**
 * The `### Output` schema body for a 200 the model DOES publish.
 *
 * An opaque body renders as a single ResponseField named for the media type Router serves it
 * under, carrying the schema's own prose — the alternative is a page that reads as if Router
 * published nothing, which is the opposite of the served contract.
 */
export function outputSchemaFields(s: ModelSchema, docBase?: string): string {
  if (!isOpaqueBody(s.output, s.components)) return schemaFields(s.output, s.components, "response", docBase);
  const root = deref(s.output, s.components);
  const description = root.description
    ? mdxText(resolveProviderLinks(prose(String(root.description).trim()), docBase))
    : " ";
  const name = attr(s.outputMediaType ?? "application/json");
  return `<ResponseField name="${name}" type="${attr(typeLabel(s.output, s.components))}">\n  ${description}\n</ResponseField>`;
}

/**
 * The `## Examples` → `### Output` body for an opaque response.
 *
 * The published `example` for one of these is a placeholder for the bytes (`"(binary audio
 * bytes)"`), so rendering it inside a ```json fence would present a string literal as if it
 * were the response document. Say what the body is instead.
 */
export function opaqueOutputExample(s: ModelSchema): string {
  const root = deref(s.output, s.components);
  const mediaType = s.outputMediaType ?? "application/json";
  if (!isLocalized()) {
    const body =
      root.format === "binary"
        ? "Binary body: raw bytes rather than a JSON document"
        : `Non-JSON body: \`${typeLabel(s.output, s.components)}\` content rather than a JSON document`;
    return `${body}, returned as \`${mediaType}\`, so there is no JSON example to show. The response \`Content-Type\` and encoding follow the request, as the Output schema above describes.`;
  }
  const c = chrome();
  const lead =
    root.format === "binary"
      ? c.binaryBody
      : fill(c.nonJsonBody, { type: typeLabel(s.output, s.components) });
  return `${lead}, ${fill(c.opaqueExampleTail, { mediaType })}`;
}

// ---------------------------------------------------------------------------
// Serving providers
//
// A model Router serves through more than one provider publishes its legs on its
// own schema document (`x-comfy-router-alt-providers`), and each leg also has an
// alias model id of its own. Those alias ids used to render as standalone pages
// that documented nothing: the schema is the native model's, so the page said
// only that no authored input schema existed. The relationship belongs on the
// native model's page instead, which is where a reader is already standing when
// the question "can I route this somewhere else?" comes up.
// ---------------------------------------------------------------------------

/** One model on a page, with whatever alternate serving providers its document lists. */
type NativeLegs = { model: string; legs: AltProvider[] };

/** `a`, `a or b`, `a, b or c` (localized conjunction when rendering a locale page). */
const orList = (items: string[]) => {
  if (items.length < 2) return items.join("");
  const conj = isLocalized() ? chrome().orWord : "or";
  return `${items.slice(0, -1).join(", ")} ${conj} ${items.at(-1)}`;
};

function rejectedInput(r: RejectedInput): string {
  const code = (v: string) => `\`${v}\``;
  if (r.rule === "set") return code(r.field);
  if (r.rule === "equals") return r.values!.map((v) => code(`${r.field}: ${JSON.stringify(v)}`)).join(", ");
  const values = orList(r.values!.map(code));
  if (!isLocalized()) {
    const example = r.example === undefined ? "" : ` (e.g. ${code(JSON.stringify(r.example))})`;
    return `${code(r.field)} other than ${values}${example}`;
  }
  const c = chrome();
  const example =
    r.example === undefined
      ? ""
      : fill(c.rejectedEgParen, { example: code(JSON.stringify(r.example)) });
  return fill(c.rejectedOtherThan, { field: code(r.field), values }) + example;
}

/**
 * The indented sub-bullets under a leg row that carries `limits`. They are
 * indented so they read as details of that row: each column-0 `- **<Label>**`
 * line in this section is one serving provider. No price is printed here;
 * Router prices are published at router.comfy.org.
 */
export function legLimitLines(leg: AltProvider): string[] {
  const l = leg.limits;
  if (!l) return [];
  const label = providerLabel(leg.provider);
  const lines: string[] = [];
  const accepts: string[] = [];
  const formats = [...(l.resolutions ?? []), ...(l.audio ?? [])];
  if (formats.length) accepts.push(formats.join(", "));
  const loc = isLocalized();
  const c = loc ? chrome() : null;
  if (l.duration_seconds) {
    const { min, max, default: dflt } = l.duration_seconds;
    const range = min === max ? String(min) : `${min}–${max}`;
    if (!loc) {
      accepts.push(`${range} seconds${dflt === undefined ? "" : ` (default ${dflt})`}`);
    } else {
      const unit = c!.secondsUnit;
      const def = dflt === undefined ? "" : ` ${fill(c!.durationDefaultParen, { n: String(dflt) })}`;
      accepts.push(`${range} ${unit}${def}`);
    }
  }
  if (l.aspect_ratios) {
    accepts.push(
      loc ? `${c!.aspectRatioLabel} ${orList(l.aspect_ratios)}` : `aspect ratio ${orList(l.aspect_ratios)}`
    );
  }
  if (accepts.length) {
    lines.push(loc ? `${c!.limitsLabel}: ${accepts.join("; ")}` : `Limits: ${accepts.join("; ")}`);
  }
  if (l.rejected_inputs) {
    const how = l.rejected_with
      ? loc
        ? fill(c!.rejectedWith, { code: l.rejected_with })
        : `Rejected with \`${l.rejected_with}\``
      : loc
        ? c!.rejected
        : "Rejected";
    lines.push(`${how}: ${l.rejected_inputs.map(rejectedInput).join(", ")}`);
  }
  if (l.fallback) {
    const target = providerLabel(l.fallback.provider);
    if (!loc) {
      lines.push(
        l.fallback.default
          ? `Fallback: if ${label} fails, the request retries once on ${target} (the default provider).${l.fallback.opt_out ? ` Send \`${l.fallback.opt_out}\` to opt out.` : ""} Rejected inputs and BYOK requests don't fall back.`
          : `Fallback: if ${label} fails, the request is not retried on ${target}.`
      );
    } else if (l.fallback.default) {
      const optOut = l.fallback.opt_out ? fill(c!.fallbackOptOut, { opt_out: l.fallback.opt_out }) : "";
      lines.push(fill(c!.fallbackRetry, { label, target, optOut }));
    } else {
      lines.push(fill(c!.fallbackNoRetry, { label, target }));
    }
  }
  return lines.map((line) => `  - ${line}`);
}

const callExample = (model: string, provider?: string) =>
  `\`POST ${BASE_URL}${ROUTE}/${model}${provider ? `?model_provider=${provider}` : ""}\``;

/**
 * The `## Serving providers` block for a page, or `""` when none of the models on
 * it has a leg. Comfy comes first because it is the default: a call with no
 * `model_provider` is served by Router directly, and every row below it is the
 * same endpoint with that one query parameter added.
 */
export function servingProvidersSection(natives: NativeLegs[]): string {
  const withLegs = natives.filter((n) => n.legs.length > 0);
  if (!withLegs.length) return "";
  const rows = (n: NativeLegs) =>
    [
      `- **${isLocalized() ? chrome().comfyDefault : "Comfy"}** ${isLocalized() ? chrome().defaultParen : "(default)"}: ${callExample(n.model)}`,
      // A leg with no `model_id` is reachable only through `model_provider`, so
      // it gets no "as <id>": naming its held-back catalog id would publish it.
      ...n.legs.flatMap((leg) => [
        `- **${providerLabel(leg.provider)}**${
          leg.model_id
            ? isLocalized()
              ? fill(chrome().asAlias, { id: leg.model_id })
              : `, as \`${leg.model_id}\``
            : ""
        }: ${callExample(n.model, leg.provider)}`,
        ...(leg.limits ? legLimitLines(leg) : []),
      ]),
    ].join("\n");
  // A page that documents one model needs no header per model; a curated spec
  // covering several does, or the rows below it have no subject.
  const body =
    withLegs.length === 1 ? rows(withLegs[0]) : withLegs.map((n) => `**\`${n.model}\`**\n\n${rows(n)}`).join("\n\n");
  if (!isLocalized()) {
    return `## Serving providers

This model is served by Comfy Router directly unless the request names another provider. The providers below serve it too, on the same endpoint and with the same model ID, selected with the \`model_provider\` query parameter.

${body}

\`strict_mode\` defaults to false, so Router translates the native request body documented on this page into the provider's own schema and translates the response back. See ${ROUTING_PARAMS_LINK} in the API reference, and [Serving providers](${PROVIDERS_URL}) for every model routed this way.`;
  }
  const c = chrome();
  const routingParams = routingParamsLink();
  return `## ${c.servingProviders}

${c.servingIntro}

${body}

${fill(c.servingStrict, { routingParams, providersUrl: docsHref(PROVIDERS_URL) })}`;
}

// ---------------------------------------------------------------------------
// Page template
// ---------------------------------------------------------------------------

function sectionBlocks(v: Variant, spec: Spec) {
  const s = loadModelSchema(v.model);
  const example = v.example ?? spec.example;
  const specInput = v.input ?? spec.input;
  const specOutput = v.output ?? spec.output;
  const fields = (spec.fields ?? "").replace(/\s+/g, " ").trim();
  const checked = !!(v.provider_spec ?? spec.provider_spec);
  const notPublished = (() => {
    if (!isLocalized()) {
      return checked
        ? `_Fields follow ${possessive(spec.provider)} published API specification and are checked against it in CI. Router's own schema for this model is not published yet, so requests are forwarded to the provider unvalidated._`
        : `<Note>\nRouter has not published an authored input schema for this model yet: \`GET ${ROUTE}/${v.model}/openapi.json\` returns an open object with \`x-comfy-input-schema-authored: false\`. The fields below follow the provider's own API documentation and are not yet validated server side.\n</Note>`;
    }
    const c = chrome();
    if (checked) {
      return fill(c.notPublishedChecked, { possessive: possessive(spec.provider) });
    }
    return `<Note>\n${fill(c.notPublishedNote, { route: ROUTE, model: v.model })}\n</Note>`;
  })();
  // Curated provider fields replace an unauthored Router input schema.
  const published = s?.authored ? s : null;
  let input: string;
  const docBase = PROVIDER_DOC_BASE[providerOf(v.model)];
  if (published?.input) {
    const getPath = `GET ${ROUTE}/${v.model}/openapi.json`;
    const genNote = isLocalized()
      ? fill(chrome().generatedFromSchema, { getPath })
      : `Generated from the schema Router serves at \`${getPath}\`, the same document it validates a call against before the request reaches the provider.`;
    input = `${schemaFields(published.input, published.components, "param", docBase)}\n\n${genNote}`;
  } else if (specInput) {
    input = `${notPublished}\n\n${schemaFields(specInput, {}, "param", docBase)}`;
  } else {
    input = `${notPublished}\n\n${isLocalized() && fields ? prose(fields) : fields}`;
  }
  const inputExample = JSON.stringify(example, null, 2).replace(/"@file:([^"]+)"/g, '"<base64 of $1>"');
  let output: string;
  if (published?.output) {
    output = outputSchemaFields(published, docBase);
  } else if (specOutput) {
    const lead = isLocalized()
      ? fill(chrome().routerReturnsNative, {
          possessive: possessive(spec.provider),
          label: prose(spec.result.label),
          path: spec.result.path,
        })
      : `Router returns ${possessive(spec.provider)} native response unchanged. The ${spec.result.label} is at \`${spec.result.path}\`.`;
    output = `${lead}\n\n${schemaFields(specOutput, {}, "response", docBase)}`;
  } else {
    output = isLocalized()
      ? fill(chrome().routerReturnsNativeNoSchema, {
          possessive: possessive(spec.provider),
          label: prose(spec.result.label),
          path: spec.result.path,
        })
      : `Router returns ${possessive(spec.provider)} native output unchanged and does not publish an output schema for this model. The ${spec.result.label} is at \`${spec.result.path}\`; the example below is representative of the provider's response.`;
  }
  const outputExample = JSON.stringify(spec.result.example, null, 2);
  return { input, inputExample, output, outputExample };
}

/** Model ID, endpoint and the three snippets for one variant. */
function quickStart(v: Variant, spec: Spec): string {
  const example = v.example ?? spec.example;
  const files = fileInputs(example);
  const label = spec.result.label;
  const path = spec.result.path;
  const sync = codeGroup(pythonSnippet(v.model, example, files, path, label), typescriptSnippet(v.model, example, files, path, label), curlSnippet(v.model, example, files));
  const queued = codeGroup(pythonQueueSnippet(v.model, example, files, path, label), typescriptQueueSnippet(v.model, example, files, path, label), curlQueueSnippet(v.model, example, files));
  const queuedOnly = loadModelSchema(v.model)?.queuedOnly ?? false;
  if (!isLocalized()) {
    return `**Model ID:** \`${v.model}\`

**Endpoint:** \`POST ${endpointRoute(v.model, queuedOnly)}\`

${delivery(v.model, sync, queued, queuedOnly)}`;
  }
  return `${modelIdLine(v.model)}

${endpointLine(endpointRoute(v.model, queuedOnly))}

${delivery(v.model, sync, queued, queuedOnly)}`;
}

/** Schema + Examples for one variant. `html` headings keep them out of the TOC when rendered inside tabs. */
function sections(v: Variant, spec: Spec, html: boolean): string {
  const h2 = (t: string) => (html ? `<h2>${t}</h2>` : `## ${t}`);
  const h3 = (t: string) => (html ? `<h3>${t}</h3>` : `### ${t}`);
  const b = sectionBlocks(v, spec);
  const schemaH = isLocalized() ? chrome().schema : "Schema";
  const examplesH = isLocalized() ? chrome().examples : "Examples";
  const inputH = isLocalized() ? chrome().inputSection : "Input";
  const outputH = isLocalized() ? chrome().outputSection : "Output";
  const note = spec.result.note
    ? isLocalized()
      ? prose(spec.result.note)
      : spec.result.note
    : "";
  return `${h2(schemaH)}

${h3(inputH)}

${b.input}

${h3(outputH)}

${b.output}

${h2(examplesH)}

${h3(inputH)}

\`\`\`json
${b.inputExample}
\`\`\`

${h3(outputH)}

\`\`\`json
${b.outputExample}
\`\`\`${note ? `\n\n${note}` : ""}`;
}

function variantsShareSections(spec: Spec): boolean {
  const key = (v: Variant) => JSON.stringify([v.input ?? spec.input, v.output ?? spec.output, v.example ?? spec.example, loadModelSchema(v.model)]);
  return spec.variants.every((v) => key(v) === key(spec.variants[0]));
}

/**
 * Resolve a rollout notice snippet path for the active locale.
 * Prefer `/snippets/<lang>/comfy-router/...` when that file exists; otherwise
 * fall back to the English snippet (only when the English file is present).
 * A locale without a localized notice and without an English notice emits nothing.
 */
function noticeSnippetImport(
  englishRel: string,
  importName: string
): { imports: string; body: string; component: string } {
  const empty = { imports: "", body: "", component: importName };
  if (!existsSync(join(ROOT, englishRel))) return empty;
  const ctx = getLocaleCtx();
  let importPath = `/${englishRel}`;
  if (ctx && ctx.lang !== "en") {
    const localizedRel = englishRel.replace(/^snippets\//, `snippets/${ctx.lang}/`);
    // Fall back to English only when the localized file is absent on disk.
    if (existsSync(join(ROOT, localizedRel))) importPath = `/${localizedRel}`;
  }
  return {
    imports: `import ${importName} from "${importPath}";\n`,
    body: importName === "RouterPreviewNotice" ? `\n<${importName} />\n` : `<${importName} />\n\n`,
    component: importName,
  };
}

/**
 * The preview banner is rendered while `snippets/comfy-router/preview-notice.mdx`
 * exists, and disappears from every page the moment that file is deleted. The
 * notice is a rollout artifact ("Router is not GA, these routes answer 404"), so
 * tying it to the snippet's existence means retiring it is one `rm` plus a
 * regen, rather than an edit to this template and 100+ generated pages that must
 * land in the same commit. Localized pages pick `snippets/<lang>/...` when present.
 */
function previewNotice(): { imports: string; body: string } {
  return noticeSnippetImport(PREVIEW_NOTICE, "RouterPreviewNotice");
}

/**
 * As `previewNotice`: the queued-delivery rollout note at the top of every
 * "Queue and collect later" tab, rendered while its snippet exists and retired
 * with one `rm` plus a regen once the queue is on for everyone.
 */
function queueNotice(): { imports: string; body: string } {
  return noticeSnippetImport(QUEUE_NOTICE, "QueuedDeliveryNotice");
}

/**
 * Docs-local notices for individual models, keyed by Router model id and rendered
 * under the intro of that model's page (hand-written or derived). Use it for
 * upstream changes the mirrored `router-schemas/` documents do not carry, such as
 * a provider retiring a model; delete the entry and regen once it no longer applies.
 */
const XAI_IMAGE_QUALITY_RETIREMENT = "xAI retired `grok-imagine-image-quality` on Nov 2, 2026. Requests are now served by `grok-imagine-image-2.0` at low quality. See [xAI's migration notice](https://docs.x.ai/developers/migration/imagine-image-quality-nov-2).";
/**
 * Tencent retires the three Hunyuan 3D models on 2027-01-03 16:00 UTC, as their
 * router-schemas request descriptions state; the retired-model error names the
 * successor. Their pages render only request properties, so the notice lives here.
 */
const tencent3dRetirement = (model: string, successor: string, page?: string) =>
  page
    ? `Tencent retires \`${model}\` on January 3, 2027 at 16:00 UTC. From that time Comfy Router refuses every call to it. The successor is [${successor}](/${page}/code).`
    : `Tencent retires \`${model}\` on January 3, 2027 at 16:00 UTC. From that time Comfy Router refuses every call to it. The successor is ${successor}.`;
export const MODEL_NOTICES: Record<string, string> = {
  "xai/grok-imagine-image-pro": `xAI retired \`grok-imagine-image-pro\` on [May 15, 2026](https://docs.x.ai/developers/migration/may-15-retirement), and routed its requests to \`grok-imagine-image-quality\`. ${XAI_IMAGE_QUALITY_RETIREMENT}`,
  "xai/grok-imagine-image-quality": XAI_IMAGE_QUALITY_RETIREMENT,
  "tencent/hunyuan-3d-uv": tencent3dRetirement("tencent/hunyuan-3d-uv", "Hy 3D Uv 4.0", "development/comfy-router/models/tencent/hy-3d-uv-4-0"),
  "tencent/hunyuan-3d-smart-topology": tencent3dRetirement("tencent/hunyuan-3d-smart-topology", "Hy 3D Polygen Mesh 3.0", "development/comfy-router/models/tencent/hy-3d-polygen-mesh-3-0"),
  // The successor is Hy3D Texture 3.6, which has no Router page; hy-3d-3.6 accepts only
  // text or image inputs, not the 3d input texture editing needs.
  "tencent/hunyuan-3d-texture-edit": tencent3dRetirement("tencent/hunyuan-3d-texture-edit", "Hy3D Texture 3.6"),
};

/** The notices for every model a page documents, each once, as `<Warning>` blocks. */
export function modelNotices(models: string[]): string {
  return [...new Set(models.map((model) => MODEL_NOTICES[model]).filter(Boolean))]
    .map((notice) => `\n<Warning>\n${isLocalized() ? prose(notice) : notice}\n</Warning>\n`)
    .join("");
}

/**
 * Docs-local informational notes for individual models, keyed by Router model id and
 * rendered as `<Note>` under the intro. Each names the repo-relative page it links to;
 * a note whose page is not in this repo yet is skipped, so it appears on the first
 * regen after that page lands. Delete the entry and regen to remove it.
 */
export const MODEL_LINK_NOTES: Record<string, { page: string; body: string }[]> = {
  "kling/kling-4.0": [
    {
      page: "development/comfy-router/native-passthrough.mdx",
      body: "Kling 4.0 is also callable with Kling's own request and response bodies through Router's [native pass-through](/development/comfy-router/native-passthrough), enabled per workspace.",
    },
  ],
};

/** The link notes for every model a page documents whose linked page exists, each once, as `<Note>` blocks. */
export function modelLinkNotes(
  models: string[],
  exists: (rel: string) => boolean = (rel) => existsSync(join(ROOT, rel)),
): string {
  const notes = models.flatMap((model) => MODEL_LINK_NOTES[model] ?? []).filter((note) => exists(note.page));
  return [...new Set(notes.map((note) => note.body))]
    .map((body) => {
      const text = prose(body);
      return `\n<Note>\n${text}\n</Note>\n`;
    })
    .join("");
}

/** Curated page from a hand-written `code.yaml` (exported for locale render tests). */
export function renderPage(spec: Spec, dir: string): string {
  const both = spec.variants.length > 1;
  // The one-time setup a snippet cannot run without. Everything else that is
  // shared across models (idempotency, deadline, request IDs) lives on the
  // headers page the footer links to.
  const setupEn =
    "Create a key in [your Comfy workspace](https://platform.comfy.org/profile/api-keys?onboarding=router) and export it as `COMFY_API_KEY`. The Python and TypeScript snippets use the Comfy SDKs (`pip install comfy-sdk` and `npm install @comfyorg/sdk`); the cURL snippet is the same call over raw HTTP.";
  const setup = isLocalized() ? chrome().setupWithSnippets : setupEn;
  const quickStartH = isLocalized() ? chrome().quickStart : "Quick start";
  const pickShared = isLocalized()
    ? chrome().pickModelShared
    : "Pick the model you want to call. The models share one request and response shape, documented once below.";
  const pickDifferent = isLocalized()
    ? chrome().pickModelDifferent
    : "Pick the model you want to call. Everything below, from the snippets to the schema and examples, follows your choice.";
  // Every model this page documents, with the legs its own schema document
  // publishes. A spec with no aliased model renders no section at all.
  const serving = servingProvidersSection(spec.variants.map((v) => ({ model: v.model, legs: loadModelSchema(v.model)?.altProviders ?? [] })));
  const after = serving ? `\n\n${serving}` : "";
  // One modality line for the page, and only when every model on it publishes the
  // same pair: a multi-model page whose variants differ says nothing rather than
  // describing the first variant as if it were all of them.
  const lines = spec.variants.map((v) => {
    const s = loadModelSchema(v.model);
    return modalityLine(s?.inputModalities, s?.outputModalities);
  });
  const modalities = lines.every((l) => l === lines[0]) ? lines[0] : "";
  let body: string;
  if (!both) {
    body = `## ${quickStartH}\n\n${setup}\n\n${quickStart(spec.variants[0], spec)}${after}\n\n${sections(spec.variants[0], spec, false)}`;
  } else if (variantsShareSections(spec)) {
    // Only the snippets differ: one selector under Quick start, the shared schema and examples once below.
    body = `## ${quickStartH}\n\n${setup}\n\n${pickShared}\n\n<Tabs>\n${spec.variants.map((v) => `  <Tab title="${v.title}">\n${quickStart(v, spec)}\n  </Tab>`).join("\n")}\n</Tabs>${after}\n\n${sections(spec.variants[0], spec, false)}`;
  } else {
    // The models take different inputs: one selector switches the whole page, so
    // the serving providers follow the tabs rather than splitting them.
    body = `## ${quickStartH}\n\n${setup}\n\n${pickDifferent}\n\n<Tabs>\n${spec.variants.map((v) => `  <Tab title="${v.title}">\n${quickStart(v, spec)}\n\n${sections(v, spec, true)}\n  </Tab>`).join("\n")}\n</Tabs>${after}`;
  }
  const title = isLocalized()
    ? fill(chrome().titleUse, { name: spec.name })
    : `Use ${spec.name} with Comfy Router`;
  const description = isLocalized()
    ? prose(spec.description.replace(/\s+/g, " ").trim())
    : spec.description.replace(/\s+/g, " ").trim();
  const genComment = isLocalized()
    ? chrome().genCommentCurated
    : "{/* GENERATED FILE. Edit code.yaml in this directory and run `pnpm code-pages:gen`. */}";
  const introEn = spec.intro ?? `API Reference for ${spec.name}. ${spec.summary.replace(/\s+/g, " ").trim()}`;
  const intro = isLocalized()
    ? spec.intro
      ? prose(spec.intro)
      : prose(`API Reference for ${spec.name}. ${spec.summary.replace(/\s+/g, " ").trim()}`)
    : introEn;
  return `---
title: ${JSON.stringify(title)}
description: ${JSON.stringify(description)}
sidebarTitle: ${JSON.stringify(spec.name)}
---

${genComment}

${previewNotice().imports}${queueNotice().imports}import RouterCodeFooter from "${footerImportPath()}";

${intro}
${modalities ? `\n${modalities}\n` : ""}${previewNotice().body}${queuedOnlyNotice(spec.variants.map((v) => v.model).filter((model) => loadModelSchema(model)?.queuedOnly))}${modelNotices(spec.variants.map((v) => v.model))}${modelLinkNotes(spec.variants.map((v) => v.model))}
${body}

<RouterCodeFooter />
`;
}

// ---------------------------------------------------------------------------
// Derived pages
//
// Every model Router serves publishes its own OpenAPI document at
// `GET /v2/models/<provider>/<model>/openapi.json`, and the spec-sync bot commits
// each one under `router-schemas/`. A model with no hand-written `code.yaml` gets
// its page from that document alone, so the sidebar tracks the catalog instead of
// tracking who found time to write a spec.
//
// Document only the schemas and examples that are available. A missing request
// example produces setup guidance, not an empty executable request. Provider
// validation still applies when Router has no authored input schema.
// ---------------------------------------------------------------------------

/**
 * The published input example, when it is a JSON object we can render as a body.
 *
 * An authored model carries one and it is a REAL call: openapi.yml takes it from
 * that model's end-to-end smoke case, and routervalidate's
 * TestAuthoredModelsAreValidatedAgainstTheirOwnSchema runs it through the same
 * validator that guards live traffic, so it necessarily carries every required
 * field. Inlining it is what makes the quick start copy-pasteable rather than a
 * shape the reader has to assemble from the Input table below.
 *
 * Anything else -- absent, null, an empty object or a non-object -- cannot make
 * a runnable snippet. The page keeps the value as reference data and renders
 * request setup guidance instead of fabricating a body.
 */
function bodyExample(example: unknown): Record<string, unknown> | undefined {
  if (example === null || typeof example !== "object" || Array.isArray(example)) return undefined;
  const entries = Object.entries(example as Record<string, unknown>);
  return entries.length > 0 ? (example as Record<string, unknown>) : undefined;
}

function derivedSnippets(model: string, example?: unknown, queuedOnly = false): string {
  // Rendered through the same pyLiteral/tsLiteral helpers the curated snippets
  // use, so the three languages cannot drift from one another or
  // from the JSON in the Examples section -- the invariant stated at the top of
  // this file. Derived pages have no file inputs, so the FileInput list is empty.
  const body = bodyExample(example);
  if (!body) return "";
  const pyBody = Object.entries(body).map(([k, v]) => `            ${JSON.stringify(k)}: ${pyLiteral(v, 12, [], k)},`).join("\n");
  const tsBody = Object.entries(body).map(([k, v]) => `  ${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${tsLiteral(v, 2, [], k)},`).join("\n");
  const python = `${body.image_url === uploadedImage ? "import os\n" : ""}from comfy_sdk import Comfy

# Reads COMFY_API_KEY from the environment.
# The SDK automatically creates an idempotency key and reuses it for automatic retries.
with Comfy() as client:
    result = client.models.run(
        "${model}",
        {
${pyBody}
        },
    )

print(result)`;
  const typescript = `import { comfy } from "@comfyorg/sdk";

// Reads COMFY_API_KEY from the environment.
// The SDK automatically creates an idempotency key and reuses it for automatic retries.
const { data } = await comfy.models.run("${model}", {
${tsBody}
});

console.log(data);`;
  const sync = codeGroup(python, typescript, curlSnippet(model, body, []));
  const queued = codeGroup(pythonQueueSnippet(model, body, [], "", ""), typescriptQueueSnippet(model, body, [], "", ""), curlQueueSnippet(model, body, []));
  return delivery(model, sync, queued, queuedOnly);
}

// Adapt shared response fixtures for display only; never rewrite synced schemas.
// Provider ID/version rules: https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/inference
function responseExampleForModel(model: string, example: unknown): unknown {
  if (!example || typeof example !== "object" || Array.isArray(example)) return example;
  const provider = providerOf(model);
  if (!["anthropic", "vertexai", "byteplus", "luma", "luma_2", "xai"].includes(provider)) return example;
  const aliases: Record<string, string> = {
    // https://docs.x.ai/developers/models/grok-imagine-video-1.5-preview
    "xai/grok-imagine-video-1.5-preview": "grok-imagine-video-1.5",
    // https://docs.byteplus.com/en/docs/Byteplus_LAS/video_gen_enhanced
    "byteplus/dreamina-seedance-2-0-mini": "dreamina-seedance-2-0-mini-260615",
  };
  const id = aliases[model] ?? modelOf(model);
  const sample = { ...example } as Record<string, any>;
  const field = provider === "vertexai" ? "modelVersion" : "model";
  if (typeof sample[field] === "string") sample[field] = id;
  if (provider === "luma" && typeof sample.request?.model === "string") {
    sample.request = { ...sample.request, model: id };
  }
  return sample;
}

function tatamiUpload(): string {
  const instructions = prose("Save your texture as `brick.png` and install Requests with `python3 -m pip install requests`. Run this upload once, then run one example below in the same shell. Keep the signed URL in `COMFY_IMAGE_URL` private.");
  return `${instructions}

\`\`\`bash
COMFY_IMAGE_URL=$(python3 - <<'PYTHON'
import os
from pathlib import Path

import requests

path = Path("brick.png")
slot = requests.post(
    "${BASE_URL}/customers/storage",
    headers={"X-API-Key": os.environ["COMFY_API_KEY"]},
    json={
        "file_name": path.name,
        "size": path.stat().st_size,
        "content_type": "image/png",
        "write_once": True,
    },
    timeout=30,
)
slot.raise_for_status()
upload = slot.json()
with path.open("rb") as source:
    response = requests.put(
        upload["upload_url"], headers=upload["required_headers"], data=source, timeout=120
    )
    response.raise_for_status()
print(upload["download_url"])
PYTHON
) && export COMFY_IMAGE_URL
\`\`\`

`;
}

export function renderDerivedPage(model: string, s: ModelSchema): string {
  const provider = providerLabel(providerOf(model));
  const example = bodyExample(s.inputExample);
  const upload = model === "comfy-cloud/comfy-tatami-image-to-material" && typeof example?.image_url === "string";
  const requestExample = upload ? { ...example, image_url: uploadedImage } : example;
  const inputExample = upload ? { ...example, image_url: "<download_url>" } : s.inputExample;
  const loc = isLocalized();
  const c = loc ? chrome() : null;
  const setupOut = (() => {
    if (!loc) {
      return `Create a key in [your Comfy workspace](https://platform.comfy.org/profile/api-keys?onboarding=router) and export it as \`COMFY_API_KEY\`. ${
        requestExample
          ? `The Python and TypeScript snippets use the Comfy SDKs (\`pip install comfy-sdk\` and \`npm install @comfyorg/sdk\`); the cURL snippet is the same call over raw HTTP.`
          : `For Python, run \`pip install comfy-sdk\`. For TypeScript, run \`npm install @comfyorg/sdk\`. cURL uses raw HTTP.`
      }`;
    }
    // setupKeyExport is the key sentence alone; never split setupWithSnippets on
    // ASCII "." (ja/zh end with 。 and would keep the snippet clause then duplicate).
    if (requestExample) return c!.setupWithSnippets;
    return `${c!.setupKeyExport} ${c!.setupNoExampleClients}`;
  })();
  const docBase = PROVIDER_DOC_BASE[providerOf(model)];
  const apiDocs = PROVIDER_API_DOCS[providerOf(model)];
  const providerDocs = (() => {
    if (!loc) {
      return apiDocs
        ? `[${possessive(provider)} own API reference](${apiDocs})`
        : `${possessive(provider)} own API documentation`;
    }
    return apiDocs
      ? fill(c!.providerDocsLinked, { possessive: possessive(provider), url: apiDocs })
      : fill(c!.providerDocsFallback, { possessive: possessive(provider) });
  })();
  const input = s.authored && s.input
    ? (() => {
        const getPath = `GET ${ROUTE}/${model}/openapi.json`;
        const genNote = loc
          ? fill(c!.generatedFromSchema, { getPath })
          : `Generated from the schema Router serves at \`${getPath}\`, the same document it validates a call against before the request reaches the provider.`;
        return `${schemaFields(s.input, s.components, "param", docBase)}\n\n${genNote}`;
      })()
    : `<Note>\n${
        loc
          ? fill(c!.noAuthoredInputNote, { route: ROUTE, model, provider, providerDocs })
          : `Router has not published an authored input schema for this model yet: \`GET ${ROUTE}/${model}/openapi.json\` returns an open object with \`x-comfy-input-schema-authored: false\`. Router forwards the body to ${provider} unchanged, so ${providerDocs} is authoritative for the request fields, and Router does not perform model-specific input validation. Provider validation still applies.`
      }\n</Note>`;
  // The placeholder is for a 200 that carries no schema at all. A 200 whose schema Router
  // keyed under a non-JSON media type IS published, and used to land here because the loader
  // only ever looked under `application/json`.
  const output = s.output
    ? outputSchemaFields(s, docBase)
    : loc
      ? c!.noOutputSchema
      : `Router does not publish an output schema for this model.`;
  const outputExample = responseExampleForModel(model, s.outputExample);
  const outputExampleBlock = isOpaqueBody(s.output, s.components)
    ? opaqueOutputExample(s)
    : `\`\`\`json\n${JSON.stringify(outputExample, null, 2)}\n\`\`\``;
  const examplesH = loc ? c!.examples : "Examples";
  const inputH = loc ? c!.inputSection : "Input";
  const outputH = loc ? c!.outputSection : "Output";
  const examples = s.inputExample !== undefined || s.outputExample !== undefined
    ? `\n\n## ${examplesH}\n${s.inputExample !== undefined ? `\n### ${inputH}\n\n\`\`\`json\n${JSON.stringify(inputExample, null, 2)}\n\`\`\`\n` : ""}${s.outputExample !== undefined ? `\n### ${outputH}\n\n${outputExampleBlock}\n` : ""}`
    : "";
  // Say WHY there is no snippet, not just that there isn't one. A model whose
  // input schema is unauthored has no documented fields on this page either, so
  // "build the body from the input documentation below" points the reader at a
  // section that only forwards them to the provider; name that provider instead.
  const queuedOnly = s.queuedOnly ?? false;
  const sendWith = (() => {
    if (!loc) {
      return queuedOnly
        ? `[queued delivery](/development/comfy-router/queue)`
        : `the [Router quickstart](/development/comfy-router/quickstart)`;
    }
    if (queuedOnly) {
      return markdownLink(c!.queuedDeliveryLinkText, "/development/comfy-router/queue");
    }
    return fill(c!.sendWithQuickstart, {
      text: c!.routerQuickstartLinkText,
      href: docsHref("/development/comfy-router/quickstart"),
    });
  })();
  const noExample = s.authored
    ? loc
      ? fill(c!.noExampleAuthored, { sendWith })
      : `This model has no runnable request example. Build the body from the input documentation below, then use it with ${sendWith}.`
    : loc
      ? fill(c!.noExampleUnauthored, { provider, providerDocs, sendWith })
      : `Router has not published an authored input schema for this model, so there is no request example to generate a snippet from. Router forwards the body to ${provider} unchanged: build it from ${providerDocs}, then send it with ${sendWith}.`;
  const requestSetup = requestExample ? derivedSnippets(model, requestExample, queuedOnly) : `<Note>\n${noExample}\n</Note>`;
  const serving = servingProvidersSection([{ model, legs: s.altProviders ?? [] }]);
  const title = modelTitle(model);
  const modalities = modalityLine(s.inputModalities, s.outputModalities);
  const pageTitle = loc ? fill(c!.titleUse, { name: title }) : `Use ${title} with Comfy Router`;
  const pageDesc = loc
    ? fill(c!.descriptionDerived, { model })
    : `Call ${model} through Comfy Router: endpoint, request shape and the response Router returns.`;
  const genComment = loc
    ? fill(c!.genCommentDerived, { schemaRel: `${model}.json` })
    : `{/* GENERATED FILE. Generated from router-schemas/${model}.json by \`pnpm code-pages:gen\`. */}`;
  const intro = loc
    ? fill(c!.introDerived, { model, provider })
    : `API Reference for \`${model}\`, served by Comfy Router from ${provider}.`;
  const sectionTitle = requestExample
    ? loc
      ? c!.quickStart
      : "Quick start"
    : loc
      ? c!.requestSetup
      : "Request setup";
  const idLine = loc ? modelIdLine(model) : `**Model ID:** \`${model}\``;
  const epLine = loc
    ? endpointLine(endpointRoute(model, queuedOnly))
    : `**Endpoint:** \`POST ${endpointRoute(model, queuedOnly)}\``;
  const schemaH = loc ? c!.schema : "Schema";
  return `---
title: ${JSON.stringify(pageTitle)}
description: ${JSON.stringify(pageDesc)}
sidebarTitle: ${JSON.stringify(title)}
---

${genComment}

${previewNotice().imports}${queueNotice().imports}import RouterCodeFooter from "${footerImportPath()}";

${intro}
${modalities ? `\n${modalities}\n` : ""}${previewNotice().body}${queuedOnlyNotice(queuedOnly ? [model] : [], requestExample !== undefined)}${modelNotices([model])}${modelLinkNotes([model])}
## ${sectionTitle}

${setupOut}

${idLine}

${epLine}

${upload ? tatamiUpload() : ""}${requestSetup}${serving ? `\n\n${serving}` : ""}

## ${schemaH}

### ${inputH}

${input}

### ${outputH}

${output}${examples}

<RouterCodeFooter />
`;
}

// ---------------------------------------------------------------------------
// Catalog landing page
//
// `/development/comfy-router/models` is where a reader lands expecting to browse
// the catalog (the API guide lives at `/development/comfy-router/api`), so this
// page lists every model page, grouped by provider like the sidebar.
// ---------------------------------------------------------------------------

/** One row of the catalog index: a model page and the modalities its document publishes. */
export type IndexPage = { model: string; page: string; title: string; input?: string[]; output?: string[] };

/** A table cell holds one line of inline markdown, so a literal `|` must not end it early. */
const cellText = (v: string) => v.replace(/\|/g, "\\|");

/**
 * The `## Find by output` jump list: one accordion per output modality, in
 * {@link OUTPUT_ORDER}, listing every model whose output includes it. A model
 * returning `["video", "audio"]` is under both. Empty when no model publishes an
 * output list yet, so a catalog synced before the extension renders no section.
 */
function findByOutput(pages: IndexPage[]): string {
  const sorted = [...pages].sort((a, b) => a.page.localeCompare(b.page));
  const known = new Set(pages.flatMap((p) => p.output ?? []));
  const order = [...OUTPUT_ORDER, ...[...known].filter((m) => !OUTPUT_ORDER.includes(m)).sort()];
  const groups = order
    .map((modality) => ({ modality, list: sorted.filter((p) => p.output?.includes(modality)) }))
    .filter((g) => g.list.length > 0)
    .map(({ modality, list }) => {
      const href = (page: string) => (isLocalized() ? docsHref(`/${page}`) : `/${page}`);
      return `<Accordion title="${attr(modalityLabel(modality))} (${list.length})">\n\n${list.map((p) => `- [${p.title}](${href(p.page)}): \`${p.model}\``).join("\n")}\n\n</Accordion>`;
    });
  if (!groups.length) return "";
  const heading = isLocalized() ? chrome().findByOutput : "Find by output";
  return `## ${heading}\n\n<AccordionGroup>\n${groups.join("\n")}\n</AccordionGroup>`;
}

/**
 * The catalog size line at the top of the index. The total counts unique model
 * IDs, so an assistant summarising the page reads the real catalog size rather
 * than adding up accordion headers. The per-output counts match the
 * `## Find by output` accordions, where a model with several outputs sits under
 * each, so that sum can exceed the total; the line says so whenever one does.
 */
export function catalogSummary(pages: IndexPage[]): string {
  const total = new Set(pages.map((p) => p.model)).size;
  const noun = total === 1 ? "model" : "models";
  const known = new Set(pages.flatMap((p) => p.output ?? []));
  const order = [...OUTPUT_ORDER, ...[...known].filter((m) => !OUTPUT_ORDER.includes(m)).sort()];
  const counts = order
    .map((modality) => ({ modality, n: new Set(pages.filter((p) => p.output?.includes(modality)).map((p) => p.model)).size }))
    .filter((c) => c.n > 0);
  let line = `Comfy Router serves ${total} ${noun}, ${total === 1 ? "listed" : "all listed"} on this page.`;
  if (!counts.length) return isLocalized() ? fill(chrome().catalogTotal, { total: String(total) }) : line;
  const overlap = pages.some((p) => new Set(p.output ?? []).size > 1);
  const unknown = new Set(pages.filter((p) => !p.output?.length).map((p) => p.model)).size;
  if (isLocalized()) {
    const c = chrome();
    const breakdown = counts.map(({ modality, n }) => `${modalityWord(modality)} (${n})`).join(", ");
    return [
      fill(c.catalogTotal, { total: String(total) }),
      fill(c.catalogOutputs, { counts: breakdown }),
      overlap && c.catalogOverlap,
      unknown && fill(c.catalogUnknown, { unknown: String(unknown) }),
    ].filter(Boolean).join(" ");
  }
  const label = (m: string) => {
    const l = MODALITY_LABEL[m] ?? m.charAt(0).toUpperCase() + m.slice(1);
    return l === l.toUpperCase() ? l : l.toLowerCase();
  };
  line += ` By output: ${counts.map((c) => `${c.n} ${label(c.modality)}`).join(", ")}.`;
  if (overlap) line += " A model with more than one output, such as video with audio, counts once in the total and once under each of its outputs.";
  if (unknown) line += ` ${unknown} ${unknown === 1 ? "model publishes" : "models publish"} no output modality and ${unknown === 1 ? "is" : "are"} not counted by output.`;
  return line;
}

export function renderModelsIndex(pages: IndexPage[], hasProviders: boolean): string {
  const byProvider = new Map<string, IndexPage[]>();
  for (const p of pages) {
    const label = providerLabel(providerOf(p.model));
    const list = byProvider.get(label) ?? [];
    list.push(p);
    byProvider.set(label, list);
  }
  const loc = isLocalized();
  const c = loc ? chrome() : null;
  const pageHref = (page: string) => (loc ? docsHref(`/${page}`) : `/${page}`);
  const header = loc
    ? `| ${c!.tableModel} | ${c!.tableId} | ${c!.tableInput} | ${c!.tableOutput} |`
    : `| Model | ID | Input | Output |`;
  const sections = [...byProvider.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, list]) => {
      const rows = [...list]
        .sort((a, b) => a.page.localeCompare(b.page))
        .map((p) => `| [${cellText(p.title)}](${pageHref(p.page)}) | \`${p.model}\` | ${cellText(modalityCell(p.input, "input"))} | ${cellText(modalityCell(p.output, "output"))} |`)
        .join("\n");
      return `## ${label}\n\n${header}\n| --- | --- | --- | --- |\n${rows}`;
    })
    .join("\n\n");
  const jump = findByOutput(pages);
  if (!loc) {
    return `---
title: "Comfy Router models"
sidebarTitle: "All models"
description: "Every model available through Comfy Router, grouped by provider, with the input and output modality of each."
---

{/* GENERATED FILE. Generated from the Router catalog by \`pnpm code-pages:gen\`. */}

${catalogSummary(pages)}

Every model below is served by the same route, \`POST /v2/models/{provider}/{model}\`, with the model's own JSON body. Each page shows a working request in Python, TypeScript, and cURL. For discovery, schemas, errors, retries, and billing, see [Using the Comfy Router API](/development/comfy-router/api).
${hasProviders ? `\nSome of these models can also be served by an aggregator on the same route and the same model ID. [Serving providers](${PROVIDERS_URL}) lists which provider covers which model, and how to select one.\n` : ""}
${jump ? `${jump}\n\n` : ""}${sections}
`;
  }
  const intro = fill(c!.modelsIntro, {
    apiLinkText: c!.modelsApiLinkText,
    apiHref: docsHref("/development/comfy-router/api"),
  });
  const providersBlurb = hasProviders
    ? `\n${fill(c!.modelsProvidersBlurb, {
        providersLink: markdownLink(c!.servingProviders, PROVIDERS_URL),
      })}\n`
    : "";
  return `---
title: ${JSON.stringify(c!.modelsTitle)}
sidebarTitle: ${JSON.stringify(c!.modelsSidebar)}
description: ${JSON.stringify(c!.modelsDescription)}
---

${c!.modelsGenComment}

${catalogSummary(pages)}

${intro}
${providersBlurb}
${jump ? `${jump}\n\n` : ""}${sections}
`;
}

// ---------------------------------------------------------------------------
// Serving-provider index
//
// The counterpart to the catalog index: the catalog answers "which models are
// there", this answers "which provider can serve one". It exists only while some
// model publishes a leg, so a catalog with no alternate routing gains no page
// and no sidebar entry.
// ---------------------------------------------------------------------------

/** A native model covered by an alternate provider, resolved to the page that documents it. */
type Coverage = { provider: string; model: string; aliasId: string; page: string; title: string; limited?: boolean };

/**
 * Resolve the declared alt-provider relationship to Providers-index rows.
 *
 * Every relation is validated whether or not its native model has a page in this
 * repository: a provider that two documents alias differently is a spec bug worth
 * reporting even while the model it serves is still undocumented, so the duplicate
 * check runs BEFORE the page lookup. Only the ROW is conditional, because a row
 * whose link would 404 is worse than a row that is not there.
 *
 * Keyed on provider + native model, not on the alias id: a native document's own
 * `x-comfy-router-alt-providers` entry is canonical, so a later alias document
 * naming a different alias id for the same leg is a cross-document conflict to
 * report, not a second row for the same leg.
 */
export function providerRelationRows(
  legsByModel: Map<string, AltProvider[]>,
  aliasDocs: { model: string; aliasOf: string; provider: string }[],
  pageByModel: Map<string, { page: string; title: string }>
): { rows: Coverage[]; problems: string[] } {
  const rows: Coverage[] = [];
  const problems: string[] = [];
  const seen = new Map<string, string>();
  const add = (provider: string, model: string, aliasId: string, limited = false) => {
    const key = `${provider}\u0000${model}`;
    const known = seen.get(key);
    if (known !== undefined) {
      if (known === "" && aliasId !== "") {
        // The native document names this leg by provider alone because its own id
        // is held back, yet an alias document for that id was published anyway.
        problems.push(`${model}: provider \`${provider}\` is listed without a model id on the native document, but \`${aliasId}\` publishes an alias document for it; a held-back leg id must publish no document`);
        return;
      }
      if (known !== aliasId) problems.push(`${model}: provider \`${provider}\` is aliased as both \`${known}\` and \`${aliasId}\`; the native model's alt-providers list is canonical`);
      return;
    }
    seen.set(key, aliasId);
    const target = pageByModel.get(model);
    // A leg pointing at a model with no page of its own has nothing to link.
    if (!target) return;
    rows.push({ provider, model, aliasId, page: target.page, title: target.title, ...(limited ? { limited } : {}) });
  };
  // The native documents first: their lists win when the two sides disagree.
  // Only a native document carries `limits`, so only its rows can be marked narrower.
  for (const [model, legs] of legsByModel) for (const leg of legs) add(leg.provider, model, leg.model_id ?? "", leg.limits !== undefined);
  // Then every alias document, including the ones that kept a page of their own
  // because the model they alias is not documented here yet.
  for (const a of aliasDocs) add(a.provider, a.aliasOf, a.model);
  return { rows, problems };
}

/**
 * Group the legs by serving provider, in the order the page renders them:
 * providers by label, and each provider's models by the page they link to.
 */
export function providerCoverage(rows: Coverage[]): { label: string; rows: Coverage[] }[] {
  const byProvider = new Map<string, Coverage[]>();
  for (const row of rows) {
    const label = providerLabel(row.provider);
    const list = byProvider.get(label) ?? [];
    list.push(row);
    byProvider.set(label, list);
  }
  return [...byProvider.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, list]) => ({ label, rows: [...list].sort((a, b) => a.page.localeCompare(b.page) || a.aliasId.localeCompare(b.aliasId)) }));
}

/** Build a compact provider-by-model matrix for the Providers page. */
function providerMatrixTable(rows: Coverage[]): string {
  const models = new Map<string, { page: string; title: string }>();
  for (const row of rows) models.set(row.model, { page: row.page, title: row.title });
  const modelsInOrder = [...models.entries()].sort(([, a], [, b]) => a.title.localeCompare(b.title));
  const providers = providerCoverage(rows);
  const cell = (providerRows: Coverage[], model: string) => {
    const row = providerRows.find((r) => r.model === model);
    return !row ? "-" : row.limited ? "✓*" : "✓";
  };
  const loc = isLocalized();
  const c = loc ? chrome() : null;
  const pageHref = (page: string) => (loc ? docsHref(`/${page}`) : `/${page}`);
  const header = [
    loc ? c!.providerMatrixHeader : "Model / provider",
    loc ? c!.providerComfyDefault : "**Comfy (default)**",
    ...providers.map((provider) => `**${provider.label}**`),
  ].join(" | ");
  const divider = ["---", "---", ...providers.map(() => "---")].join(" | ");
  const lines = [`| ${header} |`, `| ${divider} |`];
  for (const [model, page] of modelsInOrder) {
    lines.push(`| [${page.title}](${pageHref(page.page)}) | ✓ | ${providers.map((provider) => cell(provider.rows, model)).join(" | ")} |`);
  }
  return lines.join("\n");
}

/**
 * The Providers page.
 *
 * Comfy comes first and is described rather than enumerated: it serves the whole
 * catalog, and the catalog index one link away is already that list. Reprinting
 * every model here would double a 200-row page and put two copies of it in the
 * repo to drift apart.
 */
export function renderProvidersPage(rows: Coverage[]): string {
  if (!isLocalized()) {
    return `---
title: "Comfy Router serving providers"
sidebarTitle: "Serving providers"
description: "See which providers can serve each Comfy Router model and how to select an alternate provider."
---

{/* GENERATED FILE. Generated from the Router catalog by \`pnpm code-pages:gen\`. */}

<div className="router-provider-coverage-marker" />

Every model uses \`POST /v2/models/{provider}/{model}\`. Comfy is the default provider. For models with alternate coverage, \`model_provider\` selects another provider without changing the model ID or request body. See ${ROUTING_PARAMS_LINK} in the API reference.

## Provider coverage

${providerMatrixTable(rows)}
${rows.some((row) => row.limited) ? `\n\\* This provider serves the model with narrower limits than the default; see the model page.\n` : ""}
\`strict_mode=false\` (the default) translates the native request and response for the selected provider. Fields that cannot be translated are listed in the \`X-Comfy-Router-Dropped-Params\` response header.
`;
  }
  const c = chrome();
  const routingParams = routingParamsLink();
  const intro = fill(c.providersIntro, { routingParams });
  const limited = rows.some((row) => row.limited)
    ? `\n\\* ${c.providersLimitedNote}\n`
    : "";
  return `---
title: ${JSON.stringify(c.providersTitle)}
sidebarTitle: ${JSON.stringify(c.providersSidebar)}
description: ${JSON.stringify(c.providersDescription)}
---

${c.providersGenComment}

<div className="router-provider-coverage-marker" />

${intro}

## ${c.providerCoverage}

${providerMatrixTable(rows)}
${limited}
${c.providersStrict}
`;
}

// ---------------------------------------------------------------------------
// Sidebar
//
// `docs.json` carries the nav for four locales; only `en` lists these pages, and
// the zh/ja/ko trees are maintained by the i18n sync. With one page per catalog
// model a flat list is unreadable, so the Models group holds one sub-group per
// provider, behind the generated catalog landing page and a collapsed
// "All Models" group.
// ---------------------------------------------------------------------------

type NavGroup = { group: string; pages: (string | NavGroup)[] };

export function modelsNav(pages: { model: string; page: string }[], hasProviders = false): NavGroup {
  const byProvider = new Map<string, string[]>();
  for (const { model, page } of pages) {
    const label = providerLabel(providerOf(model));
    const list = byProvider.get(label) ?? [];
    list.push(page);
    byProvider.set(label, list);
  }
  return {
    group: "Models",
    pages: [
      MODELS_DIR,
      PRICING_PAGE,
      // Beside the catalog index, not inside a provider sub-group: it is the
      // pricing and coverage indexes are separate from model pages.
      ...(hasProviders ? [PROVIDERS_PAGE] : []),
      {
        group: "All Models",
        pages: [...byProvider.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([group, list]) => ({ group, pages: [...list].sort((a, b) => a.localeCompare(b)) })),
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Redirects for retired pages
//
// A model that leaves the catalog loses its page (`--prune`), but the URL that
// page answered on is already in the wild: search results, chat logs, the
// Router changelog. Mintlify has no "gone" state, so without a `docs.json`
// redirect the retired URL is a 404, and the repo's redirect check fails any PR
// that deletes a page without one. The generator owns these pages, so it owns
// their redirects too: every pruned page gets one, pointing at the catalog
// landing page, and a page that comes BACK loses its redirect again, or Mintlify
// would serve the redirect instead of the page. Redirects the generator did not
// write (hand-maintained ones, or one someone wrote for a pruned page with a
// better destination) pass through untouched.
// ---------------------------------------------------------------------------

type Redirect = { source: string; destination: string; [key: string]: unknown };

/** `development/comfy-router/models/kling/kling-v1/code` -> `/development/comfy-router/models/kling/kling-v1/code`. */
const pageUrl = (page: string) => `/${page.replace(/^\//, "")}`;

/**
 * A pruned page, and where its URL should answer instead.
 *
 * A bare string keeps the original destination, the catalog landing page: that is
 * the best a retired model can offer, because the thing the page documented is
 * gone. An alt-provider alias page is the other case. The model is still live and
 * still callable, it is just documented on its native model's page now, so its URL
 * redirects THERE rather than dropping the reader on the index to search again.
 */
type PrunedPage = string | { page: string; destination: string };

/**
 * Settle the redirects for the model pages: drop any that would shadow a live
 * page, add one for every pruned page that lacks one, keep everything else.
 */
export function modelPageRedirects(existing: Redirect[], live: Iterable<string>, pruned: Iterable<PrunedPage>): Redirect[] {
  const liveUrls = new Set([...live].map(pageUrl));
  const kept = existing.filter((r) => !liveUrls.has(r.source));
  const have = new Set(kept.map((r) => r.source));
  // An alias's own destination wins over the generic catalog fallback for the
  // same URL, independent of scan order: the alias is the more specific
  // answer, and a catalog-first entry must not shadow it.
  const bySource = new Map<string, string>();
  for (const entry of pruned) {
    const { page, destination } = typeof entry === "string" ? { page: entry, destination: MODELS_INDEX_URL } : entry;
    const source = pageUrl(page);
    const current = bySource.get(source);
    if (current === undefined || (current === MODELS_INDEX_URL && destination !== MODELS_INDEX_URL)) {
      bySource.set(source, destination);
    }
  }
  const added = [...bySource.keys()]
    .filter((source) => !have.has(source) && !liveUrls.has(source))
    .sort()
    .map((source) => ({ source, destination: bySource.get(source)! }));
  return [...kept, ...added];
}

/**
 * Replace the `Models` group on the `Comfy Router` tab in the `en` nav and settle
 * the model-page redirects (see `modelPageRedirects`). Returns the new file text.
 */
export function renderDocsJson(nav: NavGroup, pages: { live: Iterable<string>; pruned: Iterable<PrunedPage> }): string {
  const raw = readFileSync(join(ROOT, DOCS_JSON), "utf8");
  const doc = JSON.parse(raw);
  const pruned = [...pages.pruned];
  const live = new Set(pages.live);
  doc.redirects = modelPageRedirects(Array.isArray(doc.redirects) ? doc.redirects : [], live, pruned);
  const retired = pruned.map((entry) => typeof entry === "string" ? entry : entry.page).filter((page) => !live.has(page));
  for (const { language, tabs } of doc.navigation.languages) {
    if (language === "en" || !retired.length) continue;
    const remove = new Set(retired.map((page) => `${language}/${page}`));
    function keepPage(page: string | NavGroup): boolean {
      if (typeof page === "string") return !remove.has(page);
      page.pages = page.pages.filter(keepPage);
      return page.pages.length > 0;
    }
    for (const tab of tabs ?? []) {
      for (const group of tab.pages ?? []) {
        if (group.pages?.includes(`${language}/${MODELS_DIR}`)) group.pages = group.pages.filter(keepPage);
      }
    }
  }
  const en = doc.navigation?.languages?.find((l: any) => l.language === "en");
  if (!en) throw new Error(`${DOCS_JSON}: no \`en\` language in navigation.languages`);
  const routerTab = en.tabs?.find((t: { tab?: string }) => t.tab === "Comfy Router");
  if (!routerTab) throw new Error(`${DOCS_JSON}: no \`Comfy Router\` tab in the en nav`);
  const at = routerTab.pages.findIndex((p: unknown) => typeof p === "object" && p !== null && (p as NavGroup).group === "Models");
  if (at === -1) throw new Error(`${DOCS_JSON}: no \`Models\` group on the \`Comfy Router\` tab`);
  routerTab.pages[at] = nav;
  return `${JSON.stringify(doc, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// Validation of emitted snippets (syntax only; nothing is executed or billed)
// ---------------------------------------------------------------------------

function validate(page: string, rel: string): string[] {
  const problems: string[] = [];
  const tmp = mkdtempSync(join(tmpdir(), "code-pages-"));
  try {
    const fences = [...page.matchAll(/```(python|typescript|bash)[^\n]*\n([\s\S]*?)```/g)];
    fences.forEach((m, i) => {
      const [, lang, code] = m;
      const ext = lang === "python" ? "py" : lang === "typescript" ? "ts" : "sh";
      const file = join(tmp, `s${i}.${ext}`);
      writeFileSync(file, code);
      const cmd =
        lang === "python"
          ? ["python3", "-m", "py_compile", file]
          : lang === "typescript"
            ? ["bun", "build", "--target=node", "--no-bundle", file, "--outfile", `${file}.out.js`]
            : ["bash", "-n", file];
      const r = Bun.spawnSync(cmd, { stderr: "pipe", stdout: "pipe" });
      if (r.exitCode !== 0) problems.push(`${rel}: ${lang} snippet #${i + 1} failed syntax check:\n${r.stderr.toString()}`);
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return problems;
}

// ---------------------------------------------------------------------------

/** Inject translationSourceHash / translationFrom / translationBlockHashes into frontmatter. */
export function withTranslationMeta(localizedMdx: string, englishMdx: string, enRel: string): string {
  const meta = translationMeta(englishMdx, enRel);
  // Keep the template's title and other page fields ahead of translation metadata.
  const end = localizedMdx.indexOf("\n---\n", 4);
  if (!localizedMdx.startsWith("---\n") || end < 0) {
    throw new Error(`Missing generated frontmatter for ${enRel}`);
  }
  return `${localizedMdx.slice(0, end)}\n${meta}${localizedMdx.slice(end)}`;
}

// The script half. Guarded so the helpers above can be imported by
// `gen-code-pages.test.ts` without regenerating every page as a side effect.
if (import.meta.main) {
  await runCodePagesCli();
}

async function runCodePagesCli() {
  const cacheOnly = process.argv.includes("--check-cache");
  const check = cacheOnly || process.argv.includes("--check");
  const doValidate = process.argv.includes("--validate");
  const prune = process.argv.includes("--prune");
  const repairCache = process.argv.includes("--fill-translations");
  const fillTranslations = !check && (repairCache || process.argv.includes("--fill-missing"));
  const force = process.argv.includes("--force");
  const dryRun = process.argv.includes("--dry-run");
  const langs = parseLangArg(process.argv);
  const only = parseOnlyArg(process.argv);
  const runEnglish = langs.includes("en");
  const localeLangs = langs.filter((l) => l !== "en");

  type Page = IndexPage & { text: string; out: string; render: () => string; models: string[] };

  const pages: Page[] = [];
  const covered = new Set<string>();
  let problems: string[] = [];
  /**
   * Every model id to the page that documents it, curated variants included. An
   * alias redirect and a Providers row both need the page a NATIVE model is
   * documented on, and for a curated spec that is the spec's directory, not
   * `pageDir(model)` — `vertexai/gemini-3-pro-image` is documented at
   * `models/google/nano-banana-pro/code`, a URL its model id does not spell.
   */
  const pageByModel = new Map<string, { page: string; title: string }>();

  // ---- curated pages: one hand-written code.yaml, one page, one or more models
  const specGlob = new Bun.Glob(SPEC_GLOB);
  let specCount = 0;
  for (const specPath of specGlob.scanSync({ cwd: ROOT })) {
    specCount++;
    let spec: Spec;
    try {
      spec = Bun.YAML.parse(readFileSync(join(ROOT, specPath), "utf8")) as Spec;
    } catch (e) {
      problems.push(`${specPath}: cannot parse YAML: ${(e as Error).message}`);
      continue;
    }
    for (const key of ["name", "provider", "description", "summary", "variants", "example", "result"] as const) {
      if (spec[key] === undefined) problems.push(`${specPath}: missing required key \`${key}\``);
    }
    if (problems.some((m) => m.startsWith(specPath))) continue;
    const dir = dirname(specPath);
    const render = () => renderPage(spec, dir);
    let text: string;
    try {
      // A malformed `result.path`, or a router-schemas document we cannot read, must not abandon the
      // remaining specs half written; report it against this spec and carry on, as YAML errors do.
      text = render();
    } catch (e) {
      problems.push(`${specPath}: cannot render: ${(e as Error).message}`);
      continue;
    }
    for (const v of spec.variants) {
      covered.add(v.model);
      pageByModel.set(v.model, { page: `${dir}/code`, title: v.title ?? spec.name });
    }
    // The index row is the page's first model, so its modalities are that model's.
    // renderPage above already loaded this document, so it cannot throw here.
    const first = loadModelSchema(spec.variants[0].model);
    pages.push({
      model: spec.variants[0].model,
      models: spec.variants.map((v) => v.model),
      page: `${dir}/code`,
      title: spec.name,
      input: first?.inputModalities,
      output: first?.outputModalities,
      text,
      out: join(ROOT, dir, "code.mdx"),
      render,
    });
  }
  if (specCount === 0) {
    console.error(`no specs matched ${SPEC_GLOB}`);
    process.exit(1);
  }

  // ---- derived pages: one per synced router schema with no curated spec
  const schemaGlob = new Bun.Glob(SCHEMA_GLOB);
  const claimed = new Map<string, string>(pages.map((p) => [p.page, "a code.yaml spec"]));
  /** Alias documents, decided once every native page is known (see below). */
  const aliasDocs: { rel: string; model: string; schema: ModelSchema; aliasOf: string; provider: string }[] = [];
  /** The alias documents that keep no page of their own: a redirect to the native page instead. */
  const aliases: { model: string; aliasOf: string; provider: string }[] = [];
  /** Native model id -> the alternate serving providers its document publishes. */
  const legsByModel = new Map<string, AltProvider[]>();
  for (const rel of [...schemaGlob.scanSync({ cwd: ROOT })].sort()) {
    const model = rel.slice("router-schemas/".length).replace(/\.json$/, "");
    // A model a code.yaml already covers is loaded here only for its relationships;
    // its page is rendered by the curated loop, which reports its own load errors.
    let schema: ModelSchema | null;
    try {
      schema = loadModelSchema(model);
    } catch (e) {
      if (!covered.has(model)) problems.push(`${rel}: ${(e as Error).message}`);
      continue;
    }
    if (!schema) {
      if (!covered.has(model)) problems.push(`${rel}: model id does not match its path (expected router-schemas/<provider>/<model>.json)`);
      continue;
    }
    if (schema.alias) {
      if (covered.has(model)) {
        // Both cannot be true, and guessing which one wins would either delete a
        // hand-written page or leave the alias page the ticket exists to retire.
        problems.push(
          `${rel}: published as an alt-provider alias of \`${schema.alias.aliasOf}\`, but a code.yaml spec still documents it as a model of its own; drop it from that spec's variants`
        );
        continue;
      }
      aliasDocs.push({ rel, model, schema, aliasOf: schema.alias.aliasOf, provider: schema.alias.provider });
      continue;
    }
    if (schema.altProviders?.length) legsByModel.set(model, schema.altProviders);
    if (covered.has(model)) continue;
    const dir = pageDir(model);
    const owner = claimed.get(`${dir}/code`);
    if (owner) {
      // Two model ids that differ only in punctuation would silently overwrite one another.
      problems.push(`${rel}: page directory ${dir} is already claimed by ${owner}`);
      continue;
    }
    claimed.set(`${dir}/code`, rel);
    pageByModel.set(model, { page: `${dir}/code`, title: modelTitle(model) });
    const render = () => renderDerivedPage(model, schema!);
    pages.push({
      model,
      models: [model],
      page: `${dir}/code`,
      title: modelTitle(model),
      input: schema.inputModalities,
      output: schema.outputModalities,
      text: render(),
      out: join(ROOT, dir, "code.mdx"),
      render,
    });
  }

  // ---- alias documents, now that every native page is known
  //
  // An alias is retired only when the model it points at is documented HERE. If the
  // native model has no page (its own schema has not synced yet, say), retiring the
  // alias would delete the only page a live, callable model has, which is the very
  // failure the alias documents were published to fix. Keep the page in that case
  // and let a later sync, carrying the native document, retire it.
  for (const a of aliasDocs) {
    if (pageByModel.has(a.aliasOf)) {
      aliases.push({ model: a.model, aliasOf: a.aliasOf, provider: a.provider });
      continue;
    }
    const dir = pageDir(a.model);
    const owner = claimed.get(`${dir}/code`);
    if (owner) {
      problems.push(`${a.rel}: page directory ${dir} is already claimed by ${owner}`);
      continue;
    }
    console.warn(`${a.rel}: alias of \`${a.aliasOf}\`, which has no page here; keeping its own page until that model is documented`);
    claimed.set(`${dir}/code`, a.rel);
    pageByModel.set(a.model, { page: `${dir}/code`, title: modelTitle(a.model) });
    const render = () => renderDerivedPage(a.model, a.schema);
    pages.push({
      model: a.model,
      models: [a.model],
      page: `${dir}/code`,
      title: modelTitle(a.model),
      input: a.schema.inputModalities,
      output: a.schema.outputModalities,
      text: render(),
      out: join(ROOT, dir, "code.mdx"),
      render,
    });
  }

  // ---- the alt-provider relationship, resolved to pages
  //
  // Both directions are read from the alias documents rather than only from the
  // native ones: an alias names its own native target, so a Providers row exists
  // for a leg even if the native document's `x-comfy-router-alt-providers` has not
  // caught up, and the native page's section still comes from the native document.
  const { rows: coverage, problems: relationProblems } = providerRelationRows(legsByModel, aliasDocs, pageByModel);
  problems.push(...relationProblems);

  // ---- the serving-provider index, written only while some model has a leg
  const providersOut = join(ROOT, `${PROVIDERS_PAGE}.mdx`);
  const providersText = coverage.length ? renderProvidersPage(coverage) : null;
  const indexText = renderModelsIndex(pages, providersText !== null);

  // ---- write or check
  const stale: string[] = [];
  const missing: string[] = [];
  const { modelOnly, writeModels, writeProviders } = partitionOnlyArg(only);
  const selectedPages = pages.filter((p) => pageMatchesOnly(p.page, p.models, modelOnly));

  // English catalog landing / providers / docs.json only when generating English.
  // `--dry-run` must not write or delete English pages, indexes, or docs.json.
  if (runEnglish) {
    for (const p of selectedPages) {
      if (doValidate) problems.push(...validate(p.text, relative(ROOT, p.out)));
      if (check) {
        if (!existsSync(p.out)) missing.push(relative(ROOT, p.out));
        else if (readFileSync(p.out, "utf8") !== p.text) stale.push(relative(ROOT, p.out));
      } else if (dryRun) {
        console.log(`  would write ${relative(ROOT, p.out)}`);
      } else {
        mkdirSync(dirname(p.out), { recursive: true });
        writeFileSync(p.out, p.text);
      }
    }

    // ---- catalog landing page
    //
    // A model with no published modality renders `—` in the index. That is a
    // warning, not a failure: the sync that first carries the extensions can land
    // after this generator does, and a document may predate them.
    // Honor explicit catalog selections (`--only models.mdx`) even when no model
    // pages are selected; keep broad pruning / sidebar updates on full runs only.
    if (check && !only) {
      const unknown = pages.filter((p) => !p.input || !p.output).map((p) => p.model);
      if (unknown.length) {
        console.warn(`warning: ${unknown.length} model(s) publish no x-comfy-router-input/output-modalities, shown as \u2014 in ${MODELS_DIR}.mdx:\n  ${unknown.join("\n  ")}`);
      }
    }
    if (writeModels) {
      const indexOut = join(ROOT, `${MODELS_DIR}.mdx`);
      if (check) {
        if (!existsSync(indexOut)) missing.push(relative(ROOT, indexOut));
        else if (readFileSync(indexOut, "utf8") !== indexText) stale.push(relative(ROOT, indexOut));
      } else if (dryRun) {
        console.log(`  would write ${relative(ROOT, indexOut)}`);
      } else {
        writeFileSync(indexOut, indexText);
      }
    }
    if (writeProviders && providersText !== null) {
      if (check) {
        if (!existsSync(providersOut)) missing.push(relative(ROOT, providersOut));
        else if (readFileSync(providersOut, "utf8") !== providersText) stale.push(relative(ROOT, providersOut));
      } else if (dryRun) {
        console.log(`  would write ${relative(ROOT, providersOut)}`);
      } else {
        mkdirSync(dirname(providersOut), { recursive: true });
        writeFileSync(providersOut, providersText);
      }
    }

    // A model that leaves the catalog leaves its schema and, without this, its page:
    // a dead page still in the sidebar, documenting a model that now answers 404.
    // An alt-provider alias page leaves the same way, but its URL redirects to the
    // native model's page: that model is still live, just documented elsewhere now.
    const wanted = new Set(pages.map((p) => p.out));
    const aliasDestination = new Map<string, string>();
    for (const a of aliases) {
      // `aliases` holds only the ones whose native model has a page; the loop above
      // kept the rest, so this lookup cannot miss.
      aliasDestination.set(`${pageDir(a.model)}/code`, pageUrl(pageByModel.get(a.aliasOf)!.page));
    }
    const pruned: PrunedPage[] = [];
    if (!only) {
      const orphans = [...new Bun.Glob(`${MODELS_DIR}/*/*/code.mdx`).scanSync({ cwd: ROOT })]
        .filter((rel) => !wanted.has(join(ROOT, rel)))
        .sort();
      for (const rel of orphans) {
        const page = rel.replace(/\.mdx$/, "");
        const destination = aliasDestination.get(page);
        if (prune && !check && !dryRun) {
          rmSync(join(ROOT, dirname(rel)), { recursive: true, force: true });
          pruned.push(destination ? { page, destination } : page);
          console.log(`pruned ${rel} (redirect for ${pageUrl(page)} to ${destination ?? MODELS_INDEX_URL} kept in ${DOCS_JSON})`);
        } else if (prune && dryRun) {
          console.log(`  would prune ${rel}`);
        } else {
          problems.push(
            destination
              ? `${rel}: now an alt-provider alias of another model, documented on that model's page (rerun with --prune to delete it and redirect ${pageUrl(page)} to ${destination})`
              : `${rel}: no code.yaml spec and no router-schemas document (rerun with --prune to delete it)`
          );
        }
      }
      // The Providers page follows the same rule: it exists only while some model has
      // a leg, so a catalog that loses the last one loses the page and keeps the URL.
      if (providersText === null && existsSync(providersOut)) {
        if (prune && !check && !dryRun) {
          rmSync(providersOut, { force: true });
          pruned.push(PROVIDERS_PAGE);
          console.log(`pruned ${relative(ROOT, providersOut)} (redirect for ${PROVIDERS_URL} kept in ${DOCS_JSON})`);
        } else if (prune && dryRun) {
          console.log(`  would prune ${relative(ROOT, providersOut)}`);
        } else {
          problems.push(`${relative(ROOT, providersOut)}: no model publishes an alternate serving provider (rerun with --prune to delete it)`);
        }
      }

      // ---- sidebar
      let docsJson: string;
      try {
        docsJson = renderDocsJson(modelsNav(pages.map(({ model, page }) => ({ model, page })), providersText !== null), {
          live: [...pages.map((p) => p.page), PRICING_PAGE, ...(providersText !== null ? [PROVIDERS_PAGE] : [])],
          pruned,
        });
      } catch (e) {
        problems.push((e as Error).message);
        docsJson = readFileSync(join(ROOT, DOCS_JSON), "utf8");
      }
      if (check) {
        if (docsJson !== readFileSync(join(ROOT, DOCS_JSON), "utf8")) stale.push(DOCS_JSON);
      } else if (dryRun) {
        if (docsJson !== readFileSync(join(ROOT, DOCS_JSON), "utf8")) {
          console.log(`  would write ${DOCS_JSON}`);
        }
      } else if (docsJson !== readFileSync(join(ROOT, DOCS_JSON), "utf8")) {
        writeFileSync(join(ROOT, DOCS_JSON), docsJson);
        console.log(`wrote ${DOCS_JSON}`);
      }
    }
  }

  // ---- localized code pages (chrome dictionary + prose cache; never touch docs.json)
  // Freshness = byte-identical rendered content (chrome + prose cache + template).
  // translationSourceHash is still written for other scripts, but is not the only signal.
  // Offline updates report cache gaps without making API calls.
  // --check fails on any content difference or missing page/cache. --dry-run never fills.
  const translateProse =
    fillTranslations && !dryRun
      ? async (english: string, lang: string) => {
          const { translateProseString } = await import("../i18n/translate-i18n.ts");
          return translateProseString(english, lang);
        }
      : null;

  // Full run (!only) always writes catalog. With --only/--paths, only when the
  // filter explicitly names the catalog indexes (see partitionOnlyArg).
  const writeCatalog = writeModels || writeProviders;
  const skippedMissingCache: string[] = [];

  for (const lang of localeLangs) {
    const targets = selectedPages;
    let wrote = 0;
    let upToDate = 0;
    let skipped = 0;

    if (fillTranslations && translateProse && !dryRun) {
      const fillCtx = createLocaleCtx(lang, { fillMode: repairCache ? true : "missing" });
      for (const p of targets) {
        withLocaleCtx(fillCtx, () => p.render());
      }
      if (writeCatalog) {
        withLocaleCtx(fillCtx, () => {
          if (writeModels) renderModelsIndex(pages, providersText !== null);
          if (writeProviders && providersText !== null) renderProvidersPage(coverage);
        });
      }
      if (fillCtx.pending.size) {
        const { filled, warnings, failures } = await fillProseCache(
          lang,
          fillCtx.pending,
          translateProse
        );
        console.log(`[${lang}] filled ${filled} prose cache entr${filled === 1 ? "y" : "ies"}`);
        for (const w of warnings) console.warn(w);
        if (failures.length) {
          problems.push(
            `[${lang}] ${failures.length} prose string(s) failed and were left uncached (fill continued)`
          );
        }
      }
    }

    const ctx = createLocaleCtx(lang, { fillMode: false });

    const emitExpected = (
      enRel: string,
      englishMdx: string,
      localizedRaw: string
    ): "wrote" | "up-to-date" | "stale" | "missing" => {
      if (cacheOnly) return "up-to-date";
      const text = withTranslationMeta(localizedRaw, englishMdx, enRel);
      const out = join(ROOT, localePagePath(enRel, lang));
      if (doValidate) problems.push(...validate(text, relative(ROOT, out)));
      if (check) {
        if (!existsSync(out)) {
          missing.push(relative(ROOT, out));
          return "missing";
        }
        if (readFileSync(out, "utf8") !== text) {
          stale.push(relative(ROOT, out));
          return "stale";
        }
        return "up-to-date";
      }
      if (dryRun) {
        const needs = force || localePageContentStale(out, text);
        console.log(`  would ${needs ? "write" : "skip (up-to-date)"} ${relative(ROOT, out)}`);
        return needs ? "wrote" : "up-to-date";
      }
      if (!force && !localePageContentStale(out, text)) return "up-to-date";
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, text);
      return "wrote";
    };

    // A requested fill must report any gaps left after retries.
    const softMissingCache = !check && (!fillTranslations || dryRun);

    const handleMissingCache = (label: string, pageHint?: string) => {
      if (!softMissingCache) {
        problems.push(
          `${label}: missing prose cache (run pnpm translate:router --lang ${lang}${pageHint ? ` --paths ${pageHint}` : ""})`
        );
        return;
      }
      console.warn(
        `skip ${label}: missing prose cache (run pnpm translate:router --lang ${lang}${pageHint ? ` --paths ${pageHint}` : ""})`
      );
      skippedMissingCache.push(label);
      skipped++;
    };

    for (const p of targets) {
      let localized: string;
      try {
        localized = withLocaleCtx(ctx, () => p.render());
      } catch (e) {
        if (e instanceof MissingProseCacheError) {
          handleMissingCache(
            `${lang}/${p.page}.mdx`,
            p.page.replace(/^development\/comfy-router\/models\//, "").replace(/\/code$/, "")
          );
          continue;
        }
        problems.push(`${lang}/${p.page}.mdx: ${(e as Error).message}`);
        continue;
      }
      const result = emitExpected(`${p.page}.mdx`, p.text, localized);
      if (result === "wrote") wrote++;
      else if (result === "up-to-date") upToDate++;
    }

    if (writeModels) {
      try {
        const indexLoc = withLocaleCtx(ctx, () => renderModelsIndex(pages, providersText !== null));
        const result = emitExpected(`${MODELS_DIR}.mdx`, indexText, indexLoc);
        if (result === "wrote") wrote++;
        else if (result === "up-to-date") upToDate++;
      } catch (e) {
        if (e instanceof MissingProseCacheError) {
          handleMissingCache(`${lang}/${MODELS_DIR}.mdx`);
        } else {
          problems.push(`${lang}/${MODELS_DIR}.mdx: ${(e as Error).message}`);
        }
      }
    }
    if (writeProviders && providersText !== null) {
      try {
        const provLoc = withLocaleCtx(ctx, () => renderProvidersPage(coverage));
        const result = emitExpected(`${PROVIDERS_PAGE}.mdx`, providersText, provLoc);
        if (result === "wrote") wrote++;
        else if (result === "up-to-date") upToDate++;
      } catch (e) {
        if (e instanceof MissingProseCacheError) {
          handleMissingCache(`${lang}/${PROVIDERS_PAGE}.mdx`);
        } else {
          problems.push(`${lang}/${PROVIDERS_PAGE}.mdx: ${(e as Error).message}`);
        }
      }
    }

    if (dryRun) {
      console.log(`[${lang}] dry-run: ${wrote} to write, ${upToDate} up-to-date`);
      continue;
    }
    if (!check && upToDate) {
      console.log(`[${lang}] ${upToDate} page(s) up-to-date`);
    }

    // Locale orphans: warn (or prune with --prune). Do not delete by default.
    if (!only && !cacheOnly) {
      const wantedLocale = new Set(pages.map((p) => join(ROOT, localePagePath(`${p.page}.mdx`, lang))));
      const localeOrphans = [
        ...new Bun.Glob(`${lang}/${MODELS_DIR}/*/*/code.mdx`).scanSync({ cwd: ROOT }),
      ]
        .filter((rel) => !wantedLocale.has(join(ROOT, rel)))
        .sort();
      if (localeOrphans.length) {
        if (prune && !check) {
          for (const rel of localeOrphans) {
            rmSync(join(ROOT, dirname(rel)), { recursive: true, force: true });
            console.log(`pruned ${rel}`);
          }
        } else if (check) {
          for (const rel of localeOrphans) {
            problems.push(
              `${rel}: no matching English model page (rerun with --prune --lang ${lang} to delete it)`
            );
          }
        } else {
          console.warn(
            `[${lang}] ${localeOrphans.length} orphan locale page(s) (English model left the catalog); pass --prune to delete:\n  ${localeOrphans.join("\n  ")}`
          );
        }
      }
    }

    if (check) {
      console.log(`[${lang}] ${targets.length} code page(s) checked${writeCatalog ? " (+ catalog)" : ""}`);
    } else {
      console.log(
        `[${lang}] wrote ${wrote} page(s)${skipped ? `, skipped ${skipped} (missing prose cache)` : ""}`
      );
    }
  }

  if (skippedMissingCache.length) {
    console.warn(
      `\nSkipped ${skippedMissingCache.length} page(s)/locale(s) for missing prose cache:\n  ${skippedMissingCache.join("\n  ")}\n` +
        `Fill with: pnpm translate:router --lang <loc> --paths <...>`
    );
  }

  const regenerate = runEnglish ? "pnpm code-pages:gen" : "pnpm translate:router";
  if (missing.length) {
    console.error(
      `missing generated pages (run \`${regenerate}\`) \u2014 a model Router serves has no page:\n  ${missing.join("\n  ")}`
    );
  }
  if (stale.length) {
    console.error(`stale generated pages (run \`${regenerate}\`):\n  ${stale.join("\n  ")}`);
  }
  if (problems.length) console.error(problems.join("\n"));
  if (missing.length || stale.length || problems.length) process.exit(1);
  const derivedCount = pages.length - specCount;
  if (runEnglish) {
    if (check) console.log(`${only ? selectedPages.length : pages.length} code page(s) fresh (${specCount} curated, ${derivedCount} derived)`);
    else if (!only) console.log(`wrote ${pages.length} code page(s) (${specCount} curated, ${derivedCount} derived)`);
    else console.log(`wrote ${selectedPages.length} English code page(s) (--only)`);
  }
}
