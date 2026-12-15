#!/usr/bin/env node
/**
 * Glossary drift check (advisory): flags a locale that still renders one concept
 * two ways.
 *
 * The translation pipeline keeps terminology stable only for *future* runs
 * (`glossary/overrides/<lang>.json` is injected into the prompt). Nothing
 * inspects the pages that are already on disk, and the structural gates
 * (structure-parity, anchors, links, nav-alignment) do not read wording at all —
 * so a page can read "标头" where its neighbours read "请求头", with every check green.
 *
 * Third glossary layer, hand-maintained, tooling-only:
 *
 *   glossary/drift/<lang>.json
 *     { "variants": { "<non-standard form>": "<preferred form(s)>" } }
 *   a variant may instead be scoped to a subtree:
 *     { "variants": { "конечная точка": { "preferred": "эндпоинт", "paths": ["development/comfy-router/"] } } }
 *
 * Kept in its own file on purpose: `glossary/frontend/*.json` is a machine mirror
 * (rebuilt by sync-glossary.mjs) and `glossary/overrides/*.json` holds the prompt
 * terms — a `variants` table beside those would be rewritten or conflict with
 * content PRs that touch the same file.
 *
 * Advisory by default: exit 0 even when hits are found. `--strict` makes it
 * blocking, for the day the table has proven itself. One `::warning` per hit
 * (capped) so GitHub shows them inline on the PR; `--markdown` prints a table
 * for $GITHUB_STEP_SUMMARY.
 *
 * Usage:
 *   node check-glossary-drift.mjs                          # localized files changed vs the merge base
 *   node check-glossary-drift.mjs --base=<sha> --head=<sha> # explicit range (CI: base already merged with head)
 *   node check-glossary-drift.mjs --all                    # every localized file (slow, for audits)
 *   node check-glossary-drift.mjs --lang=zh,de             # one or more locales
 *   node check-glossary-drift.mjs --strict --markdown      # fail on hits, emit a summary table
 */

import { readFileSync, readdirSync, existsSync, writeFileSync } from "fs";
import { execSync, execFileSync } from "child_process";
import { join, dirname, relative, sep } from "path";
import { fileURLToPath } from "url";
import { loadI18nConfig, REPO_ROOT } from "./i18n-config.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DRIFT_DIR = join(SCRIPT_DIR, "glossary", "drift");

const MAX_ANNOTATIONS = 30;

/** Replace every non-newline character with a space, so line numbers survive masking. */
const mask = (s) => s.replace(/[^\n]/g, " ");

/**
 * Load one locale's variant table. Missing/unreadable file = no opinion.
 * @param {string} langCode
 * @param {string} [dir]
 * @returns {Map<string, {preferred: string, paths: string[]|null}>}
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
  for (const [variant, value] of Object.entries(raw.variants ?? {})) {
    if (typeof variant !== "string" || !variant.trim()) continue;
    if (typeof value === "string") {
      out.set(variant.toLowerCase(), { preferred: value, paths: null });
    } else if (value && typeof value.preferred === "string") {
      const paths = Array.isArray(value.paths) ? value.paths.map(String) : null;
      out.set(variant.toLowerCase(), { preferred: value.preferred, paths });
    }
  }
  return out;
}

/**
 * Mask the non-prose spans of a document — YAML hash metadata, fenced code
 * blocks (fence-character and length aware), JSX tags (which may wrap across
 * lines and carry API field names), markdown link targets and inline code
 * (equal-length backtick runs) — while keeping the line count.
 * @param {string} text
 * @returns {string}
 */
export function stripCode(text) {
  // 1) frontmatter: keep title/description prose, mask the hash bookkeeping whose
  //    keys are English heading labels ("Endpoints") and would read as drift.
  let out = text.replace(/^---\n([\s\S]*?)\n---(?=\n|$)/, (block, body) => {
    const lines = body.split("\n");
    const kept = [];
    let inBlockHashes = false;
    for (const line of lines) {
      if (/^translationBlockHashes:\s*$/.test(line)) {
        inBlockHashes = true;
        kept.push(mask(line));
        continue;
      }
      if (inBlockHashes) {
        if (/^\s{2}\S/.test(line)) {
          kept.push(mask(line));
          continue;
        }
        inBlockHashes = false;
      }
      if (/^(translationSourceHash|translationFrom|reviewSourceHash):/.test(line)) {
        kept.push(mask(line));
        continue;
      }
      kept.push(line);
    }
    return `${mask("---")}\n${kept.join("\n")}\n${mask("---")}`;
  });

  // 2) fenced blocks: a closer needs the same character, at least the opening
  //    length, and no info string — so ``` inside ```` does not close it.
  //    Fences inside blockquotes (`> ``` `) count too; the quote markers are
  //    ignored when matching, and a fence opened inside a quote ends when the
  //    quote does.
  const lines = out.split("\n");
  let fence = null; // { marker, quote }
  const parseFenceLine = (line) => {
    // Drop a trailing CR so CRLF files still match the end-anchored fence pattern.
    const bare = line.endsWith("\r") ? line.slice(0, -1) : line;
    const q = /^((?:[ \t]*>[ \t]?)+)(.*)$/.exec(bare);
    const quote = q ? (q[1].match(/>/g) || []).length : 0;
    const rest = q ? q[2] : bare;
    const m = /^\s*(`{3,}|~{3,})(.*)$/.exec(rest);
    return { quote, marker: m ? m[1] : null, info: m ? m[2] : "" };
  };
  for (let i = 0; i < lines.length; i++) {
    const f = parseFenceLine(lines[i]);
    if (fence) {
      if (f.quote < fence.quote) {
        // Left the blockquote: the fence ended with it; re-read this line outside.
        fence = null;
        i--;
        continue;
      }
      if (
        f.marker &&
        f.quote === fence.quote &&
        f.marker[0] === fence.marker[0] &&
        f.marker.length >= fence.marker.length &&
        f.info.trim() === ""
      ) {
        fence = null;
      }
      lines[i] = mask(lines[i]);
      continue;
    }
    if (f.marker) {
      fence = { marker: f.marker, quote: f.quote };
      lines[i] = mask(lines[i]);
    }
  }
  out = lines.join("\n");

  // 3) inline code and JSX tags, in source order.
  //    A backtick inside a quoted JSX attribute is not a code-span delimiter,
  //    and a `<` inside inline code must not start a tag that swallows later prose.
  out = maskInlineCodeAndJsx(out);

  // 5) markdown link targets, including destinations with balanced parentheses
  //    and an optional title. Link text stays scannable.
  out = maskLinkDestinations(out);
  return out;
}


/**
 * Mask inline code and JSX tags left to right.
 * Inline code stays on one line and closes only on a backtick run of the same length.
 * JSX tags may wrap across lines; backticks inside a tag are part of the tag.
 */
function maskInlineCodeAndJsx(text) {
  const chars = text.split("");
  const n = text.length;
  let i = 0;
  const maskRange = (from, to) => {
    for (let p = from; p < to; p++) if (chars[p] !== "\n") chars[p] = " ";
  };
  while (i < n) {
    if (text[i] === "<" && /[A-Za-z]/.test(text[i + 1] || "")) {
      let j = i + 1;
      let closed = -1;
      let quote = null;
      let brace = 0;
      while (j < n) {
        const c = text[j];
        if (quote) {
          // JSX attribute strings do not use backslash escapes.
          if (c === quote) quote = null;
          j++;
          continue;
        }
        // Quotes only delimit attributes outside `{...}` expressions.
        // An apostrophe inside an expression must not open a quote.
        if (brace === 0 && (c === '"' || c === "'")) {
          quote = c;
          j++;
          continue;
        }
        if (c === "{") {
          brace++;
          j++;
          continue;
        }
        if (c === "}" && brace > 0) {
          brace--;
          j++;
          continue;
        }
        if (brace > 0) {
          j++;
          continue;
        }
        if (c === "<") break;
        if (c === ">") {
          closed = j;
          break;
        }
        j++;
      }
      if (closed !== -1) {
        maskRange(i, closed + 1);
        i = closed + 1;
        continue;
      }
    }
    if (text[i] === "`") {
      let openEnd = i;
      while (openEnd < n && text[openEnd] === "`") openEnd++;
      const len = openEnd - i;
      let k = openEnd;
      let closeEnd = -1;
      while (k < n && text[k] !== "\n") {
        if (text[k] !== "`") {
          k++;
          continue;
        }
        let e = k;
        while (e < n && text[e] === "`") e++;
        if (e - k === len) {
          closeEnd = e;
          break;
        }
        k = e;
      }
      if (closeEnd !== -1) {
        maskRange(i, closeEnd);
        i = closeEnd;
        continue;
      }
      i = openEnd;
      continue;
    }
    i++;
  }
  return chars.join("");
}

/**
 * Mask `](destination "title")` spans, honouring balanced (and backslash-escaped)
 * parentheses inside the destination. A span never crosses a line.
 */
function maskLinkDestinations(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "]" && text[i + 1] === "(") {
      const end = linkDestinationEnd(text, i + 2);
      if (end !== -1) {
        out += mask(text.slice(i, end + 1));
        i = end + 1;
        continue;
      }
    }
    out += text[i];
    i++;
  }
  return out;
}

/** @returns {number} index of the `)` that closes the destination, or -1 */
function linkDestinationEnd(text, start) {
  const n = text.length;
  const isSpace = (c) => c === " " || c === "\t";
  let i = start;
  while (i < n && isSpace(text[i])) i++;
  if (text[i] === "<") {
    i++;
    while (i < n && text[i] !== ">" && text[i] !== "\n" && text[i] !== "<") {
      if (text[i] === "\\") i++;
      i++;
    }
    if (text[i] !== ">") return -1;
    i++;
  } else {
    let depth = 0;
    while (i < n) {
      const c = text[i];
      if (c === "\n") return -1;
      if (c === "\\" && i + 1 < n && text[i + 1] !== "\n") {
        i += 2;
        continue;
      }
      if (isSpace(c)) break;
      if (c === "(") depth++;
      else if (c === ")") {
        if (depth === 0) return i;
        depth--;
      }
      i++;
    }
    if (depth !== 0) return -1;
  }
  while (i < n && isSpace(text[i])) i++;
  if (i < n && text[i] === ")") return i;
  // optional title
  const open = text[i];
  const close = open === '"' ? '"' : open === "'" ? "'" : open === "(" ? ")" : null;
  if (!close) return -1;
  i++;
  while (i < n && text[i] !== close && text[i] !== "\n") {
    if (text[i] === "\\") i++;
    i++;
  }
  if (text[i] !== close) return -1;
  i++;
  while (i < n && isSpace(text[i])) i++;
  return text[i] === ")" ? i : -1;
}

/**
 * Find every variant occurrence in one file.
 * @param {string} text file contents
 * @param {Map<string,{preferred: string, paths: string[]|null}>} table from loadDriftTable
 * @param {string} [filePath] repo-relative path, used to honour a variant's `paths` scope
 * @returns {{line: number, variant: string, preferred: string, context: string}[]}
 */
export function findDrift(text, table, filePath = "") {
  if (table.size === 0) return [];
  const hits = [];
  const lines = stripCode(text).split("\n");
  // A variant's `paths` are written repo-relative without the locale prefix
  // ("development/comfy-router/"); the caller passes the localized path
  // ("ru/development/comfy-router/..."), so accept both forms.
  const pathNoLocale = filePath.replace(/^[^/]+\//, "");
  for (let i = 0; i < lines.length; i++) {
    const lower = lines[i].toLowerCase();
    for (const [variant, { preferred, paths }] of table) {
      if (paths && !paths.some((p) => filePath.startsWith(p) || pathNoLocale.startsWith(p))) continue;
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

/** @returns {string[]} repo-relative localized md(x) paths */
export function collectFiles({ base, head, all, languages }) {
  const roots = [...new Set(languages.flatMap((l) => [l.dir, l.snippets_dir].filter(Boolean)))];
  const isLocalized = (p) => roots.some((dir) => p.startsWith(`${dir}/`));

  if (all) {
    const out = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        const p = join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.mdx?$/.test(entry.name)) out.push(relative(REPO_ROOT, p).split(sep).join("/"));
      }
    };
    for (const root of roots) {
      const dir = join(REPO_ROOT, root);
      if (existsSync(dir)) walk(dir);
    }
    return out.sort();
  }
  if (!base) return [];
  // -z: git quotes non-ASCII paths otherwise, and a quoted path fails the filters.
  // Three-dot: compare against the merge base, so files changed only on the
  // base side after the branch point are not reported as this PR's changes.
  const range = head ? `${base}...${head}` : `${base}...HEAD`;
  const diff = execSync(`git diff --name-only -z --diff-filter=AMR ${range}`, {
    cwd: REPO_ROOT,
    encoding: "utf-8",
  });
  return diff
    .split("\0")
    .map((l) => l.trim())
    .filter((l) => /\.mdx?$/.test(l) && isLocalized(l))
    .sort();
}

function localeOf(file, languages) {
  return languages.find((l) =>
    [l.dir, l.snippets_dir].filter(Boolean).some((dir) => file.startsWith(`${dir}/`))
  );
}

function parseArgs(argv) {
  const opts = {
    base: "origin/main",
    head: null,
    all: false,
    langs: null,
    strict: false,
    markdown: false,
    json: null,
  };
  for (const arg of argv) {
    if (arg === "--all") opts.all = true;
    else if (arg === "--strict") opts.strict = true;
    else if (arg === "--markdown") opts.markdown = true;
    else if (arg.startsWith("--base=")) opts.base = arg.slice(7);
    else if (arg.startsWith("--head=")) opts.head = arg.slice(7);
    else if (arg.startsWith("--lang=")) opts.langs = arg.slice(7).split(",").map((s) => s.trim()).filter(Boolean);
    else if (arg.startsWith("--json=")) opts.json = arg.slice(7);
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node check-glossary-drift.mjs [--base=<sha>] [--head=<sha>] [--all] [--lang=zh,de] [--strict] [--markdown] [--json=<path>]"
      );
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
  const files = collectFiles({ base: opts.base, head: opts.head, all: opts.all, languages });
  const byLang = new Map(languages.map((l) => [l.code, []]));

  for (const file of files) {
    const lang = localeOf(file, languages);
    if (!lang) continue;
    const table = loadDriftTable(lang.code);
    if (table.size === 0) continue;
    const text = opts.head
      ? execFileSync("git", ["show", `${opts.head}:${file}`], { cwd: REPO_ROOT, encoding: "utf-8" })
      : readFileSync(join(REPO_ROOT, file), "utf-8");
    const hits = findDrift(text, table, file);
    for (const hit of hits) byLang.get(lang.code).push({ file, ...hit });
  }

  const total = [...byLang.values()].reduce((s, v) => s + v.length, 0);
  const payload = {
    generated: new Date().toISOString(),
    base: opts.all ? null : opts.base,
    head: opts.head,
    checked: files.length,
    total,
    languages: Object.fromEntries(
      [...byLang.entries()].map(([code, hits]) => [
        code,
        {
          hits: hits.length,
          files: new Set(hits.map((h) => h.file)).size,
          variants: [
            ...hits.reduce((acc, h) => {
              const entry = acc.get(h.variant) ?? { count: 0, files: new Set(), preferred: h.preferred };
              entry.count += 1;
              entry.files.add(h.file);
              acc.set(h.variant, entry);
              return acc;
            }, new Map()),
          ].map(([variant, entry]) => ({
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
      lines.push(
        `${total} non-standard term occurrence(s) in ${files.length} checked file(s). Advisory: this job does not block.`,
        ""
      );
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
        for (const h of hits.slice(0, 10)) {
          lines.push(`- \`${h.file}:${h.line}\` — ${h.variant} → ${h.preferred}`);
        }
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
            console.log(
              `::warning file=${h.file},line=${h.line}::Non-standard term "${h.variant}" (${code}) — prefer "${h.preferred}". Advisory glossary drift check.`
            );
            annotated++;
          }
        }
      }
      console.log(`\n${total} occurrence(s). Advisory only${opts.strict ? " (--strict: failing)" : ""}.`);
    }
  }

  if (opts.strict && total > 0) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
