#!/usr/bin/env bun
/**
 * Dedicated Router i18n flow: render localized model code pages + catalog indexes
 * from the shared generator template, a chrome dictionary, and a prose cache.
 *
 * Never commits. Translates missing prose on updates unless --offline is set.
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
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { syncTab } from "./sync-docs-json.mjs";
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
    if (["--no-commit", "--offline", "--no-sync-docs-json"].includes(a)) continue;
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
  const offline = argv.some((arg) => ["--offline", "--dry-run", "--check", "--check-cache"].includes(arg));
  if (offline) return out.filter((arg) => arg !== "--fill-translations" && arg !== "--fill-missing");
  if (!out.includes("--fill-translations") && !out.includes("--fill-missing")) out.push("--fill-missing");
  return out;
}

type Group = { group: string; pages: (string | Group)[] };
type Language = { language: string; tabs: { pages?: (string | Group)[] }[] };

/** Mirror only the generated models group, preserving localized group labels. */
export function syncRouterNav(raw: string, codes: string[]): string {
  const doc = JSON.parse(raw);
  const languages: Language[] = doc.navigation.languages;
  const findGroup = (code: string) => {
    const index = `${code === "en" ? "" : code + "/"}development/comfy-router/models`;
    const group = languages.find((l) => l.language === code)?.tabs
      .flatMap((tab) => tab.pages ?? [])
      .find((row): row is Group => typeof row === "object" && row.pages?.includes(index));
    if (!group) throw new Error(`Missing Router models navigation for ${code}`);
    return group;
  };
  const en = findGroup("en");
  let changed = false;
  for (const code of codes) {
    const group = findGroup(code);
    const { pages } = syncTab(en, group, { code, dir: code }, translationLocaleCodes());
    if (JSON.stringify(group.pages) !== JSON.stringify(pages)) {
      group.pages = pages;
      changed = true;
    }
  }
  return changed ? JSON.stringify(doc, null, 2) + "\n" : raw;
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
  --offline              use cached prose only, skipping missing pages
  --fill-translations    also retry suspicious cached translations
  --no-sync-docs-json    leave model navigation unchanged
  --no-commit            ignored (this flow never commits)

Owned: models/**/code.mdx, models.mdx, providers.mdx
Not owned: Router guide pages + snippets/comfy-router/* (generic translator)
`);
    return;
  }

  const forwarded = forwardArgv(argv);
  const langs = forwarded[forwarded.indexOf("--lang") + 1]!;
  const filling = forwarded.includes("--fill-missing") || forwarded.includes("--fill-translations");

  console.log(
    `translate-router → code-pages --lang ${langs}` +
      `${hasFlag(argv, "--dry-run") ? " --dry-run" : ""}` +
      `${hasFlag(argv, "--check-cache") ? " --check-cache" : ""}` +
      `${hasFlag(argv, "--check") ? " --check" : ""}` +
      `${filling ? " (auto-fill)" : ""}`
  );

  const proc = Bun.spawn(["bun", GEN, ...forwarded], {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    env: process.env,
  });
  const code = await proc.exited;
  if (code === 0 && filling && !forwarded.includes("--only") && !argv.includes("--no-sync-docs-json")) {
    const path = join(import.meta.dir, "../../../docs.json");
    const raw = readFileSync(path, "utf8");
    const updated = syncRouterNav(raw, langs.split(","));
    if (updated !== raw) {
      writeFileSync(path, updated);
      console.log("Updated Router model navigation in docs.json");
    }
  }
  process.exit(code);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
