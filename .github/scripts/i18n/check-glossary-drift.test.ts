import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { findDrift, loadDriftTable, stripCode } from "./check-glossary-drift.mjs";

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
