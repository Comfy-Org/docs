#!/usr/bin/env bun
/**
 * Dedicated Router i18n flow: render localized model code pages + catalog indexes
 * from the shared generator template, a chrome dictionary, and a prose cache.
 *
 * Never commits. Network only with `--fill-translations`.
 *
 * Usage:
 *   bun .github/scripts/i18n/translate-router.ts
 *   bun .github/scripts/i18n/translate-router.ts --lang es,de,ru
 *   bun .github/scripts/i18n/translate-router.ts --dry-run
 *   bun .github/scripts/i18n/translate-router.ts --check
 *   bun .github/scripts/i18n/translate-router.ts --force
 *   bun .github/scripts/i18n/translate-router.ts --paths development/comfy-router/models/hi3d/embroidery/code.mdx
 *   bun .github/scripts/i18n/translate-router.ts --lang es --fill-translations --paths hi3d/embroidery,google/gemini
 *
 * Owned paths (not the generic LLM translator):
 *   - development/comfy-router/models/<provider>/<model>/code.mdx
 *   - development/comfy-router/models.mdx
 *   - development/comfy-router/providers.mdx
 *
 * Upstream-verbatim Router guides stay on `translate-i18n.ts`.
 * Router snippets under snippets/comfy-router/ stay on the generic snippet phase.
 */
import { join } from "node:path";
import { translationLocaleCodes } from "./code-page-chrome.ts";

const GEN = join(import.meta.dir, "../snippets/gen-code-pages.ts");

function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(name);
}

/** Map translate-router flags onto gen-code-pages argv (never includes `en`). */
export function forwardArgv(argv: string[]): string[] {
  const out: string[] = [];
  if (!argv.includes("--lang")) {
    out.push("--lang", translationLocaleCodes().join(","));
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--paths") {
      out.push("--only", argv[++i] ?? "");
      continue;
    }
    if (a === "--no-commit") continue;
    out.push(a);
  }
  const langIdx = out.indexOf("--lang");
  if (langIdx !== -1 && out[langIdx + 1]) {
    const raw = out[langIdx + 1]!;
    if (raw === "all") {
      out[langIdx + 1] = translationLocaleCodes().join(",");
    } else {
      out[langIdx + 1] = raw
        .split(",")
        .map((s) => s.trim())
        .filter((c) => c && c !== "en")
        .join(",");
    }
  }
  return out;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  if (hasFlag(argv, "--help") || hasFlag(argv, "-h")) {
    console.log(`Router i18n flow (chrome + prose cache)

  --lang <csv>           locales (default: all in translation-config.json)
  --dry-run              list targets; no writes; no network
  --check-cache          verify offline rendering without comparing files
  --check                offline freshness; exit 1 if stale/missing
  --force                rewrite even when on-disk text matches
  --paths <csv>          limit to English paths / model ids
  --fill-translations    fill missing prose-cache entries via translate API
  --no-commit            ignored (this flow never commits)

Owned: models/**/code.mdx, models.mdx, providers.mdx
Not owned: Router guide pages + snippets/comfy-router/* (generic translator)
`);
    return;
  }

  const forwarded = forwardArgv(argv);

  console.log(
    `translate-router → code-pages --lang ${forwarded[forwarded.indexOf("--lang") + 1]}` +
      `${hasFlag(argv, "--dry-run") ? " --dry-run" : ""}` +
      `${hasFlag(argv, "--check-cache") ? " --check-cache" : ""}` +
      `${hasFlag(argv, "--check") ? " --check" : ""}` +
      `${hasFlag(argv, "--fill-translations") ? " --fill-translations" : ""}`
  );

  const proc = Bun.spawn(["bun", GEN, ...forwarded], {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    env: process.env,
  });
  const code = await proc.exited;
  process.exit(code);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
