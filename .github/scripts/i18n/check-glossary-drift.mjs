#!/usr/bin/env node
/**
 * Glossary drift check (advisory): flags a locale that still renders one concept
 * two ways.
 *
 * The translation pipeline keeps terminology stable only for *future* runs
 * (`glossary/overrides/<lang>.json` is injected into the prompt). Nothing
 * inspects the pages that are already on disk, and the structural gates
 * (structure-parity, anchors, links, nav-alignment) do not read wording at all —
 * so a page can read "标头" where its neighbours read "请求头", or "Endpoint"
 * where the rest of the German tree says "Endpunkt", with every check green.
 *
 * Third glossary layer, hand-maintained, tooling-only:
 *
 *   glossary/drift/<lang>.json   { "variants": { "<non-standard form>": "<preferred form(s)>" } }
 *
 * Kept in its own file on purpose: `glossary/frontend/*.json` is a machine
 * mirror (rebuilt by sync-glossary.mjs) and `glossary/overrides/*.json` holds
 * the prompt terms — a `variants` table living beside those would be rewritten
 * or conflict with content PRs that touch the same file.
 *
 * Advisory by default: exit 0 even when hits are found. `--strict` makes it
 * blocking, for the day the table has proven itself. One `::warning` per hit
 * (capped) so GitHub shows them inline on the PR; `--markdown` prints a table
 * for $GITHUB_STEP_SUMMARY.
 *
 * Usage:
 *   node check-glossary-drift.mjs                        # localized files changed vs origin/main
 *   node check-glossary-drift.mjs --base=<sha>           # ... vs an explicit base
 *   node check-glossary-drift.mjs --all                  # every localized file (slow, for audits)
 *   node check-glossary-drift.mjs --lang=zh,de           # one or more locales
 *   node check-glossary-drift.mjs --strict --markdown    # fail on hits, emit a summary table
 */

import { readFileSync, readdirSync, existsSync, writeFileSync } from "fs";
import { execSync } from "child_process";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { loadI18nConfig, REPO_ROOT } from "./i18n-config.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DRIFT_DIR = join(SCRIPT_DIR, "glossary", "drift");

const MAX_ANNOTATIONS = 30;

/**
 * Load one locale's variant table. Missing/unreadable file = no opinion.
 * @param {string} langCode
 * @param {string} [dir]
 * @returns {Map<string, string>} non-standard form (lowercased) → preferred form(s)
 */
export function loadDriftTable(langCode, dir = DRIFT_DIR) {
  const path = join(dir, `${langCode}.json`);
  if (!existsSync(path)) return new Map();
  let raw;
  try {
    raw = JSON.parse(readFileSync(path, "utf-8"));
  } catch (err) {
    throw new Error(`${path}: invalid JSON (${err.message})`);
  }
  const out = new Map();
  for (const [variant, preferred] of Object.entries(raw.variants ?? {})) {
    if (typeof variant === "string" && variant.trim() && typeof preferred === "string") {
      out.set(variant.toLowerCase(), preferred);
    }
  }
  return out;
}

/**
 * Mask the non-prose spans of a document — fenced code blocks, inline code,
 * JSX tags (`<ResponseField name="openrouter_metadata.endpoints">` is an API
 * field name and must stay English) and markdown link targets — while keeping
 * the line count so reported line numbers still point at the real file.
 * @param {string} text
 * @returns {string}
 */
export function stripCode(text) {
  let inFence = false;
  return text
    .split("\n")
    .map((line) => {
      if (line.trimStart().startsWith("```")) {
        inFence = !inFence;
        return "";
      }
      if (inFence) return "";
      const masked = line
        .replace(/<[^>\n]*>/g, (tag) => " ".repeat(tag.length))
        .replace(/\]\([^)\n]*\)/g, (link) => `](${" ".repeat(Math.max(0, link.length - 3))})`);
      return masked.split("`").map((seg, i) => (i % 2 === 0 ? seg : "")).join("");
    })
    .join("\n");
}

/**
 * Find every variant occurrence in one file.
 * @param {string} text file contents
 * @param {Map<string,string>} table from loadDriftTable
 * @returns {{line: number, variant: string, preferred: string, context: string}[]}
 */
export function findDrift(text, table) {
  if (table.size === 0) return [];
  const hits = [];
  const lines = stripCode(text).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const lower = lines[i].toLowerCase();
    for (const [variant, preferred] of table) {
      let from = 0;
      while (true) {
        const at = lower.indexOf(variant, from);
        if (at === -1) break;
        hits.push({
          line: i + 1,
          variant: lines[i].slice(at, at + variant.length),
          preferred,
          context: lines[i].trim().slice(0, 200),
        });
        from = at + variant.length;
      }
    }
  }
  return hits;
}

/** @returns {string[]} localized md(x) files changed against `base`, or the whole tree with `all` */
export function collectFiles({ base, all, languages }) {
  if (all) {
    const out = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        const p = join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.mdx?$/.test(entry.name)) out.push(p.slice(REPO_ROOT.length + 1));
      }
    };
    for (const lang of languages) {
      const dir = join(REPO_ROOT, lang.dir);
      if (existsSync(dir)) walk(dir);
    }
    return out.sort();
  }
  if (!base) return [];
  const diff = execSync(`git diff --name-only --diff-filter=AMR ${base}...HEAD`, {
    cwd: REPO_ROOT,
    encoding: "utf-8",
  });
  const dirs = languages.map((l) => `${l.dir}/`);
  return diff
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /\.mdx?$/.test(l) && dirs.some((d) => l.startsWith(d)))
    .sort();
}

function parseArgs(argv) {
  const opts = { base: "origin/main", all: false, langs: null, strict: false, markdown: false, json: null };
  for (const arg of argv) {
    if (arg === "--all") opts.all = true;
    else if (arg === "--strict") opts.strict = true;
    else if (arg === "--markdown") opts.markdown = true;
    else if (arg.startsWith("--base=")) opts.base = arg.slice(7);
    else if (arg.startsWith("--lang=")) opts.langs = arg.slice(7).split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg.startsWith("--json=")) opts.json = arg.slice(7);
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node check-glossary-drift.mjs [--base=<sha>] [--all] [--lang=zh,de] [--strict] [--markdown] [--json=<path>]");
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const config = loadI18nConfig();
  const languages = opts.langs
    ? config.languages.filter((l) => opts.langs.includes(l.code))
    : config.languages;
  const files = collectFiles({ base: opts.base, all: opts.all, languages });
  const byLang = new Map(languages.map((l) => [l.code, []]));

  for (const file of files) {
    const lang = languages.find((l) => file.startsWith(`${l.dir}/`));
    if (!lang) continue;
    const table = loadDriftTable(lang.code);
    if (table.size === 0) continue;
    const hits = findDrift(readFileSync(join(REPO_ROOT, file), "utf-8"), table);
    for (const hit of hits) byLang.get(lang.code).push({ file, ...hit });
  }

  const total = [...byLang.values()].reduce((s, v) => s + v.length, 0);
  const payload = {
    generated: new Date().toISOString(),
    base: opts.all ? null : opts.base,
    checked: files.length,
    total,
    languages: Object.fromEntries(
      [...byLang.entries()].map(([code, hits]) => [
        code,
        {
          hits: hits.length,
          files: [...new Set(hits.map((h) => h.file))].length,
          variants: [...hits.reduce((acc, h) => {
            const entry = acc.get(h.variant) ?? { count: 0, files: new Set(), preferred: h.preferred };
            entry.count += 1;
            entry.files.add(h.file);
            acc.set(h.variant, entry);
            return acc;
          }, new Map())].map(([variant, entry]) => ({
            variant,
            count: entry.count,
            files: entry.files.size,
            preferred: entry.preferred,
          })),
        },
      ])
    ),
  };
  if (opts.json) writeFileSync(opts.json, `${JSON.stringify(payload, null, 2)}\n`, "utf-8");

  if (opts.markdown) {
    const lines = [`## Glossary drift check`, ""];
    if (files.length === 0) {
      lines.push("No localized files in scope.");
    } else if (total === 0) {
      lines.push(`${files.length} localized file(s) checked — no non-standard terminology found.`);
    } else {
      lines.push(`${total} non-standard term occurrence(s) in ${files.length} checked file(s). Advisory: this job does not block.`, "");
      lines.push("| Locale | Variant | Preferred | Count | Files |");
      lines.push("| --- | --- | --- | --- | --- |");
      for (const [code, info] of Object.entries(payload.languages)) {
        if (!info.hits) continue;
        for (const v of info.variants) {
          lines.push(`| \`${code}\` | ${v.variant} | ${v.preferred} | ${v.count} | ${v.files} |`);
        }
      }
      lines.push("", "<details><summary>Samples</summary>", "");
      for (const [code, hits] of byLang) {
        if (!hits.length) continue;
        lines.push(`**${code}**`, "");
        for (const h of hits.slice(0, 10)) lines.push(`- \`${h.file}:${h.line}\` — ${h.variant} → ${h.preferred}`);
        lines.push("");
      }
      lines.push("</details>");
    }
    console.log(lines.join("\n"));
  } else {
    console.log(`Glossary drift check — ${files.length} localized file(s) in scope`);
    if (files.length === 0) {
      console.log("No localized files changed; nothing to check.");
    } else if (total === 0) {
      console.log("No non-standard terminology found.");
    } else {
      let annotated = 0;
      for (const [code, hits] of byLang) {
        if (!hits.length) continue;
        const grouped = hits.reduce((acc, h) => {
          const key = `${h.variant} → ${h.preferred}`;
          acc[key] = acc[key] ?? [];
          acc[key].push(h);
          return acc;
        }, {});
        for (const [key, list] of Object.entries(grouped)) {
          const filesAffected = new Set(list.map((h) => h.file)).size;
          console.log(`  [${code}] ${key} — ${list.length} occurrence(s) in ${filesAffected} file(s)`);
          for (const h of list.slice(0, 3)) console.log(`      ${h.file}:${h.line}`);
          if (annotated < MAX_ANNOTATIONS) {
            const h = list[0];
            console.log(`::warning file=${h.file},line=${h.line}::Non-standard term "${h.variant}" (${code}) — prefer "${h.preferred}". Advisory glossary drift check.`);
            annotated++;
          }
        }
      }
      console.log(`\n${total} occurrence(s). Advisory only${opts.strict ? " (--strict: failing)" : ""}.`);
    }
  }

  if (opts.strict && total > 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
