#!/usr/bin/env bun
/**
 * Collect What's New candidates: every PR merged into main inside an edition
 * window, with the English pages it added or changed.
 *
 * This script does the deterministic half of the docs-whats-new skill
 * (.cursor/skills/docs-whats-new/SKILL.md). It assigns PRs to the window by
 * merge date in Pacific time, filters out paths and PRs that never belong on
 * the page, tags each page by product area, and checks whether a page is
 * really new (first commit inside the window, and in the nav). The model reads
 * the JSON and writes the prose; it never decides the window or the dates.
 *
 * Main is squash-merged, so each first-parent commit is one PR and its
 * committer date is the merge date.
 *
 * Usage:
 *   bun .github/scripts/whats-new/collect.ts [--since YYYY-MM-DD] [--until YYYY-MM-DD]
 *                                           [--ref main] [--out file.json]
 *
 *   --since  first day of the window. Default: the day after the newest edition
 *            date in whats-new/index.mdx (labels read "Dec 2, 2026 · Desktop").
 *   --until  last day of the window, inclusive. Default: today in Pacific time.
 *   --ref    branch to read merges from. Default: main.
 *   --out    write the JSON here instead of stdout.
 *
 * Runs under bun or node >= 23 (plain type-strippable TypeScript).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const TZ = "America/Los_Angeles";
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const PAGE = "whats-new/index.mdx";
const LOCALES = ["ja", "zh", "ko", "es", "ru", "fr"];

/** English paths that never appear on the page. */
const EXCLUDED_PATHS: RegExp[] = [
  /^snippets\//,
  /^built-in-nodes\//,
  /^development\/comfy-router\/models\//,
  /(^|\/)api-reference\//,
  /^catalog\//,
  /^changelog\//,
  /^whats-new\//,
];

/** PR titles that are noise. The first match is the skip reason. */
const NOISE_TITLES: { re: RegExp; reason: string }[] = [
  { re: /^chore(\(.*?\))?:/i, reason: "chore sync" },
  { re: /^i18n(\(.*?\))?:/i, reason: "i18n" },
  { re: /translat/i, reason: "translation" },
  { re: /built-in node/i, reason: "built-in node sync" },
  { re: /sync partner node rates|pricing.*sync|sync.*pricing/i, reason: "pricing-rate sync" },
  { re: /improve page titles and meta descriptions/i, reason: "titles and descriptions batch" },
  { re: /^(ci|build|test)(\(.*?\))?:/i, reason: "CI or tooling" },
  { re: /\b(typo|typos|anchor|anchors|broken link|fix links?)\b/i, reason: "typo, anchor or link fix" },
  { re: /^changelog(\(.*?\))?:/i, reason: "changelog (has its own page)" },
  { re: /^cms(\(.*?\))?:/i, reason: "CMS pipeline" },
];

/** First match wins, so put the specific Cloud and Desktop paths first. */
const TAG_RULES: { re: RegExp; tag: string }[] = [
  { re: /^installation\/desktop\//, tag: "Comfy Desktop" },
  { re: /^cloud\//, tag: "Comfy Cloud" },
  { re: /^get_started\/cloud/, tag: "Comfy Cloud" },
  { re: /^development\/(deploy|serverless|cloud)\//, tag: "Comfy Cloud" },
  { re: /^interface\/credits/, tag: "Comfy Cloud" },
  { re: /^agent-tools\/in-app-agent/, tag: "Comfy Cloud" },
  { re: /^development\/(comfy-router|api-development|comfyui-server|comfy-api|run-workflows)\//, tag: "Developers" },
  { re: /^agent-tools\/(mcp|partner-mcp|cli|skills)/, tag: "Developers" },
  { re: /^(rankings|comfy-cli|registry|custom-nodes)\//, tag: "Developers" },
  { re: /^tutorials\/basic\//, tag: "ComfyUI" },
  { re: /^tutorials\//, tag: "Models" },
  { re: /^(interface|basic-concepts|installation|manager|troubleshooting|get_started)\//, tag: "ComfyUI" },
];

type Args = { since?: string; until?: string; ref: string; out?: string };

function parseArgs(argv: string[]): Args {
  const args: Args = { ref: "main" };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    const val = argv[i + 1];
    if (key === "--since") args.since = val;
    else if (key === "--until") args.until = val;
    else if (key === "--ref") args.ref = val;
    else if (key === "--out") args.out = val;
    else throw new Error(`Unknown argument: ${key}`);
    i++;
  }
  for (const d of [args.since, args.until]) {
    if (d !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Bad date: ${d}`);
  }
  return args;
}

function git(args: string[]): string {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, TZ },
  });
}

function gitOrNull(args: string[]): string | null {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function todayPacific(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Newest edition date on the page, read from labels like "Dec 2, 2026 · Desktop". */
export function newestEditionDate(mdx: string): string | null {
  let newest: string | null = null;
  for (const m of mdx.matchAll(/<Update\s[^>]*label="([A-Z][a-z]{2} \d{1,2}, \d{4})/g)) {
    const d = new Date(`${m[1]} 12:00 UTC`);
    if (Number.isNaN(d.getTime())) continue;
    const iso = d.toISOString().slice(0, 10);
    if (!newest || iso > newest) newest = iso;
  }
  return newest;
}

export function isEnglishCandidate(path: string): boolean {
  if (!path.endsWith(".mdx")) return false;
  if (LOCALES.includes(path.split("/")[0])) return false;
  return !EXCLUDED_PATHS.some((re) => re.test(path));
}

export function noiseReason(title: string): string | null {
  return NOISE_TITLES.find((n) => n.re.test(title))?.reason ?? null;
}

export function tagFor(path: string): string | null {
  return TAG_RULES.find((r) => r.re.test(path))?.tag ?? null;
}

function frontmatter(src: string | null): { title: string | null; description: string | null } {
  const fm = src?.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const field = (name: string) => {
    const raw = fm.match(new RegExp(`^${name}:\\s*(.*)$`, "m"))?.[1]?.trim();
    return raw ? raw.replace(/^(["'])(.*)\1$/, "$2") : null;
  };
  return { title: field("title"), description: field("description") };
}

function navHas(docsJson: string | null, slug: string): boolean {
  return docsJson?.includes(`"${slug}"`) ?? false;
}

/** name-status with renames, parsed from -z output. */
function changedFiles(sha: string): { status: string; path: string; from?: string }[] {
  const out = git(["diff", "--name-status", "-M", "-z", `${sha}^`, sha]).split("\0");
  const files: { status: string; path: string; from?: string }[] = [];
  for (let i = 0; i < out.length - 1; ) {
    const status = out[i++];
    if (status.startsWith("R") || status.startsWith("C")) {
      const from = out[i++];
      files.push({ status: status[0], path: out[i++], from });
    } else {
      files.push({ status, path: out[i++] });
    }
  }
  return files;
}

function lineCounts(sha: string): Map<string, { added: number; deleted: number }> {
  const counts = new Map<string, { added: number; deleted: number }>();
  const out = git(["diff", "--numstat", "-M", "-z", `${sha}^`, sha]).split("\0");
  for (let i = 0; i < out.length - 1; ) {
    const [a, d, p] = out[i++].split("\t");
    const path = p === "" ? (i++, out[i++]) : p; // rename: "a\td\t" then old\0new\0
    counts.set(path, { added: Number(a) || 0, deleted: Number(d) || 0 });
  }
  return counts;
}

/** Date and PR of the commit that first added a path on ref, following renames. */
function firstAdded(ref: string, path: string): { date: string; sha: string } | null {
  const out = gitOrNull([
    "log", ref, "--follow", "--diff-filter=A", "--format=%H\t%cd",
    `--date=format-local:%Y-%m-%d`, "--", path,
  ]);
  const last = out?.trim().split("\n").filter(Boolean).pop();
  if (!last) return null;
  const [sha, date] = last.split("\t");
  return { sha: sha.slice(0, 9), date };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const pagePath = join(ROOT, PAGE);
  let since = args.since;
  if (!since) {
    const newest = existsSync(pagePath) ? newestEditionDate(readFileSync(pagePath, "utf8")) : null;
    if (!newest) throw new Error(`No edition found in ${PAGE}. Pass --since YYYY-MM-DD.`);
    since = addDays(newest, 1);
  }
  const until = args.until ?? todayPacific();
  if (since > until) throw new Error(`Empty window: ${since} is after ${until}.`);

  const log = git([
    "log", "--first-parent", args.ref, "--format=%H\t%cd\t%s",
    "--date=format-local:%Y-%m-%d", `--since=${addDays(since, -2)}`,
  ]);
  const commits = log.trim().split("\n").filter(Boolean).map((line) => {
    const [sha, date, ...rest] = line.split("\t");
    const subject = rest.join("\t");
    const pr = subject.match(/\(#(\d+)\)\s*$/)?.[1];
    return { sha, date, subject, pr: pr ? Number(pr) : null };
  }).filter((c) => c.date >= since && c.date <= until).reverse();

  const prs: unknown[] = [];
  const skipped: { pr: number | null; sha: string; mergedOn: string; title: string; reason: string }[] = [];

  for (const c of commits) {
    const title = c.subject.replace(/\s*\(#\d+\)\s*$/, "");
    const files = changedFiles(c.sha);
    const english = files.filter((f) => isEnglishCandidate(f.path) && f.status !== "D");
    const noise = noiseReason(title);
    const base = { pr: c.pr, sha: c.sha.slice(0, 9), mergedOn: c.date, title };

    if (english.length === 0) {
      skipped.push({ ...base, reason: noise ?? "no English pages changed" });
      continue;
    }
    // A noisy PR is only kept when it adds a page the nav also gained.
    const docsBefore = gitOrNull(["show", `${c.sha}^:docs.json`]);
    const docsAfter = gitOrNull(["show", `${c.sha}:docs.json`]);
    const counts = lineCounts(c.sha);

    const pages = english.map((f) => {
      const slug = f.path.replace(/\.mdx$/, "");
      const src = gitOrNull(["show", `${c.sha}:${f.path}`]);
      const first = f.status === "A" ? firstAdded(args.ref, f.path) : null;
      const gainedNav = navHas(docsAfter, slug) && !navHas(docsBefore, slug);
      const inNav = navHas(docsAfter, slug);
      const existedBefore =
        f.status === "A" && first !== null && first.date < since;
      return {
        path: f.path,
        url: `https://docs.comfy.org/${slug}`,
        status: f.status, // A, M or R
        renamedFrom: f.from,
        lines: counts.get(f.path) ?? null,
        tag: tagFor(f.path),
        inNav,
        gainedNav,
        firstAdded: first,
        // "new" still needs a human or model to confirm from the diff.
        suggested: f.status === "A" && inNav && !existedBefore ? "New" : "Updated?",
        ...frontmatter(src),
      };
    });

    if (noise && !pages.some((p) => p.status === "A" && p.gainedNav)) {
      skipped.push({ ...base, reason: noise });
      continue;
    }
    prs.push({ ...base, noiseTitle: noise, filesChanged: files.length, pages });
  }

  const result = {
    window: { since, until, timezone: TZ },
    ref: args.ref,
    head: git(["rev-parse", "--short=9", args.ref]).trim(),
    generatedAt: new Date().toISOString(),
    counts: { merged: commits.length, candidates: prs.length, skipped: skipped.length },
    prs,
    skipped,
  };
  const json = JSON.stringify(result, null, 2) + "\n";
  if (args.out) writeFileSync(args.out, json);
  else process.stdout.write(json);
}

if (import.meta.main ?? process.argv[1]?.endsWith("collect.ts")) main();
