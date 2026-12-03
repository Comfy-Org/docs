import { describe, expect, test } from "bun:test";
import { findMatchingTabIndex, normalizeNavTree } from "./sync-docs-json.mjs";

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

/** @param {string} name @param {string[]} pages */
function tab(name, pages) {
  return { tab: name, pages };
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
});
