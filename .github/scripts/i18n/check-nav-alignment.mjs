/**
 * Check that every localized navigation tree in docs.json mirrors the English
 * one.
 *
 * The rule the doc site needs is one-directional:
 *
 *   allowed      an English page (or a whole group, or a whole tab) that has no
 *                localized counterpart, because the translation does not exist
 *                yet. The English tree is pruned to the pages a locale actually
 *                has before comparing.
 *   not allowed  anything else: a different tab order or count, a different
 *                group nesting, a localized page row the English nav does not
 *                list, a nav row pointing at a file that does not exist, or a
 *                localized page that exists on disk but is missing from the
 *                nav.
 *
 * Localized tab/group LABELS are free-form by design, so they are not compared;
 * structure, order and the page rows are.
 *
 * Usage: bun .github/scripts/i18n/check-nav-alignment.mjs [path/to/docs.json]
 */

import { readFileSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Operations listed inside an OpenAPI group are not file paths. */
export const OPENAPI_OPERATION_RE = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \//;

/**
 * Resolve a nav page path to the on-disk path, case-insensitively. Returns the
 * path with on-disk casing, or null when the file does not exist.
 * @param {string} pagePath
 * @param {(dir: string) => string[]} readDir
 */
export function resolveOnDisk(pagePath, readDir) {
  const parts = pagePath.split("/");
  let dir = "";
  const resolved = [];
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const want = last ? `${parts[i]}.mdx` : parts[i];
    let entries;
    try {
      entries = readDir(dir);
    } catch {
      return null;
    }
    const match = entries.find((e) => e.toLowerCase() === want.toLowerCase());
    if (!match) return null;
    if (last) {
      resolved.push(match.replace(/\.mdx$/i, ""));
      return resolved.join("/");
    }
    resolved.push(match);
    dir = dir ? `${dir}/${match}` : match;
  }
  return resolved.join("/");
}

/**
 * Flatten a language entry into comparable rows.
 * Page paths lose the locale prefix and are lowercased: each locale links its
 * own file, and the mirrors do not always share the English casing.
 * @param {object} entry
 * @param {string | null} locale
 */
export function flattenNav(entry, locale = null) {
  const rows = [];
  const rel = (p) => {
    if (!locale) return p;
    return p.startsWith(`${locale}/`) ? p.slice(locale.length + 1) : p;
  };
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      if (typeof node === "string") {
        rows.push({ kind: "page", depth, value: OPENAPI_OPERATION_RE.test(node) ? node : rel(node).toLowerCase() });
        continue;
      }
      if (!node || typeof node !== "object") continue;
      if (node.openapi != null) {
        const source = typeof node.openapi === "string" ? node.openapi : node.openapi.source;
        rows.push({ kind: "openapi", depth, value: String(source) });
        walk(node.pages ?? [], depth + 1);
        continue;
      }
      // Compare group `root` the same way as page paths: strip the locale
      // prefix and lowercase. An unprefixed locale root is marked so it
      // cannot silently match the English path.
      let rootValue = "";
      if (typeof node.root === "string" && !OPENAPI_OPERATION_RE.test(node.root)) {
        if (locale && !node.root.startsWith(`${locale}/`)) {
          rootValue = `unprefixed:${node.root.toLowerCase()}`;
        } else {
          rootValue = rel(node.root).toLowerCase();
        }
      }
      rows.push({ kind: "group", depth, value: rootValue });
      walk(node.pages ?? [], depth + 1);
    }
  };
  (entry.tabs ?? []).forEach((tab) => {
    if (tab.openapi != null && !(tab.pages ?? []).length) {
      const source = typeof tab.openapi === "string" ? tab.openapi : tab.openapi.source;
      rows.push({ kind: "openapi", depth: 0, value: String(source) });
      return;
    }
    rows.push({ kind: "tab", depth: 0, value: "" });
    walk(tab.pages ?? [], 1);
  });
  return rows;
}

/**
 * Prune the English tree to what a locale can actually show: pages without a
 * localized file, groups and tabs that end up empty are dropped.
 * @param {object} enEntry
 * @param {string} locale
 * @param {(pagePath: string) => string | null} resolveLocalePage
 */
export function pruneEnglishTree(enEntry, locale, resolveLocalePage) {
  const prune = (nodes) => {
    const out = [];
    for (const node of nodes) {
      if (typeof node === "string") {
        if (OPENAPI_OPERATION_RE.test(node) || resolveLocalePage(`${locale}/${node}`)) out.push(node);
        continue;
      }
      if (!node || typeof node !== "object") continue;
      if (node.openapi != null) {
        out.push(node);
        continue;
      }
      const pages = prune(node.pages ?? []);
      if (pages.length) {
        const next = { ...node, pages };
        if (typeof node.root === "string" && !OPENAPI_OPERATION_RE.test(node.root)) {
          // No localized landing page: drop `root` so the comparison matches
          // a locale tree that also omitted it (same rule as missing pages).
          if (!resolveLocalePage(`${locale}/${node.root}`)) delete next.root;
        }
        out.push(next);
      }
    }
    return out;
  };
  const tabs = [];
  for (const tab of enEntry.tabs ?? []) {
    if (tab.openapi != null && !(tab.pages ?? []).length) {
      tabs.push(tab);
      continue;
    }
    const pages = prune(tab.pages ?? []);
    if (pages.length) tabs.push({ ...tab, pages });
  }
  return { ...enEntry, tabs };
}

/**
 * @param {object} docsJson parsed docs.json
 * @param {(pagePath: string) => string | null} [resolveLocalePage] disk resolver
 * @param {{ maxReported?: number }} [options]
 */
export function checkNavAlignment(docsJson, resolveLocalePage, options = {}) {
  const maxReported = options.maxReported ?? 8;
  const languages = docsJson?.navigation?.languages;
  if (!Array.isArray(languages)) {
    return { ok: false, problems: ["docs.json has no navigation.languages array"], checked: [] };
  }
  const en = languages.find((l) => l.language === "en");
  if (!en) {
    return { ok: false, problems: ["docs.json has no English (en) navigation entry"], checked: [] };
  }

  const problems = [];
  const checked = [];
  for (const entry of languages) {
    if (entry === en || !entry?.language) continue;
    const locale = entry.language;
    checked.push(locale);
    const expected = flattenNav(pruneEnglishTree(en, locale, resolveLocalePage), null);
    const actual = flattenNav(entry, locale);

    const diffs = [];
    const max = Math.max(expected.length, actual.length);
    for (let i = 0; i < max; i++) {
      const want = expected[i];
      const got = actual[i];
      if (want && got && want.kind === got.kind && want.depth === got.depth && want.value === got.value) continue;
      diffs.push({ index: i, expected: want, actual: got });
      if (diffs.length >= maxReported) break;
    }
    if (diffs.length === 0) continue;

    const details = diffs.map(({ index, expected: want, actual: got }) => {
      const describe = (row) =>
        !row
          ? "nothing"
          : row.kind === "page"
            ? `page ${row.value}`
            : row.kind === "group"
              ? row.value
                ? `group root ${row.value}`
                : "group"
              : row.kind === "tab"
                ? "tab"
                : `openapi ${row.value}`;
      return `    row ${index}: English has ${describe(want)}, ${locale} has ${describe(got)}`;
    });
    problems.push(
      `[${locale}] navigation does not match the English structure (${diffs.length}${diffs.length >= maxReported ? "+" : ""} differences)\n${details.join("\n")}`
    );
  }

  return { ok: problems.length === 0, problems, checked };
}

function readDirFrom(relative) {
  return readdirSync(join(REPO_ROOT, relative));
}

function main() {
  const docsPath = process.argv[2] ?? join(REPO_ROOT, "docs.json");
  const docsJson = JSON.parse(readFileSync(docsPath, "utf-8"));
  const result = checkNavAlignment(docsJson, (pagePath) => resolveOnDisk(pagePath, readDirFrom));
  if (result.ok) {
    console.log(`docs.json navigation: aligned with English for ${result.checked.join(", ")}.`);
    return;
  }
  console.error("docs.json navigation: localized trees drifted from the English structure.\n");
  for (const problem of result.problems) console.error(`${problem}\n`);
  console.error(
    "A locale may omit an English page it has no translation for (and the group or tab that would be left empty).\n" +
      "Everything else must match: same tabs in the same order, same groups, same nesting, and no row the English nav does not list.\n"
  );
  process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
