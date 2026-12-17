import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadI18nConfig, REPO_ROOT } from "./i18n-config.mjs";
import { checkLinkBoundaries } from "./link-boundaries.ts";

// Ordinary PRs only own their translated files. Changes to the audit itself
// exercise the full corpus, as do pushes to main and manual local runs.
export function auditScope(paths: string[]): Set<string> | undefined {
  if (paths.some((p) => p === ".github/workflows/translated-link-boundaries.yml" ||
    p === ".github/scripts/i18n/translation-config.json" || p === ".github/scripts/i18n/i18n-config.mjs" ||
    /^\.github\/scripts\/i18n\/[^/]*link-boundaries[^/]*\.ts$/.test(p))) return;
  return new Set(paths);
}

export function scanLinks(root: string, fix: boolean, scope?: Set<string>) {
  let checked = 0, fixed = 0, errors = 0;
  for (const lang of loadI18nConfig().languages) {
    for (const dir of [lang.dir, lang.snippets_dir]) {
      const prefix = dir === lang.dir ? "" : "snippets/";
      for (const file of new Bun.Glob(`${dir}/**/*.{md,mdx}`).scanSync({ cwd: root, onlyFiles: true })) {
        if (scope && !scope.has(file)) continue;
        checked++;
        const path = join(root, file);
        const content = readFileSync(path, "utf8");
        if (!content.includes("://")) continue;
        const en = join(root, prefix + file.slice(dir.length + 1));
        const { text, issues } = checkLinkBoundaries(existsSync(en) ? readFileSync(en, "utf8") : "", content);
        for (const issue of issues) {
          const repaired = fix && issue.fixable;
          if (repaired) fixed++;
          else errors++;
          console.log(`${file}:${issue.line}: ${repaired ? "fixed" : "error"}: ${issue.message}`);
        }
        if (fix && text !== content) writeFileSync(path, text);
      }
    }
  }
  return { checked, fixed, errors };
}

if (import.meta.main) {
  const { LINK_AUDIT_BASE: base, LINK_AUDIT_HEAD: head } = process.env;
  const scope = base && head ? auditScope(execFileSync("git", [
    "diff", "--name-only", "-z", `${base}...${head}`, "--",
  ], { cwd: REPO_ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).split("\0")) : undefined;
  const { checked, fixed, errors } = scanLinks(REPO_ROOT, process.argv.includes("--fix"), scope);
  console.log(`Checked ${checked} localized files. Fixed ${fixed} URL boundaries. Remaining issues: ${errors}.`);
  if (errors) process.exitCode = 1;
}
