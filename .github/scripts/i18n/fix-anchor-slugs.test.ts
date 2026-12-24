import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  slugify,
  collectAnchors,
  collectAnchorEntries,
  suggestAnchorFix,
  scanFileForAnchorIssues,
  applyAnchorFix,
  localizedAnchorFor,
  resolveLocalizedAnchor,
  type AnchorEntry,
} from "./fix-anchor-slugs.ts";

describe("slugify (aligned with check-anchors.py)", () => {
  test("localized heading -> Mintlify slug", () => {
    expect(slugify("フィードバック")).toBe("フィードバック");
    expect(slugify("智能体可以做什么")).toBe("智能体可以做什么");
    expect(slugify("호출 순서")).toBe("호출-순서");
  });

  test("keeps full-width CJK punctuation", () => {
    // U+FF08/U+FF09 full-width parens are preserved in Mintlify anchors
    expect(slugify("並列実行（同時ジョブ）")).toBe("並列実行（同時ジョブ）");
    expect(slugify("并行执行（并发任务）")).toBe("并行执行（并发任务）");
  });

  test("lowercases, collapses whitespace and hyphens; keeps +", () => {
    expect(slugify("Lazy Evaluation (V1 → V3)")).toBe("lazy-evaluation-v1-v3");
    expect(slugify("Method 2: WebSocket + History")).toBe("method-2-websocket-+-history");
  });

  test("escaped underscore becomes hyphen; plain underscore is kept", () => {
    expect(slugify("Getting node\\_id")).toBe("getting-node-id");
    expect(slugify("VALIDATE_INPUTS")).toBe("validate_inputs");
  });

  test("literal period becomes hyphen", () => {
    expect(slugify("Including `.js` files")).toBe("including-js-files");
  });
});

describe("collectAnchors", () => {
  test("collects headings, component titles and id attributes", () => {
    const anchors = collectAnchors("custom-nodes/js/javascript_hooks.mdx");
    expect(anchors).toContain("call-sequences"); // EN heading slug
  });

  test("translated page exposes localized slugs", () => {
    const anchors = collectAnchors("zh/custom-nodes/js/javascript_hooks.mdx");
    expect(anchors).toContain("调用顺序");
  });

  test("follows snippet imports", () => {
    const anchors = collectAnchors("zh/installation/desktop/windows.mdx");
    // Headings inside an imported snippet count as page anchors:
    // "自动更新" lives only in /snippets/zh/desktop/update.mdx
    expect(anchors).toContain("自动更新");
  });

  test("follows a snippet import wrapped across lines", () => {
    const dir = mkdtempSync(join(tmpdir(), "anchor-wrapped-"));
    const file = join(dir, "wrapped.mdx");
    writeFileSync(
      file,
      [
        "import InstallLink",
        '  from "/snippets/install/install-link.mdx"',
        "",
        "## Heading",
        "",
      ].join("\n")
    );
    try {
      // check-anchors.py matches the import over the whole prose segment, so a
      // single-line regex here would disagree with the checker
      expect(collectAnchors(file)).toContain("manual-installation");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("suggestAnchorFix", () => {
  test("resolves an English anchor to the localized slug via EN order alignment", () => {
    expect(suggestAnchorFix("zh/custom-nodes/js/javascript_hooks.mdx", "call-sequences")).toBe(
      "调用顺序"
    );
    expect(suggestAnchorFix("ja/custom-nodes/js/javascript_hooks.mdx", "call-sequences")).toBe(
      "呼び出し順序"
    );
  });

  test("returns null when the anchor already resolves", () => {
    expect(suggestAnchorFix("zh/custom-nodes/js/javascript_hooks.mdx", "调用顺序")).toBeNull();
  });

  test("maps the localized text slug of an explicit-id heading to the explicit id", () => {
    expect(
      suggestAnchorFix("ru/installation/desktop/usage/build-management.mdx", "обновить-comfyui")
    ).toBe("update-comfyui");
    expect(suggestAnchorFix("zh/development/deploy/cloud-usage.mdx", "并发限制")).toBe(
      "concurrency-limits"
    );
  });

  test("prefers the real English heading over an explicit-id alias", () => {
    // `#chat` is the text slug of `### Chat {#ClaudeNode}` on the ja page AND the
    // anchor of the English `### Chat` heading; the real heading wins.
    expect(suggestAnchorFix("ja/tutorials/partner-nodes/pricing.mdx", "chat")).toBe("チャット");
  });

  test("aligns snippet anchors by source file, not by import order", () => {
    // ru/comfy-cli/reference.mdx imports the same snippets as EN in a different
    // order; a flat index list would land on Google's `#cli-upload` section.
    expect(suggestAnchorFix("ru/comfy-cli/reference.mdx", "model-aliases-selected")).toBe(
      "псевдонимы-моделей-выбранные"
    );
  });

  test("collectAnchors does not expose the text slug of an explicit-id heading", () => {
    const anchors = collectAnchors("zh/development/deploy/cloud-usage.mdx");
    expect(anchors).toContain("concurrency-limits");
    expect(anchors).not.toContain("并发限制");
  });

  test("drops a text-slug alias shared by two different explicit ids", () => {
    const dir = mkdtempSync(join(tmpdir(), "anchor-alias-"));
    const file = join(dir, "ambiguous.mdx");
    writeFileSync(file, ["## Chat {#ClaudeNode}", "", "## Chat {#other-chat}", ""].join("\n"));
    const three = join(dir, "three.mdx");
    writeFileSync(
      three,
      ["## Chat {#a}", "", "## Chat {#b}", "", "## Chat {#a}", ""].join("\n")
    );
    const same = join(dir, "same.mdx");
    writeFileSync(same, ["## Chat {#ClaudeNode}", "", "## Chat {#ClaudeNode}", ""].join("\n"));
    try {
      const ambiguous = new Map<string, string>();
      const conflicts = new Set<string>();
      collectAnchorEntries(file, ambiguous, conflicts);
      // two ids behind one text slug: no automatic repair target, and the
      // conflict is reported so the normalization fallback cannot guess either
      expect(ambiguous.get("chat")).toBeUndefined();
      expect(conflicts.has("chat")).toBe(true);

      const threeAliases = new Map<string, string>();
      const threeConflicts = new Set<string>();
      collectAnchorEntries(three, threeAliases, threeConflicts);
      // a third heading repeating the first id must not clear the conflict
      expect(threeAliases.get("chat")).toBeUndefined();
      expect(threeConflicts.has("chat")).toBe(true);

      const repeated = new Map<string, string>();
      const noConflict = new Set<string>();
      collectAnchorEntries(same, repeated, noConflict);
      // the same id twice is not a conflict
      expect(repeated.get("chat")).toBe("ClaudeNode");
      expect(noConflict.size).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("handles explicit-anchor pages (validate_inputs)", () => {
    expect(suggestAnchorFix("zh/custom-nodes/backend/server_overview.mdx", "validate-inputs")).toBe(
      "validate_inputs"
    );
  });

  test("resolves via EN order alignment when structure matches", () => {
    expect(
      suggestAnchorFix("ja/tutorials/video/wan/fun-control.mdx", "workflow-using-custom-nodes")
    ).toBe("カスタムノードを使用するワークフロー");
  });

  test("returns null when the EN structure drifted (no safe guess)", () => {
    // api-examples pages have drifted anchor counts (EN 25 vs TR 12) -> no guess
    const fix = suggestAnchorFix(
      "ja/development/comfyui-server/api-examples.mdx",
      "method-2-websocket--history-monitor-completion"
    );
    expect(fix).toBeNull();
  });
});

describe("scanFileForAnchorIssues", () => {
  test("flags links whose fragment does not resolve on the target page", () => {
    const dir = mkdtempSync(join(tmpdir(), "anchor-fix-"));
    const file = join(dir, "fake-ja.mdx");
    writeFileSync(
      file,
      [
        "## 概要",
        "",
        // two broken fragments on the SAME line: both must be flagged
        "[フィードバック](/zh/custom-nodes/js/javascript_hooks.mdx#feedback) [カテゴリ](/zh/custom-nodes/js/javascript_hooks.mdx#categories)",
        "",
        "[よいリンク](/zh/custom-nodes/js/javascript_hooks.mdx#调用顺序)",
        "",
      ].join("\n")
    );
    try {
      const issues = scanFileForAnchorIssues(file);
      // #feedback / #categories do not exist on the zh javascript_hooks page
      const anchors = issues.map((i) => i.anchor).sort();
      expect(anchors).toEqual(["categories", "feedback"]);
      // each issue points at its own link, so a fix cannot hit the other one
      const line = `[フィードバック](/zh/custom-nodes/js/javascript_hooks.mdx#feedback) [カテゴリ](/zh/custom-nodes/js/javascript_hooks.mdx#categories)`;
      for (const issue of issues) {
        expect(line.slice(issue.col, issue.col + issue.url.length)).toBe(issue.url);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("ignores links inside fenced code blocks", () => {
    const dir = mkdtempSync(join(tmpdir(), "anchor-fix-fence-"));
    const file = join(dir, "fake.mdx");
    writeFileSync(
      file,
      [
        "## 見出し",
        "",
        "```",
        // inside a fence: must NOT be flagged even though the fragment is broken
        "[リンク](/zh/custom-nodes/js/javascript_hooks.mdx#broken-anchor)",
        "```",
        "",
        "[よいリンク](/zh/custom-nodes/js/javascript_hooks.mdx#调用顺序)",
        "",
      ].join("\n")
    );
    try {
      const issues = scanFileForAnchorIssues(file);
      expect(issues).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("resolveLocalizedAnchor", () => {
  const e = (anchor: string, origin: string): AnchorEntry => ({ anchor, origin });

  test("refuses an ambiguous explicit-id alias instead of guessing via the slug fallback", () => {
    // Localized page: `## Validate Inputs {#validate_inputs}` and
    // `## Validate Inputs {#validate-inputs-v2}` share the text slug
    // `validate-inputs`; the English source has no `validate-inputs` anchor,
    // but its counts match so the hyphen/underscore fallback would otherwise
    // pick `validate_inputs` for `#validate-inputs`.
    const aliases = new Map<string, string>();
    const ambiguous = new Set<string>(["validate-inputs"]);
    const target = [e("validate_inputs", "x.mdx"), e("validate-inputs-v2", "x.mdx")];
    const en = [e("validate-inputs-alpha", "x.mdx"), e("validate-inputs-beta", "x.mdx")];
    expect(resolveLocalizedAnchor(en, target, "validate-inputs", aliases, ambiguous)).toBeNull();
    // the same ladder still resolves an unambiguous slug drift
    expect(
      resolveLocalizedAnchor(
        [e("foo-bar", "x.mdx")],
        [e("foo_bar", "x.mdx")],
        "foo-bar",
        new Map(),
        new Set()
      )
    ).toBe("foo_bar");
  });
});

describe("localizedAnchorFor", () => {
  const e = (anchor: string, origin: string): AnchorEntry => ({ anchor, origin });

  test("pairs a snippet anchor by source file when the locale import order differs", () => {
    const en = [
      e("intro", "guide.mdx"),
      e("list", "snippets/models.mdx"),
      e("upload", "snippets/models.mdx"),
      e("list", "snippets/generate.mdx"),
    ];
    const target = [
      e("введение", "guide.mdx"),
      e("список-генерировать", "snippets/generate.mdx"),
      e("загрузка", "snippets/generate.mdx"),
      e("список-моделей", "snippets/models.mdx"),
      e("загрузить", "snippets/models.mdx"),
    ];
    // ru imports generate before models; the EN `list` that counts is models',
    // so a flat index would land on the generate snippet's section
    expect(localizedAnchorFor(en, target, "list")).toBe("список-моделей");
  });

  test("uses the first English occurrence, not the first origin seen", () => {
    // English document order: page `a`, snippet `x`, then page `x`. The page
    // origin is inserted first, yet the anchor resolves to the snippet's `x`.
    const en = [e("a", "guide.mdx"), e("x", "snippets/part.mdx"), e("x", "guide.mdx")];
    const target = [
      e("а", "guide.mdx"),
      e("икс-раздел", "guide.mdx"),
      e("икс-сниппет", "snippets/part.mdx"),
    ];
    expect(localizedAnchorFor(en, target, "x")).toBe("икс-сниппет");
  });

  test("reports drift as null and an unknown English anchor as undefined", () => {
    const en = [e("a", "guide.mdx"), e("b", "guide.mdx")];
    const target = [e("а", "guide.mdx")];
    expect(localizedAnchorFor(en, target, "b")).toBeNull();
    expect(
      localizedAnchorFor(en, [e("а", "guide.mdx"), e("б", "guide.mdx")], "zzz")
    ).toBeUndefined();
  });
});

describe("applyAnchorFix", () => {
  const issue = (line: string, url: string, anchor: string, fix: string) => ({
    file: "fake.mdx",
    line: 1,
    col: line.indexOf(url),
    url,
    target: "ru/installation/desktop/usage/build-management.mdx",
    anchor,
    fix,
  });

  test("rewrites only the link it was given, not the first matching fragment", () => {
    // The first link is valid (its target has an ordinary `## Обновить ComfyUI`
    // heading); the second needs the explicit id. A first-match replace would
    // break the valid link and leave the broken one alone.
    const line =
      "[Migration](/ru/installation/desktop/usage/migrate#обновить-comfyui) [Build](/ru/installation/desktop/usage/build-management#обновить-comfyui)";
    const url = "/ru/installation/desktop/usage/build-management#обновить-comfyui";
    expect(applyAnchorFix(line, issue(line, url, "обновить-comfyui", "update-comfyui"))).toBe(
      "[Migration](/ru/installation/desktop/usage/migrate#обновить-comfyui) [Build](/ru/installation/desktop/usage/build-management#update-comfyui)"
    );
  });

  test("keeps a percent-encoded fragment encoded", () => {
    const url =
      "/ru/installation/desktop/usage/build-management#" +
      encodeURIComponent("обновить-comfyui");
    const line = `[Build](${url})`;
    expect(applyAnchorFix(line, issue(line, url, "обновить-comfyui", "update-comfyui"))).toBe(
      "[Build](/ru/installation/desktop/usage/build-management#update-comfyui)"
    );
  });

  test("refuses when the URL is no longer at the recorded column", () => {
    const line = "[Build](/ru/installation/desktop/usage/build-management#обновить-comfyui)";
    const url = "/ru/installation/desktop/usage/build-management#обновить-comfyui";
    const stale = issue(line, url, "обновить-comfyui", "update-comfyui");
    stale.col += 2;
    expect(applyAnchorFix(line, stale)).toBeNull();
  });
});
