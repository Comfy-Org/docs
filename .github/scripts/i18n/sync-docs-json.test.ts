import { existsSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { describe, expect, test } from "bun:test";
import { REPO_ROOT } from "./i18n-config.mjs";
import {
  applyLabelMapToEntry,
  collectExistingNavLabelMap,
  findMatchingTabIndex,
  localizeNavTree,
  normalizeNavTree,
  syncLanguageEntry,
} from "./sync-docs-json.mjs";

// Regression coverage for the locale nav drift that shipped with the English
// tab split (Getting started / Tutorials / Comfy Router / Agent tools).
//
// syncLanguageEntry paired English tabs to locale tabs by array index. Once the
// English tab list grew, every later locale tab was paired with the wrong
// English subtree: localized labels landed on the wrong sections and any locale
// tab past the end of the English list disappeared (the zh/ja/ko Cloud API
// reference tab). These tests pin the replacement rule: a tab is paired with the
// existing locale tab that collects the same page paths, whatever its position.

const LANGS = ["zh"];
const ZH = { code: "zh", dir: "zh" };
const RU = { code: "ru", dir: "ru" };

/** @param {string} name @param {string[]} pages */
function tab(name, pages) {
  return { tab: name, pages };
}

/** Write temporary locale MDX files so pruneMissing keeps those page rows. */
function withMdx(relPaths: string[], fn: () => void) {
  const created: string[] = [];
  try {
    for (const rel of relPaths) {
      const abs = join(REPO_ROOT, `${rel}.mdx`);
      if (existsSync(abs)) continue;
      mkdirSync(join(abs, ".."), { recursive: true });
      writeFileSync(abs, "# fixture\n");
      created.push(abs);
    }
    fn();
  } finally {
    for (const abs of created) rmSync(abs, { force: true });
  }
}

describe("findMatchingTabIndex", () => {
  test("pairs tabs by subtree, not by array index", () => {
    const existing = [
      tab("支持", ["zh/support/contact-support"]),
      tab("教程", ["zh/tutorials/basic/text-to-image", "zh/tutorials/basic/inpainting"]),
      tab("开始使用", ["zh/installation/system_requirements", "zh/installation/desktop"]),
    ];
    expect(
      findMatchingTabIndex(
        tab("Getting started", ["installation/system_requirements", "installation/desktop"]),
        existing,
        LANGS
      )
    ).toBe(2);
    expect(
      findMatchingTabIndex(
        tab("Tutorials", ["tutorials/basic/text-to-image", "tutorials/basic/inpainting"]),
        existing,
        LANGS
      )
    ).toBe(1);
    expect(findMatchingTabIndex(tab("Support", ["support/contact-support"]), existing, LANGS)).toBe(0);
  });

  test("a tab added in front does not steal the next locale tab", () => {
    const existing = [
      tab("开始使用", ["zh/installation/system_requirements"]),
      tab("支持", ["zh/support/contact-support"]),
    ];
    const used = new Set<number>();
    const gettingStarted = findMatchingTabIndex(
      tab("Getting started", ["installation/system_requirements"]),
      existing,
      LANGS,
      used
    );
    expect(gettingStarted).toBe(0);
    used.add(gettingStarted);

    // "Tutorials" is new in English: nothing overlaps, and index 1 belongs to
    // untranslated Support content, so it must not be claimed.
    expect(
      findMatchingTabIndex(tab("Tutorials", ["tutorials/basic/text-to-image"]), existing, LANGS, used)
    ).toBe(-1);
  });

  test("reports -1 when no locale tab is left to claim", () => {
    expect(findMatchingTabIndex(tab("Tutorials", ["tutorials/basic/text-to-image"]), [], LANGS)).toBe(-1);
    const existing = [tab("开始使用", ["zh/installation/system_requirements"])];
    expect(
      findMatchingTabIndex(
        tab("Tutorials", ["tutorials/basic/text-to-image"]),
        existing,
        LANGS,
        new Set([0])
      )
    ).toBe(-1);
  });

  test("openapi tabs pair on the spec source", () => {
    const existing = [
      {
        tab: "Cloud API 参考文档",
        openapi: { source: "openapi-cloud.yaml", directory: "zh/api-reference/cloud" },
        pages: [],
      },
    ];
    expect(
      findMatchingTabIndex(
        { tab: "Cloud API Reference", openapi: { source: "openapi-cloud.yaml", directory: "api-reference/cloud" }, pages: [] },
        existing,
        LANGS
      )
    ).toBe(0);
    expect(
      findMatchingTabIndex({ tab: "Built-in Nodes", pages: ["built-in-nodes/overview"] }, existing, LANGS)
    ).toBe(-1);
  });
});

describe("normalizeNavTree", () => {
  test("pruning keeps OpenAPI operation rows", () => {
    // The Registry API reference lists operations next to real page paths; the
    // prune step must not treat them as missing files.
    const pages = ["GET /nodes", "DELETE /publishers/{publisherId}", "definitely/not/a/page"];
    expect(normalizeNavTree(pages, { pruneMissing: true })).toEqual([
      "GET /nodes",
      "DELETE /publishers/{publisherId}",
    ]);
  });

  test("keeps a localized group root when the translation file exists", () => {
    const rel = "zh/__sync_docs_json_root_fixture__/overview";
    const abs = join(REPO_ROOT, `${rel}.mdx`);
    mkdirSync(join(REPO_ROOT, "zh/__sync_docs_json_root_fixture__"), { recursive: true });
    writeFileSync(abs, "# fixture\n");
    try {
      const nodes = [{ group: "Desktop", root: rel, pages: [rel] }];
      expect(normalizeNavTree(nodes, { pruneMissing: true })).toEqual(nodes);
    } finally {
      rmSync(join(REPO_ROOT, "zh/__sync_docs_json_root_fixture__"), { recursive: true, force: true });
    }
  });

  test("drops a missing localized root so group-title clicks do not 404", () => {
    const nodes = [
      {
        group: "Desktop",
        root: "zh/definitely/not/a/translated/root",
        pages: ["GET /nodes"],
      },
    ];
    expect(normalizeNavTree(nodes, { pruneMissing: true })).toEqual([
      { group: "Desktop", pages: ["GET /nodes"] },
    ]);
  });
});

describe("localizeNavTree", () => {
  test("prefixes group root when the path is still English", () => {
    const localized = localizeNavTree(
      [
        {
          group: "Comfy Desktop",
          root: "installation/desktop/overview",
          pages: ["installation/desktop/overview", "installation/desktop/windows"],
        },
      ],
      "zh",
      LANGS
    );
    expect(localized).toEqual([
      {
        group: "Comfy Desktop",
        root: "zh/installation/desktop/overview",
        pages: ["zh/installation/desktop/overview", "zh/installation/desktop/windows"],
      },
    ]);
  });

  test("does not overwrite a missing translation with a 404 root path", () => {
    // localizeNavTree always prefixes, matching ordinary page rows. The prune
    // step then drops `root` when the localized file is not on disk, so a
    // group-title click does not 404.
    const localized = localizeNavTree(
      [
        {
          group: "Desktop",
          root: "definitely/not/a/translated/root",
          pages: ["GET /nodes"],
        },
      ],
      "zh",
      LANGS
    );
    expect(localized[0].root).toBe("zh/definitely/not/a/translated/root");
    expect(normalizeNavTree(localized, { pruneMissing: true })).toEqual([
      { group: "Desktop", pages: ["GET /nodes"] },
    ]);
  });
});

describe("syncLanguageEntry", () => {
  test("a middle English tab does not steal the next locale tab's label", () => {
    const enEntry = {
      language: "en",
      tabs: [
        tab("Getting started", ["__nav_sync_fixture__/install"]),
        tab("Tutorials", ["__nav_sync_fixture__/tutorial"]),
        tab("Support", ["__nav_sync_fixture__/support"]),
      ],
    };
    const langEntry = {
      language: "zh",
      tabs: [
        tab("开始使用", ["zh/__nav_sync_fixture__/install"]),
        tab("支持", ["zh/__nav_sync_fixture__/support"]),
      ],
    };
    withMdx(
      [
        "zh/__nav_sync_fixture__/install",
        "zh/__nav_sync_fixture__/tutorial",
        "zh/__nav_sync_fixture__/support",
      ],
      () => {
        const synced = syncLanguageEntry(enEntry, langEntry, ZH, LANGS);
        expect(synced.tabs.map((t) => t.tab)).toEqual(["开始使用", "Tutorials", "支持"]);
      }
    );
  });

  test("a missing middle Built-in Nodes tab is omitted and later Russian labels stay put", () => {
    const enEntry = {
      language: "en",
      tabs: [
        tab("Getting started", ["__nav_sync_fixture__/installation"]),
        tab("Tutorials", ["__nav_sync_fixture__/tutorials"]),
        tab("Comfy Router", ["__nav_sync_fixture__/router"]),
        tab("Agent tools", ["__nav_sync_fixture__/agents"]),
        tab("Built-in Nodes", ["__nav_sync_fixture__/built-in-nodes"]),
        tab("Developer", ["__nav_sync_fixture__/development"]),
        tab("Rankings", ["__nav_sync_fixture__/rankings"]),
        tab("Support", ["__nav_sync_fixture__/support"]),
      ],
    };
    const langEntry = {
      language: "ru",
      tabs: [
        tab("Начало работы", ["ru/__nav_sync_fixture__/installation"]),
        tab("Учебники", ["ru/__nav_sync_fixture__/tutorials"]),
        tab("Comfy Router", ["ru/__nav_sync_fixture__/router"]),
        tab("Инструменты агента", ["ru/__nav_sync_fixture__/agents"]),
        tab("Для разработчиков", ["ru/__nav_sync_fixture__/development"]),
        tab("Рейтинги", ["ru/__nav_sync_fixture__/rankings"]),
        tab("Поддержка", ["ru/__nav_sync_fixture__/support"]),
      ],
    };
    // Every later tab has a translation on disk; Built-in Nodes does not.
    withMdx(
      [
        "ru/__nav_sync_fixture__/installation",
        "ru/__nav_sync_fixture__/tutorials",
        "ru/__nav_sync_fixture__/router",
        "ru/__nav_sync_fixture__/agents",
        "ru/__nav_sync_fixture__/development",
        "ru/__nav_sync_fixture__/rankings",
        "ru/__nav_sync_fixture__/support",
      ],
      () => {
        const synced = syncLanguageEntry(enEntry, langEntry, RU, ["zh", "ru"]);
        expect(synced.tabs.map((t) => t.tab)).toEqual([
          "Начало работы",
          "Учебники",
          "Comfy Router",
          "Инструменты агента",
          "Для разработчиков",
          "Рейтинги",
          "Поддержка",
        ]);
        expect(synced.tabs.some((t) => t.tab === "Built-in Nodes")).toBe(false);
        expect(synced.tabs.every((t) => (t.pages?.length ?? 0) > 0)).toBe(true);
      }
    );
  });

  test("positional fallback requires matching OpenAPI-ness", () => {
    const enEntry = {
      language: "en",
      tabs: [tab("Built-in Nodes", ["__nav_sync_fixture__/built-in-nodes"])],
    };
    const langEntry = {
      language: "zh",
      tabs: [
        {
          tab: "Cloud API 参考文档",
          openapi: { source: "openapi-cloud.yaml", directory: "zh/api-reference/cloud" },
          pages: [],
        },
      ],
    };
    withMdx(["zh/__nav_sync_fixture__/built-in-nodes"], () => {
      const synced = syncLanguageEntry(enEntry, langEntry, ZH, LANGS);
      expect(synced.tabs.map((t) => t.tab)).toEqual(["Built-in Nodes"]);
      expect(synced.tabs[0].openapi).toBeUndefined();
    });
  });
});

describe("nav label correspondence", () => {
  const langDirs = ["zh", "ru"];
  const enEntry = {
    language: "en",
    tabs: [
      tab("Getting started", ["installation/a"]),
      tab("Built-in Nodes", ["built-in-nodes/overview"]),
      tab("Developer", ["development/a"]),
      tab("Rankings", ["rankings/a"]),
      tab("Support", ["support/a"]),
    ],
  };
  // Shape after syncLanguageEntry omits the untranslated middle Built-in Nodes tab.
  const syncedEntry = {
    language: "ru",
    tabs: [
      tab("Начало работы", ["ru/installation/a"]),
      tab("Для разработчиков", ["ru/development/a"]),
      tab("Рейтинги", ["ru/rankings/a"]),
      tab("Поддержка", ["ru/support/a"]),
    ],
  };

  test("collectExistingNavLabelMap does not shift later labels when a middle tab is missing", () => {
    const map = collectExistingNavLabelMap(enEntry, syncedEntry, langDirs);
    expect(map.get("Getting started")).toBe("Начало работы");
    expect(map.get("Developer")).toBe("Для разработчиков");
    expect(map.get("Rankings")).toBe("Рейтинги");
    expect(map.get("Support")).toBe("Поддержка");
    expect(map.has("Built-in Nodes")).toBe(false);
  });

  test("applyLabelMapToEntry does not mis-apply later labels when a middle tab is missing", () => {
    // Later tabs still have English titles, as they would before --translate-nav-labels.
    const untranslated = {
      language: "ru",
      tabs: [
        tab("Начало работы", ["ru/installation/a"]),
        tab("Developer", ["ru/development/a"]),
        tab("Rankings", ["ru/rankings/a"]),
        tab("Support", ["ru/support/a"]),
      ],
    };
    const labelMap = new Map([
      ["Getting started", "Начало работы"],
      ["Built-in Nodes", "Встроенные ноды"],
      ["Developer", "Для разработчиков"],
      ["Rankings", "Рейтинги"],
      ["Support", "Поддержка"],
    ]);
    const applied = applyLabelMapToEntry(untranslated, enEntry, labelMap, langDirs);
    expect(applied.tabs.map((t) => t.tab)).toEqual([
      "Начало работы",
      "Для разработчиков",
      "Рейтинги",
      "Поддержка",
    ]);
  });
});
