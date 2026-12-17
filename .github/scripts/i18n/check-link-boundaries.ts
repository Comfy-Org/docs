import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadI18nConfig, REPO_ROOT } from "./i18n-config.mjs";
import { checkLinkBoundaries } from "./link-boundaries.ts";

export function scanLinks(root: string, fix: boolean) {
  let checked = 0, fixed = 0, errors = 0;
  for (const lang of loadI18nConfig().languages) {
    for (const dir of [lang.dir, lang.snippets_dir]) {
      const prefix = dir === lang.dir ? "" : "snippets/";
      for (const file of new Bun.Glob(`${dir}/**/*.{md,mdx}`).scanSync({ cwd: root, onlyFiles: true })) {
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
  const { checked, fixed, errors } = scanLinks(REPO_ROOT, process.argv.includes("--fix"));
  console.log(`Checked ${checked} localized files. Fixed ${fixed} URL boundaries. Remaining issues: ${errors}.`);
  if (errors) process.exitCode = 1;
}
