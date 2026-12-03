#!/usr/bin/env bun
/**
 * Collect What's New candidates, week by week: every PR merged into main in
 * each week, with the English pages it added or changed, plus the Comfy Router
 * models whose pages were added or removed that week.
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
 * Editions are weekly, Sunday to Saturday, labelled with the week's Sunday
 * ("Nov 22, 2026 · Cloud"). A week published before it ended carries
 * "(in progress)" in its description; the next run collects that week again
 * so the agent can replace its blocks.
 *
 * Router model pages (development/comfy-router/models/**) are generated from
 * the Comfy-Org/cloud catalog and land through the `chore: sync` PRs. They are
 * reported per week as the net change in the models tree (added and removed
 * models), not per PR.
 *
 * Usage:
 *   bun .github/scripts/whats-new/collect.ts [--since YYYY-MM-DD] [--until YYYY-MM-DD]
 *                                           [--ref main] [--out file.json]
 *
 *   --since  first day of the window. Default: the newest edition's week if it
 *            was published in progress, else the week after it.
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

const ROUTER_MODELS = "development/comfy-router/models";

/** English paths that never appear on the page as items (Router models are reported per week). */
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

export const TAGS = ["ComfyUI", "Comfy Desktop", "Comfy Cloud", "Comfy Router"];

/** First match wins. Everything else is ComfyUI. */
const TAG_RULES: { re: RegExp; tag: string }[] = [
  { re: /^installation\/desktop\//, tag: "Comfy Desktop" },
  { re: /^development\/comfy-router\//, tag: "Comfy Router" },
  { re: /^rankings\//, tag: "Comfy Router" },
  { re: /^cloud\//, tag: "Comfy Cloud" },
  { re: /^get_started\/cloud/, tag: "Comfy Cloud" },
  { re: /^development\/(deploy|serverless|cloud|api-development|comfy-api|run-workflows)\//, tag: "Comfy Cloud" },
  { re: /^interface\/credits/, tag: "Comfy Cloud" },
  { re: /^agent-tools\//, tag: "Comfy Cloud" },
  { re: /^(account|support)\//, tag: "Comfy Cloud" },
];

/** Sub-sections inside the ComfyUI block, first match wins. */
const COMFYUI_SECTIONS: { re: RegExp; section: string }[] = [
  { re: /^tutorials\/partner-nodes\//, section: "Partner Nodes" },
  { re: /^tutorials\/basic\//, section: "Using ComfyUI" },
  { re: /^tutorials\//, section: "Open models" },
  { re: /^(custom-nodes|registry|comfy-cli|development)\//, section: "Custom nodes and tools" },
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

/** Newest edition on the page: its week's Sunday, read from labels like "Nov 22, 2026 · Cloud". */
export function newestEdition(mdx: string): { week: string; inProgress: boolean } | null {
  let newest: { week: string; inProgress: boolean } | null = null;
  for (const m of mdx.matchAll(/<Update\s[^>]*label="([A-Z][a-z]{2} \d{1,2}, \d{4})[^"]*"\s+description="([^"]*)"/g)) {
    const d = new Date(`${m[1]} 12:00 UTC`);
    if (Number.isNaN(d.getTime())) continue;
    const week = d.toISOString().slice(0, 10);
    if (!newest || week > newest.week) newest = { week, inProgress: /in progress/i.test(m[2]) };
  }
  return newest;
}

/** Router model pages at a commit: "provider/model" -> page title. */
function routerModels(sha: string): Map<string, string> {
  const out = gitOrNull(["ls-tree", "-r", "--name-only", sha, ROUTER_MODELS]) ?? "";
  const models = new Map<string, string>();
  for (const path of out.split("\n")) {
    const m = path.match(/^development\/comfy-router\/models\/([^/]+\/[^/]+)\/code\.mdx$/);
    if (m) models.set(m[1], path);
  }
  return models;
}

/** Provider display names from the generated catalog page ("## Black Forest Labs" above its links). */
function providerNames(sha: string): Map<string, string> {
  const src = gitOrNull(["show", `${sha}:development/comfy-router/models.mdx`]) ?? "";
  const names = new Map<string, string>();
  let heading: string | null = null;
  for (const line of src.split("\n")) {
    const h = line.match(/^## (.+)$/);
    if (h) heading = h[1].trim() === "Find by output" ? null : h[1].trim();
    const l = line.match(/\(\/development\/comfy-router\/models\/([^/]+)\//);
    if (heading && l && !names.has(l[1])) names.set(l[1], heading);
  }
  return names;
}

function routerChanges(baseSha: string | null, endSha: string) {
  const before = baseSha ? routerModels(baseSha) : new Map<string, string>();
  const after = routerModels(endSha);
  const providers = new Map([...(baseSha ? providerNames(baseSha) : []), ...providerNames(endSha)]);
  const describe = (sha: string, id: string, path: string) => {
    const fm = gitOrNull(["show", `${sha}:${path}`]) ?? "";
    const name = fm.match(/^sidebarTitle:\s*"?(.*?)"?\s*$/m)?.[1] ?? id.split("/")[1];
    const provider = id.split("/")[0];
    // live: the page still exists in the working tree (a later sync can rename or drop it).
    return { id, name, provider: providers.get(provider) ?? provider, path: path.replace(/\.mdx$/, ""), live: existsSync(join(ROOT, path)) };
  };
  return {
    added: [...after].filter(([id]) => !before.has(id)).map(([id, p]) => describe(endSha, id, p)),
    removed: baseSha ? [...before].filter(([id]) => !after.has(id)).map(([id, p]) => describe(baseSha, id, p)) : [],
  };
}

export function isEnglishCandidate(path: string): boolean {
  if (!path.endsWith(".mdx")) return false;
  if (LOCALES.includes(path.split("/")[0])) return false;
  return !EXCLUDED_PATHS.some((re) => re.test(path));
}

export function noiseReason(title: string): string | null {
  return NOISE_TITLES.find((n) => n.re.test(title))?.reason ?? null;
}

export function tagFor(path: string): string {
  return TAG_RULES.find((r) => r.re.test(path))?.tag ?? "ComfyUI";
}

export function sectionFor(path: string): string | null {
  if (tagFor(path) !== "ComfyUI") return null;
  return COMFYUI_SECTIONS.find((r) => r.re.test(path))?.section ?? "Using ComfyUI";
}

/** Sunday that starts the week containing an ISO date. */
export function weekStart(iso: string): string {
  const day = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return addDays(iso, -day);
}

function frontmatter(src: string | null): { title: string | null; description: string | null } {
  const fm = src?.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const lines = fm.split("\n");
  const field = (name: string) => {
    const i = lines.findIndex((l) => l.startsWith(`${name}:`));
    if (i < 0) return null;
    const raw = lines[i].slice(name.length + 1).trim();
    // Block scalars (description: >- or |) continue on the indented lines below.
    if (/^[>|][-+]?$/.test(raw)) {
      const body: string[] = [];
      for (const l of lines.slice(i + 1)) {
        if (l.trim() !== "" && !/^\s/.test(l)) break;
        body.push(l.trim());
      }
      const text = raw.startsWith(">") ? body.filter(Boolean).join(" ") : body.join("\n").trim();
      return text || null;
    }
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
    const newest = existsSync(pagePath) ? newestEdition(readFileSync(pagePath, "utf8")) : null;
    if (!newest) throw new Error(`No edition found in ${PAGE}. Pass --since YYYY-MM-DD.`);
    since = newest.inProgress ? newest.week : addDays(newest.week, 7);
  }
  since = weekStart(since);
  const today = todayPacific();
  const until = args.until ?? today;
  if (since > until) throw new Error(`Empty window: ${since} is after ${until}.`);

  const log = git([
    "log", "--first-parent", args.ref, "--format=%H\t%cd\t%s",
    "--date=format-local:%Y-%m-%d", `--since=${addDays(since, -10)}`,
  ]);
  const commits = log.trim().split("\n").filter(Boolean).map((line) => {
    const [sha, date, ...rest] = line.split("\t");
    const subject = rest.join("\t");
    const pr = subject.match(/\(#(\d+)\)\s*$/)?.[1];
    return { sha, date, subject, pr: pr ? Number(pr) : null };
  }).reverse();
  const allCommits = commits.slice();
  commits.splice(0, commits.length, ...allCommits.filter((c) => c.date >= since && c.date <= until));

  const prs: unknown[] = [];
  const skipped: { pr: number | null; sha: string; mergedOn: string; title: string; reason: string }[] = [];

  for (const c of commits) {
    const title = c.subject.replace(/\s*\(#\d+\)\s*$/, "");
    const files = changedFiles(c.sha);
    const english = files.filter((f) => isEnglishCandidate(f.path) && f.status !== "D");
    const noise = noiseReason(title);
    const base = { pr: c.pr, sha: c.sha.slice(0, 9), mergedOn: c.date, week: weekStart(c.date), title };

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
      const gainedNav = navHas(docsAfter, slug) && !navHas(docsBefore, slug);
      const inNav = navHas(docsAfter, slug);
      // A page can be added in one PR and published (put in the nav) in a later one.
      const first = f.status === "A" || gainedNav ? firstAdded(args.ref, f.path) : null;
      const addedInWindow = first !== null && first.date >= since;
      const isNew = inNav && (f.status === "A" || gainedNav) && addedInWindow;
      return {
        path: f.path,
        url: `https://docs.comfy.org/${slug}`,
        status: f.status, // A, M or R
        renamedFrom: f.from,
        lines: counts.get(f.path) ?? null,
        tag: tagFor(f.path),
        section: sectionFor(f.path),
        inNav,
        gainedNav,
        firstAdded: first,
        // "new" still needs a human or model to confirm from the diff.
        suggested: isNew ? "New" : "Updated?",
        ...frontmatter(src),
      };
    });

    if (noise && !pages.some((p) => p.suggested === "New")) {
      skipped.push({ ...base, reason: noise });
      continue;
    }
    prs.push({ ...base, noiseTitle: noise, filesChanged: files.length, pages });
  }

  // One entry per Sunday-to-Saturday week, with the Router model changes for it.
  const weeks = [];
  for (let start = since; start <= until; start = addDays(start, 7)) {
    const end = addDays(start, 6) < until ? addDays(start, 6) : until;
    // Compare the tree before the week's first merge with the tree after its last one.
    const inWeek = commits.filter((c) => c.date >= start && c.date <= end);
    const base = inWeek.length ? gitOrNull(["rev-parse", "--verify", "-q", `${inWeek[0].sha}^`])?.trim() || null : null;
    const last = inWeek.at(-1)?.sha;
    weeks.push({
      start,
      end,
      inProgress: end < addDays(start, 6),
      prs: (prs as { week: string; pr: number | null }[]).filter((p) => p.week === start).map((p) => p.pr),
      router: last && base ? routerChanges(base, last) : { added: [], removed: [] },
    });
  }

  const result = {
    window: { since, until, timezone: TZ },
    weeks,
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
