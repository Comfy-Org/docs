import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { execFileSync } from "child_process";
import { findDrift, loadDriftTable, stripCode } from "./check-glossary-drift.mjs";
import { loadI18nConfig } from "./i18n-config.mjs";

const B = "`";

const zhTable = new Map([
  ["标头", { preferred: "请求头 / 响应头", paths: null }],
  ["额度余额", { preferred: "积分余额", paths: null }],
]);

describe("stripCode", () => {
  test("blanks fenced blocks and inline code but keeps line numbers", () => {
    const text = ["prose 标头", "```json", '"标头": 1', "```", "`标头` tail"].join("\n");
    const stripped = stripCode(text).split("\n");
    expect(stripped).toHaveLength(5);
    expect(stripped[0]).toContain("标头");
    expect(stripped[2]).not.toContain("标头");
    expect(stripped[4]).not.toContain("标头");
  });

  test("a longer fence is not closed by a shorter one inside it", () => {
    const text = ["````md", "```", "标头", "```", "````", "标头"].join("\n");
    const stripped = stripCode(text).split("\n");
    expect(stripped[2]).not.toContain("标头");
    expect(stripped[5]).toContain("标头");
  });

  test("tilde fences are masked too", () => {
    const stripped = stripCode(["~~~", "标头", "~~~"].join("\n")).split("\n");
    expect(stripped[1]).not.toContain("标头");
  });

  test("double-backtick spans are inline code", () => {
    expect(stripCode("``标头``")).not.toContain("标头");
  });

  test("a JSX tag that wraps across lines is masked", () => {
    const text = ["<ResponseField", '  name="openrouter_metadata.endpoints"', ">", "  Endpoint hier."].join("\n");
    const stripped = stripCode(text);
    expect(stripped).not.toContain("endpoints");
    expect(stripped).toContain("Endpoint hier");
  });

  test("frontmatter block-hash keys are masked, description is not", () => {
    const text = [
      "---",
      'title: "Seite"',
      'description: "标头 und Endpoint"',
      "translationSourceHash: abcd1234",
      "translationBlockHashes:",
      '  "Endpoint": abcd1234',
      '  "Endpoints": deadbeef',
      "---",
      "Body 标头",
    ].join("\n");
    const stripped = stripCode(text);
    expect(stripped).not.toContain("Endpoints");
    expect(stripped).toContain("标头 und Endpoint"); // description stays scannable
    expect(stripped).toContain("Body 标头");
  });
});

describe("stripCode review fixes", () => {
  test("inline code is protected before multiline JSX matching", () => {
    const text = [B + "<a" + B, "标头 >"].join("\n");
    const stripped = stripCode(text).split("\n");
    expect(stripped[1]).toContain("标头");
    expect(findDrift(text, zhTable)).toHaveLength(1);
  });

  test("multiline JSX tags outside inline code are still masked", () => {
    const text = ["<ResponseField", '  name="openrouter_metadata.endpoints"', ">", "  Endpoint hier."].join("\n");
    const stripped = stripCode(text);
    expect(stripped).not.toContain("endpoints");
    expect(stripped).toContain("Endpoint hier");
  });

  test("a shorter opener does not close inside a longer backtick run", () => {
    // The single-backtick opener never closes on the double run, so 标头 is prose.
    const text = "aa" + B + "标头" + B + B;
    expect(stripCode(text)).toContain("标头");
    expect(findDrift(text, zhTable)).toHaveLength(1);
    // The single-backtick opener is literal; `` 标头 `` is the code span.
    expect(stripCode(B + "a" + B + B + " 标头 " + B + B)).not.toContain("标头");
    // Equal-length runs close: the span runs through the inner double run.
    const span = B + "a" + B + B + "b" + B + " 标头 " + B + "c" + B;
    const stripped = stripCode(span);
    expect(stripped).not.toContain("b");
    expect(stripped).toContain("标头");
    expect(stripCode(B + B + "x" + B + B + B + " 标头 " + B + B)).not.toContain("标头");
  });

  test("an unmatched backtick run stays literal", () => {
    expect(stripCode(B + "x" + B + B + " 标头")).toContain("标头");
  });

  test("fenced code inside a blockquote is masked", () => {
    const text = ["> " + B.repeat(3), "> Endpoint", "> " + B.repeat(3), "Endpoint"].join("\n");
    const stripped = stripCode(text).split("\n");
    expect(stripped[1]).not.toContain("Endpoint");
    expect(stripped[3]).toContain("Endpoint");
  });

  test("blockquote fences without a space, nested, and tilde fences are masked", () => {
    for (const text of [
      [">" + B.repeat(3), ">Endpoint", ">" + B.repeat(3)].join("\n"),
      ["> > " + B.repeat(3), "> > Endpoint", "> > " + B.repeat(3)].join("\n"),
      ["> ~~~", "> Endpoint", "> ~~~"].join("\n"),
      ["> " + B.repeat(4), "> " + B.repeat(3), "> Endpoint", "> " + B.repeat(4)].join("\n"),
    ]) {
      expect(stripCode(text)).not.toContain("Endpoint");
    }
  });

  test("a fence opened in a blockquote ends when the quote ends", () => {
    const text = ["> " + B.repeat(3), "> Endpoint", "Endpoint"].join("\n");
    const stripped = stripCode(text).split("\n");
    expect(stripped[1]).not.toContain("Endpoint");
    expect(stripped[2]).toContain("Endpoint");
  });

  test("normal fences still mask their content and release after the closer", () => {
    const text = [B.repeat(3), "Endpoint", B.repeat(3), "Endpoint"].join("\n");
    const stripped = stripCode(text).split("\n");
    expect(stripped[1]).not.toContain("Endpoint");
    expect(stripped[3]).toContain("Endpoint");
  });

  test("a link destination with balanced parentheses is masked completely", () => {
    const table = new Map([["endpoint", { preferred: "Endpunkt", paths: null }]]);
    const text = "[a](https://x.dev/a_(b)Endpoint)";
    expect(stripCode(text)).not.toContain("Endpoint");
    expect(findDrift(text, table, "de/x.mdx")).toHaveLength(0);
    expect(stripCode("![a](img_(1)Endpoint.png)")).not.toContain("Endpoint");
    expect(stripCode('[a](<https://x.dev/a(b)Endpoint>) tail')).not.toContain("Endpoint");
  });

  test("CRLF fences are masked, including inside blockquotes", () => {
    const table = new Map([["endpoint", { preferred: "Endpunkt", paths: null }]]);
    const crlf = ["```", "Endpoint", "```", "Endpoint"].join("\r\n");
    expect(findDrift(crlf, table).map((h) => h.line)).toEqual([4]);
    const quoted = ["> ```", "> Endpoint", "> ```", "Endpoint"].join("\r\n");
    expect(findDrift(quoted, table).map((h) => h.line)).toEqual([4]);
  });

  test("a trailing backslash does not skip a JSX attribute closing quote", () => {
    const table = new Map([["标头", { preferred: "请求头", paths: null }]]);
    const text = '<span title="C:\\" data-x="`">标头</span> `code`';
    expect(findDrift(text, table).map((h) => h.variant)).toEqual(["标头"]);
  });

  test("an apostrophe inside a JSX expression does not open a quote", () => {
    const table = new Map([["标头", { preferred: "请求头", paths: null }]]);
    const text = "<Comp x={`it's`}> 标头 'later' >";
    expect(stripCode(text)).toContain("标头");
    expect(findDrift(text, table).map((h) => h.variant)).toEqual(["标头"]);
  });

  test("a quoted > inside a JSX attribute does not end the tag early", () => {
    const table = new Map([["标头", { preferred: "请求头", paths: null }]]);
    const text = '<span title="`>`">标头</span> `code`';
    expect(findDrift(text, table).map((h) => h.variant)).toEqual(["标头"]);
    expect(stripCode(text)).toContain("标头");
  });

  test("a backtick inside a JSX attribute does not hide prose between tags", () => {
    const table = new Map([["标头", { preferred: "请求头", paths: null }]]);
    const text = '<span title="`">标头</span> `code`';
    expect(findDrift(text, table).map((h) => h.variant)).toEqual(["标头"]);
    expect(stripCode(text)).toContain("标头");
  });

  test("link text stays scannable and text after the link is kept", () => {
    const table = new Map([["endpoint", { preferred: "Endpunkt", paths: null }]]);
    expect(findDrift("[Endpoint](https://x.dev/a_(b))", table, "de/x.mdx")).toHaveLength(1);
    expect(stripCode("[a](https://x.dev/a_(b)) Endpoint")).toContain("Endpoint");
    expect(stripCode('[a](https://x.dev "t") Endpoint')).toContain("Endpoint");
  });
});

describe("findDrift", () => {
  test("reports every occurrence with a line number and the preferred form", () => {
    const text = ["## 请求头", "两者都用标头。", "又一处标头。"].join("\n");
    const hits = findDrift(text, zhTable);
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ line: 2, variant: "标头", preferred: "请求头 / 响应头" });
    expect(hits[1].line).toBe(3);
  });

  test("a page already using the standard form is silent", () => {
    expect(findDrift("## 请求头\n\n响应头与请求头。", zhTable)).toHaveLength(0);
  });

  test("an empty table means no opinion", () => {
    expect(findDrift("标头 everywhere 标头", new Map())).toHaveLength(0);
  });

  test("ignores JSX attribute values (API field names stay English)", () => {
    const table = new Map([["endpoint", { preferred: "Endpunkt", paths: null }]]);
    const text = '<ResponseField name="openrouter_metadata.endpoints" type="object">\n  Endpoint einer Anfrage.\n</ResponseField>';
    const hits = findDrift(text, table, "de/x.mdx");
    expect(hits).toHaveLength(1);
    expect(hits[0].line).toBe(2);
  });

  test("ignores a variant inside a markdown link target", () => {
    const table = new Map([["endpoint", { preferred: "Endpunkt", paths: null }]]);
    expect(findDrift("[Referenz](/de/x/endpoint/limit)", table, "de/x.mdx")).toHaveLength(0);
  });

  test("does not fire inside code fences, even when the variant is a JSON label", () => {
    const text = ['| `标头` | ok |', "```bash", "curl -H '标头: x'", "```"].join("\n");
    expect(findDrift(text, zhTable)).toHaveLength(0);
  });

  test("honours a variant's path scope", () => {
    const table = new Map([
      ["конечная точка", { preferred: "эндпоинт", paths: ["development/comfy-router/"] }],
    ]);
    const text = "Конечная точка диапазона выборки.";
    expect(findDrift(text, table, "ru/built-in-nodes/sampler.mdx")).toHaveLength(0);
    expect(findDrift(text, table, "ru/development/comfy-router/queue.mdx")).toHaveLength(1);
  });
});

describe("loadDriftTable", () => {
  test("reads plain and scoped variants and lowercases the key", () => {
    const dir = mkdtempSync(join(tmpdir(), "drift-"));
    writeFileSync(
      join(dir, "de.json"),
      JSON.stringify({
        variants: { Endpoint: "Endpunkt", "конечная точка": { preferred: "эндпоинт", paths: ["a/"] } },
      })
    );
    const table = loadDriftTable("de", dir);
    expect(table.get("endpoint")).toEqual({ preferred: "Endpunkt", paths: null });
    expect(table.get("конечная точка")).toEqual({ preferred: "эндпоинт", paths: ["a/"] });
  });

  test("a locale without a table is not an error", () => {
    const dir = mkdtempSync(join(tmpdir(), "drift-"));
    expect(loadDriftTable("ko", dir).size).toBe(0);
  });

  test("invalid JSON fails loudly instead of silently passing", () => {
    const dir = mkdtempSync(join(tmpdir(), "drift-"));
    writeFileSync(join(dir, "zh.json"), "{ variants: ");
    expect(() => loadDriftTable("zh", dir)).toThrow(/invalid JSON/);
  });
});

describe("collectFiles range", () => {
  test("--base with --head compares from the merge base, like --base alone", () => {
    const languages = loadI18nConfig().languages;
    // The script resolves the repo root from its own location, so run it from a
    // throwaway repository laid out the same way.
    const root = mkdtempSync(join(tmpdir(), "drift-git-"));
    try {
      const scriptDir = join(root, ".github", "scripts", "i18n");
      mkdirSync(scriptDir, { recursive: true });
      for (const f of ["check-glossary-drift.mjs", "i18n-config.mjs", "translation-config.json"]) {
        cpSync(join(import.meta.dir, f), join(scriptDir, f));
      }
      mkdirSync(join(root, "zh"));
      const git = (...args: string[]) =>
        execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], {
          cwd: root,
          encoding: "utf-8",
        }).trim();
      git("init", "-q", "-b", "main");
      writeFileSync(join(root, "zh", "base.mdx"), "base\n");
      git("add", ".");
      git("commit", "-q", "-m", "base");
      git("checkout", "-q", "-b", "feature");
      writeFileSync(join(root, "zh", "pr-only.mdx"), "pr\n");
      git("add", ".");
      git("commit", "-q", "-m", "pr");
      const feature = git("rev-parse", "HEAD");
      git("checkout", "-q", "main");
      // Modified, not added, on main: an added file would show as deleted in
      // base..head and be dropped by --diff-filter=AMR anyway.
      writeFileSync(join(root, "zh", "base.mdx"), "changed on main\n");
      git("add", ".");
      git("commit", "-q", "-m", "main");
      const main = git("rev-parse", "HEAD");
      git("checkout", "-q", "feature");

      const driver = join(root, "driver.mjs");
      writeFileSync(
        driver,
        `import { collectFiles } from ${JSON.stringify(join(scriptDir, "check-glossary-drift.mjs"))};\n` +
          `const languages = ${JSON.stringify(languages)};\n` +
          `const [base, head] = process.argv.slice(2);\n` +
          `console.log(JSON.stringify({ both: collectFiles({ base, head, all: false, languages }), baseOnly: collectFiles({ base, head: null, all: false, languages }), all: collectFiles({ all: true, languages }) }));\n`
      );
      const res = JSON.parse(execFileSync("bun", [driver, main, feature], { cwd: root, encoding: "utf-8" }));
      expect(res.both).toEqual(["zh/pr-only.mdx"]);
      expect(res.baseOnly).toEqual(["zh/pr-only.mdx"]);
      expect(res.all).toEqual(["zh/base.mdx", "zh/pr-only.mdx"]);
      // Sanity: the two-dot range this replaces does pick up the main-side edit.
      const twoDot = execFileSync("git", ["diff", "--name-only", `${main}..${feature}`], { cwd: root, encoding: "utf-8" });
      expect(twoDot).toContain("zh/base.mdx");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
