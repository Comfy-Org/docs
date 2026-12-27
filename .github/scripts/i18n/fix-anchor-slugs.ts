#!/usr/bin/env bun
/**
 * Fix broken anchor fragments in translated MDX.
 *
 * Why this exists: translation localizes heading text, and Mintlify derives
 * heading slugs from the *localized* text — but internal links in translated
 * files keep the original English anchor fragment (`[フィードバック](#feedback)`
 * while the target page heading is `## フィードバック` → real anchor
 * `#フィードバック`). The result is dead anchors on translated pages, which
 * the `check-anchors` CI job then flags on every PR that touches those files.
 *
 * This script rewrites such fragments to the actual anchor of the target
 * translated page. It is idempotent: links whose anchor already resolves are
 * left untouched.
 *
 * Resolution strategy per link:
 *   1. If the anchor already exists on the target translated page → skip.
 *   2. English-order alignment: the translated page mirrors the English page's
 *      heading/component order, so the English anchor's index in the English
 *      page maps to the corresponding localized slug in the translated page.
 *      Anchors are paired per origin file (the page body, or each imported
 *      snippet), because a locale may import the same snippets in a different
 *      order. Only applied when both sides expose the same anchors per origin.
 *   3. Otherwise the link is reported for manual review.
 *
 * Usage:
 *   pnpm translate:fix-anchors                     # fix all translated pages + snippets
 *   pnpm translate:fix-anchors -- --lang ko        # one language
 *   pnpm translate:fix-anchors -- --dry-run        # report only
 *   pnpm translate:fix-anchors -- --snippets       # snippets only
 *   pnpm translate:fix-anchors -- path/to/page.mdx # specific file(s)
 */

import { readFile, writeFile } from "fs/promises";
import { existsSync } from "fs";
import { join, dirname, relative, resolve } from "path";
import { fileURLToPath } from "url";
import {
  loadI18nConfig,
  REPO_ROOT,
  parseLangArg as parseLangArgFromConfig,
} from "./i18n-config.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));

interface LangConfig {
  code: string;
  name: string;
  dir: string;
  snippets_dir: string;
}

const config = loadI18nConfig() as {
  languages: LangConfig[];
  skip_paths: string[];
};

const LANG_DIRS = config.languages.map((l) => l.dir);
const SNIPPET_DIRS = config.languages.map((l) => l.snippets_dir);

/** Mintlify heading-slug approximation, mirroring check-anchors.py. */
export function slugify(text: string): string {
  let t = text.replace(/\\_/g, "-").toLowerCase();
  // Mintlify keeps full-width CJK punctuation in anchors (U+FF08/FF09 etc.).
  const fullwidth = new Set(["\uff08", "\uff09", "\u3001", "\u3002"]);
  const out: string[] = [];
  for (const ch of t) {
    if (fullwidth.has(ch)) {
      out.push(ch);
      continue;
    }
    const norm = ch.normalize("NFKC");
    if (/[\p{L}\p{N}]/u.test(norm) || "+-_".includes(norm)) {
      out.push(norm);
    } else if (norm === " " || norm === "\t") {
      out.push(" ");
    } else if (norm === ".") {
      out.push("-");
    }
    // everything else dropped (punctuation like : ( ) ? , & / >)
  }
  let slug = out.join("");
  slug = slug.replace(/\s+/g, "-").replace(/^-+|-+$/g, "");
  slug = slug.replace(/-{2,}/g, "-");
  return slug;
}

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
const EXPLICIT_ANCHOR_RE = /\{#([^}]+)\}$/;
// All of these are used with String.prototype.matchAll / Symbol.matchAll,
// which requires the global flag to return every match on a line.
const ID_ATTR_RE =
  /<(?:a|span|div|section|h[1-6]|li|p|td|th)[^>]*\bid\s*=\s*["']([^"']+)["']/g;
const COMPONENT_TITLE_RE =
  /<(Tab|Accordion|Step|TabItem|Card)[^>]*\btitle\s*=\s*["']([^"']+)["']/g;
const SNIPPET_IMPORT_RE =
  /import\s+[^"']+\s+from\s+["'](\/snippets\/[^"']+)["']/g;
const MD_LINK_RE = /\[([^\]]*)\]\(([^)]+)\)/g;
const HTML_HREF_RE = /<a[^>]*\bhref\s*=\s*["']([^"']+)["']/g;

export interface AnchorEntry {
  anchor: string;
  /** English source file this anchor's text lives in: the page itself, or the
   *  snippet it was imported from. Locales may import the same snippet set in a
   *  different order, so alignment pairs anchors by origin, not by flat index. */
  origin: string;
}

/** Ordered anchors a page provides: heading slugs, {#..} ids, id attrs,
 *  component titles, and anchors from imported snippets. */
export function collectAnchors(
  path: string,
  explicitAliases?: Map<string, string>
): string[] {
  return collectAnchorEntries(path, explicitAliases).map((e) => e.anchor);
}

/** collectAnchors with each anchor tagged by the English file it came from. */
export function collectAnchorEntries(
  path: string,
  explicitAliases?: Map<string, string>,
  ambiguousAliases?: Set<string>
): AnchorEntry[] {
  const entries: AnchorEntry[] = [];
  const seenFiles = new Set<string>();
  // Text slugs that two explicit-id headings map to different ids: an alias
  // repair through one of them would be a guess, so the slug is reported as
  // ambiguous and the link is left for manual review.
  const ambiguous = ambiguousAliases ?? new Set<string>();
  const walk = (p: string, origin: string) => {
    const full = p.startsWith("/") ? p : join(REPO_ROOT, p);
    if (seenFiles.has(full)) return;
    seenFiles.add(full);
    const add = (anchor: string) => entries.push({ anchor, origin });
    let content: string;
    try {
      content = readFileSyncSafe(full);
    } catch {
      return;
    }
    let inFence = false;
    let fenceMarker = "";
    const lines = content.split("\n");
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const stripped = line.trimStart();
      if (stripped.startsWith("```") || stripped.startsWith("~~~")) {
        const fenceMatch = /^(```+|~~~+)/.exec(stripped);
        if (fenceMatch) {
          const marker = fenceMatch[1];
          if (!inFence) {
            inFence = true;
            fenceMarker = marker;
          } else if (
            marker[0] === fenceMarker[0] &&
            marker.length >= fenceMarker.length &&
            !stripped.slice(marker.length).trim()
          ) {
            inFence = false;
            fenceMarker = "";
          }
        }
        continue;
      }
      if (inFence) continue; // anchors inside fenced blocks are not page anchors
      const hm = HEADING_RE.exec(stripped);
      if (hm) {
        const ht = hm[2].trim();
        const em = EXPLICIT_ANCHOR_RE.exec(ht);
        if (em) {
          // A heading with an explicit {#id} renders only that id; the
          // localized text slug is not an anchor on the page. Record the
          // text slug as an alias so a link that used it can be repaired.
          add(em[1]);
          if (explicitAliases) {
            const pre = ht.slice(0, em.index).trim();
            if (pre) {
              const slug = slugify(pre);
              const prev = explicitAliases.get(slug);
              if (prev === undefined) explicitAliases.set(slug, em[1]);
              else if (prev !== em[1]) ambiguous.add(slug);
            }
          }
        } else {
          add(slugify(ht));
        }
      }
      for (const m of COMPONENT_TITLE_RE[Symbol.matchAll](stripped) ?? []) {
        add(slugify(m[2]));
      }
      for (const m of ID_ATTR_RE[Symbol.matchAll](stripped) ?? []) {
        add(m[1]);
      }
      for (const m of SNIPPET_IMPORT_RE[Symbol.matchAll](line) ?? []) {
        const rel = m[1].replace(/^\//, "");
        walk(join(REPO_ROOT, rel), englishPathFor(rel) ?? rel);
      }
      // A formatter may wrap `import X` / `from "/snippets/…"` across lines;
      // check-anchors.py matches the regex over the whole prose segment, so
      // joining the continuation lines keeps the two in step.
      if (/^\s*import\b/.test(line) && !/["']\/snippets\//.test(line)) {
        let joined = line;
        for (let j = li + 1; j < Math.min(li + 6, lines.length); j++) {
          joined += "\n" + lines[j];
          if (/from\s*["'][^"']+["']/.test(joined)) break;
        }
        for (const m of SNIPPET_IMPORT_RE[Symbol.matchAll](joined) ?? []) {
          const rel = m[1].replace(/^\//, "");
          walk(join(REPO_ROOT, rel), englishPathFor(rel) ?? rel);
        }
      }
    }
  };
  walk(path, englishPathFor(path) ?? path);
  if (explicitAliases) {
    for (const slug of ambiguous) explicitAliases.delete(slug);
  }
  return entries;
}

function readFileSyncSafe(p: string): string {
  // small helper to keep collectAnchors synchronous like check-anchors.py
  const fs = require("fs") as typeof import("fs");
  return fs.readFileSync(p, "utf-8");
}

/** decodeURIComponent that tolerates a malformed `%` sequence. */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Translate page path → English counterpart (ja/foo.mdx → foo.mdx). */
export function englishPathFor(target: string): string | null {
  for (const d of [...LANG_DIRS, ...SNIPPET_DIRS]) {
    if (target.startsWith(d + "/")) {
      const rest = target.slice(d.length + 1);
      if (d.startsWith("snippets/")) return `snippets/${rest}`;
      return rest;
    }
  }
  return null;
}

/** Resolve a link URL from a source file to (targetPath, anchor) or null. */
function resolveTarget(srcFile: string, url: string): { target: string; anchor: string } | null {
  const u = url.trim();
  if (/^(https?:|mailto:|tel:)/.test(u)) return null;
  const hashIdx = u.indexOf("#");
  if (hashIdx === -1) return null;
  const base = u.slice(0, hashIdx).split("?")[0];
  const anchor = decodeURIComponent(u.slice(hashIdx + 1)).trim();
  if (!anchor) return null;

  let target: string;
  if (base === "") {
    target = srcFile;
  } else if (base.startsWith("/")) {
    target = base.replace(/^\//, "");
  } else {
    target = resolve(dirname(join(REPO_ROOT, srcFile)), base)
      .replace(REPO_ROOT + "/", "")
      .replace(/\\/g, "/");
  }
  if (!target.endsWith(".mdx") && !target.endsWith(".md")) target += ".mdx";
  return { target, anchor };
}

/** Is this path a translated page/snippet that this script owns? */
function isTranslatedPath(p: string): boolean {
  return [...LANG_DIRS, ...SNIPPET_DIRS].some((d) => p.startsWith(d + "/"));
}

export interface AnchorIssue {
  file: string;
  line: number;
  /** Column of the URL inside `line` (0-based), so a fix edits exactly the
   *  link that was validated — a line can carry several links, including
   *  valid ones sharing the same fragment. */
  col: number;
  url: string;
  target: string;
  anchor: string;
}

/** An issue together with the anchor it should be rewritten to. */
export interface AnchorFix extends AnchorIssue {
  fix: string | null;
}

/** Rewrite the fragment of the one link `issue` was raised for, leaving every
 *  other link on the line untouched. Returns the new line, or null when that
 *  exact URL is no longer at the recorded column (file changed under us). */
export function applyAnchorFix(line: string, issue: AnchorFix): string | null {
  if (!issue.fix) return null;
  if (line.slice(issue.col, issue.col + issue.url.length) !== issue.url) return null;
  const hashIdx = issue.url.indexOf("#");
  if (hashIdx === -1) return null;
  const written = issue.url.slice(hashIdx + 1);
  // Keep whichever fragment form the link used: percent-encoded or raw.
  const encoded = written !== issue.anchor && safeDecode(written) === issue.anchor;
  const newUrl =
    issue.url.slice(0, hashIdx + 1) + (encoded ? encodeURIComponent(issue.fix) : issue.fix);
  return line.slice(0, issue.col) + newUrl + line.slice(issue.col + issue.url.length);
}

/** Scan one file for broken anchor links (internal links whose fragment does
 *  not resolve on the target translated page). */
export function scanFileForAnchorIssues(file: string): AnchorIssue[] {
  const content = readFileSyncSafe(file);
  const issues: AnchorIssue[] = [];
  const lines = content.split("\n");
  let inFence = false;
  let fenceMarker = "";
  const anchorCache = new Map<string, Set<string>>();
  const anchorIndexCache = new Map<string, string[]>();

  const anchorsSet = (p: string) => {
    if (!anchorCache.has(p)) anchorCache.set(p, new Set(collectAnchors(p)));
    return anchorCache.get(p)!;
  };
  const anchorsList = (p: string) => {
    if (!anchorIndexCache.has(p)) anchorIndexCache.set(p, collectAnchors(p));
    return anchorIndexCache.get(p)!;
  };

  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].trimStart();
    const fenceMatch = /^(```+|~~~+)/.exec(stripped);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (
        marker[0] === fenceMarker[0] &&
        marker.length >= fenceMarker.length &&
        !stripped.slice(marker.length).trim()
      ) {
        // CommonMark: a closing fence uses the same char, length >= opening,
        // and only whitespace after it (matches check-anchors.py).
        inFence = false;
        fenceMarker = "";
      }
      // otherwise: fenced line with trailing content (e.g. ```Schema``` text)
      // is NOT a closer; stay in fence, same as check-anchors.py.
      continue;
    }
    if (inFence) continue;
    for (const m of MD_LINK_RE[Symbol.matchAll](lines[i]) ?? []) {
      const resolved = resolveTarget(file, m[2]);
      if (!resolved) continue;
      const { target, anchor } = resolved;
      if (!isTranslatedPath(target)) continue;
      if (anchorsSet(target).has(anchor)) continue;
      const col = (m.index ?? 0) + m[0].length - 1 - m[2].length;
      issues.push({ file, line: i + 1, col, url: m[2], target, anchor });
    }
    for (const m of HTML_HREF_RE[Symbol.matchAll](lines[i]) ?? []) {
      const resolved = resolveTarget(file, m[1]);
      if (!resolved) continue;
      const { target, anchor } = resolved;
      if (!isTranslatedPath(target)) continue;
      if (anchorsSet(target).has(anchor)) continue;
      const col = (m.index ?? 0) + m[0].length - 1 - m[1].length;
      issues.push({ file, line: i + 1, col, url: m[1], target, anchor });
    }
  }
  return issues;
}

/** Map an English anchor onto the localized page by position, pairing anchors
 *  per origin file (page body vs each imported snippet) so a locale that
 *  imports the same snippets in another order cannot shift the result onto an
 *  unrelated section. The English anchor resolves to its FIRST occurrence in
 *  document order, never to whichever origin happens to come first.
 *  Returns the localized anchor, `undefined` when English has no such anchor,
 *  or `null` when the two sides drifted and guessing is unsafe. */
export function localizedAnchorFor(
  enEntries: AnchorEntry[],
  targetEntries: AnchorEntry[],
  anchor: string
): string | null | undefined {
  const firstIndex = enEntries.findIndex((e) => e.anchor === anchor);
  if (firstIndex === -1) return undefined;
  const origin = enEntries[firstIndex].origin;
  const enGroup = enEntries.filter((e) => e.origin === origin);
  const twin = targetEntries.filter((e) => e.origin === origin);
  if (twin.length !== enGroup.length) return null; // drifted; do not guess
  const posInOrigin = enEntries
    .slice(0, firstIndex)
    .filter((e) => e.origin === origin).length;
  return twin[posInOrigin]?.anchor ?? null;
}

/** Decide the localized anchor for a broken (target, anchor) pair from the two
 *  anchor lists, the explicit-id aliases and the slugs those headings share.
 *  Exported so the decision ladder can be tested without a repository page. */
export function resolveLocalizedAnchor(
  enEntries: AnchorEntry[],
  targetEntries: AnchorEntry[],
  anchor: string,
  explicitAliases: Map<string, string>,
  ambiguousAliases: Set<string>
): string | null {
  const targetAnchors = targetEntries.map((e) => e.anchor);
  if (targetAnchors.includes(anchor)) return null; // already fine

  const enAnchors = enEntries.map((e) => e.anchor);

  // A link written against the localized text slug of an explicit-id heading
  // (`#обновить-comfyui` for `## Обновить ComfyUI {#update-comfyui}`) is dead
  // on the page; point it at the explicit id — but only when the English source
  // has no anchor of its own with that fragment. `#chat` is both the text slug
  // of `### Chat {#ClaudeNode}` and the real anchor of `### Chat`: the real
  // heading wins, otherwise the repair resolves to the wrong section.
  const aliased = explicitAliases.get(anchor);
  if (aliased && !enAnchors.includes(anchor)) return aliased;

  if (enAnchors.length === 0 || enAnchors.length !== targetAnchors.length) {
    return null; // structure drifted; do not guess
  }

  // Pair anchors per origin file, not by flat index: a locale may import the
  // same snippet set in a different order, which shifts every later index onto
  // an unrelated section.
  const mapped = localizedAnchorFor(enEntries, targetEntries, anchor);
  if (mapped !== undefined) return mapped; // null = drifted; do not guess

  // Two explicit-id headings share this text slug: the positional map above
  // had no English anchor to pair it with, and the normalization fallback would
  // silently pick one of the conflicting ids. Leave it for manual review.
  if (ambiguousAliases.has(anchor)) return null;

  // Fallback: hyphen/underscore drift (e.g. link `#validate-inputs` but the
  // heading `VALIDATE_INPUTS` slugs to `validate_inputs`). Only accept when
  // exactly one target anchor normalizes to the same token sequence; multiple
  // candidates (e.g. both `foo-bar` and `foo_bar` exist) are ambiguous.
  const norm = (s: string) => s.replace(/_/g, "-");
  const want = norm(anchor);
  const matches = targetAnchors.filter((cand) => norm(cand) === want);
  return matches.length === 1 ? matches[0] : null;
}

/** Find the correct localized anchor for a broken (target, anchor) pair, or
 *  null when it cannot be determined automatically. */
export function suggestAnchorFix(target: string, anchor: string): string | null {
  const explicitAliases = new Map<string, string>();
  const ambiguousAliases = new Set<string>();
  const targetEntries = collectAnchorEntries(target, explicitAliases, ambiguousAliases);
  if (targetEntries.some((e) => e.anchor === anchor)) return null; // already fine

  const enPath = englishPathFor(target);
  const enEntries =
    enPath && existsSync(join(REPO_ROOT, enPath)) ? collectAnchorEntries(enPath) : [];
  return resolveLocalizedAnchor(
    enEntries,
    targetEntries,
    anchor,
    explicitAliases,
    ambiguousAliases
  );
}

export interface FixStats {
  scanned: number;
  fixed: number;
  unresolved: number;
  issues: AnchorIssue[];
}

/** Scan and fix broken anchors across translated pages/snippets. */
export async function fixAnchorSlugs(opts: {
  langs?: LangConfig[];
  snippetsMode?: boolean;
  pagesOnly?: boolean;
  fileArgs?: string[];
  dryRun?: boolean;
}): Promise<FixStats> {
  const { dryRun = false, snippetsMode = false, pagesOnly = false, fileArgs = [] } = opts;
  const langs = opts.langs ?? config.languages;

  // collect translated files to scan
  const files: string[] = [];
  const dirs: string[] = [];
  for (const lang of langs) {
    if (snippetsMode) dirs.push(lang.snippets_dir);
    else if (pagesOnly) dirs.push(lang.dir);
    else dirs.push(lang.dir, lang.snippets_dir); // default: pages + snippets
  }
  const explicit = fileArgs
    .map((f) => f.replace(/^\//, ""))
    .filter((f) => isTranslatedPath(f));

  if (explicit.length > 0) {
    files.push(...explicit);
  } else {
    for (const dir of dirs) {
      const abs = join(REPO_ROOT, dir);
      if (!existsSync(abs)) continue;
      const walk = (d: string) => {
        for (const entry of require("fs").readdirSync(d, { withFileTypes: true })) {
          const p = join(d, entry.name);
          if (entry.isDirectory()) walk(p);
          else if (entry.name.endsWith(".mdx") || entry.name.endsWith(".md")) files.push(relative(REPO_ROOT, p));
        }
      };
      walk(abs);
    }
  }

  const stats: FixStats = { scanned: 0, fixed: 0, unresolved: 0, issues: [] };
  const byFile = new Map<string, AnchorFix[]>();

  for (const f of files) {
    const issues = scanFileForAnchorIssues(f);
    if (issues.length === 0) continue;
    stats.scanned++;
    for (const issue of issues) {
      const fix = suggestAnchorFix(issue.target, issue.anchor);
      if (fix) {
        stats.fixed++;
      } else {
        stats.unresolved++;
      }
      if (!byFile.has(f)) byFile.set(f, []);
      byFile.get(f)!.push({ ...issue, fix });
    }
  }

  if (dryRun) {
    for (const [f, items] of byFile) {
      for (const it of items) {
        const status = it.fix ? "FIX" : "MANUAL";
        console.log(`[${status}] ${f}:${it.line} #${it.anchor} → ${it.fix ?? "(needs manual)"}`);
      }
    }
  } else {
    for (const [f, items] of byFile) {
      const full = join(REPO_ROOT, f);
      const lines = (await readFile(full, "utf-8")).split("\n");
      // Rewrite the URL at the column the scanner validated, right to left so
      // earlier edits on the same line do not shift later ones.
      const fixable = items.filter((it) => it.fix).sort((a, b) => b.col - a.col);
      for (const it of fixable) {
        const next = applyAnchorFix(lines[it.line - 1], it);
        if (next === null) {
          console.warn(`  ! pattern not found: ${f}:${it.line} (${it.url})`);
          stats.fixed--;
          stats.unresolved++;
          it.fix = null;
          continue;
        }
        lines[it.line - 1] = next;
      }
      await writeFile(full, lines.join("\n"));
    }
    for (const [f, items] of byFile) {
      for (const it of items) {
        if (it.fix) {
          console.log(`[FIX] ${f}:${it.line} #${it.anchor} → #${it.fix}`);
        } else {
          console.log(`[MANUAL] ${f}:${it.line} #${it.anchor} (target ${it.target})`);
        }
      }
    }
  }
  return stats;
}

function parseLangArg(args: string[]): LangConfig[] {
  try {
    return parseLangArgFromConfig(args, config.languages) as LangConfig[];
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const snippetsMode = args.includes("--snippets") || args.includes("--snippets-only");
  const pagesOnly = args.includes("--pages-only") || args.includes("--no-snippets");
  const langs = parseLangArg(args);
  const fileArgs = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--lang");

  const stats = await fixAnchorSlugs({ langs, snippetsMode, pagesOnly, fileArgs, dryRun });
  console.log(
    `\nAnchor fix: ${stats.fixed} fixed, ${stats.unresolved} need manual review, ${stats.scanned} file(s) scanned.`
  );
  if (stats.unresolved > 0) {
    console.log("Run with --dry-run to list unresolved links for manual review.");
    process.exit(1);
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
