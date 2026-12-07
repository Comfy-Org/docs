import { describe, expect, test } from "bun:test";
import { checkNavAlignment } from "./check-nav-alignment.mjs";

// The site needs one rule: a locale may be MISSING pages it has no translation
// for, and must otherwise mirror the English tabs, groups and order exactly.

const en = {
  language: "en",
  tabs: [
    { tab: "Getting started", pages: ["start/install", "start/desktop"] },
    {
      tab: "Tutorials",
      pages: [{ group: "Image", pages: ["tutorials/image/a", "tutorials/image/b"] }],
    },
  ],
};

/** @param {string[]} availableLocales paths that exist on disk */
function resolverFor(availableLocales) {
  const set = new Set(availableLocales.map((p) => p.toLowerCase()));
  return (pagePath) => (set.has(pagePath.toLowerCase()) ? pagePath : null);
}

function docs(locale) {
  return { navigation: { languages: [en, locale] } };
}

describe("checkNavAlignment", () => {
  test("passes when the locale mirrors English and misses only untranslated pages", () => {
    const locale = {
      language: "zh",
      tabs: [
        { tab: "开始使用", pages: ["zh/start/install"] },
        { tab: "教程", pages: [{ group: "图像", pages: ["zh/tutorials/image/a"] }] },
      ],
    };
    const result = checkNavAlignment(
      docs(locale),
      resolverFor(["zh/start/install", "zh/tutorials/image/a"])
    );
    expect(result.ok).toBe(true);
    expect(result.checked).toEqual(["zh"]);
  });

  test("drops a tab or group whose pages are all untranslated", () => {
    const locale = {
      language: "zh",
      tabs: [{ tab: "开始使用", pages: ["zh/start/install", "zh/start/desktop"] }],
    };
    const result = checkNavAlignment(docs(locale), resolverFor(["zh/start/install", "zh/start/desktop"]));
    expect(result.ok).toBe(true);
  });

  test("fails when a translated tab is missing from the locale", () => {
    const locale = {
      language: "zh",
      tabs: [{ tab: "开始使用", pages: ["zh/start/install", "zh/start/desktop"] }],
    };
    // tutorials/image/a exists but sits in no tab: the locale hides translated content.
    const result = checkNavAlignment(
      docs(locale),
      resolverFor(["zh/start/install", "zh/start/desktop", "zh/tutorials/image/a"])
    );
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toContain("[zh]");
  });

  test("fails when the locale lists a page English does not have", () => {
    const locale = {
      language: "zh",
      tabs: [
        { tab: "开始使用", pages: ["zh/start/install", "zh/start/desktop", "zh/start/legacy"] },
        { tab: "教程", pages: [{ group: "图像", pages: ["zh/tutorials/image/a", "zh/tutorials/image/b"] }] },
      ],
    };
    const result = checkNavAlignment(
      docs(locale),
      resolverFor(["zh/start/install", "zh/start/desktop", "zh/tutorials/image/a", "zh/tutorials/image/b"])
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("start/legacy");
  });

  test("fails on a different group nesting", () => {
    const locale = {
      language: "zh",
      tabs: [
        { tab: "开始使用", pages: ["zh/start/install", "zh/start/desktop"] },
        { tab: "教程", pages: ["zh/tutorials/image/a", "zh/tutorials/image/b"] },
      ],
    };
    const result = checkNavAlignment(
      docs(locale),
      resolverFor([
        "zh/start/install",
        "zh/start/desktop",
        "zh/tutorials/image/a",
        "zh/tutorials/image/b",
      ])
    );
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toContain("group");
  });

  test("fails when a nav row points at a file that does not exist", () => {
    const locale = {
      language: "zh",
      tabs: [{ tab: "开始使用", pages: ["zh/start/install", "zh/start/ghost"] }],
    };
    const result = checkNavAlignment(docs(locale), resolverFor(["zh/start/install"]));
    expect(result.ok).toBe(false);
  });

  test("passes when locale group roots are locale-prefixed and match English", () => {
    const enWithRoot = {
      language: "en",
      tabs: [
        {
          tab: "Getting started",
          pages: [
            { group: "Desktop", root: "start/desktop", pages: ["start/install", "start/desktop"] },
          ],
        },
      ],
    };
    const locale = {
      language: "zh",
      tabs: [
        {
          tab: "开始使用",
          pages: [
            { group: "桌面版", root: "zh/start/desktop", pages: ["zh/start/install", "zh/start/desktop"] },
          ],
        },
      ],
    };
    const result = checkNavAlignment(
      { navigation: { languages: [enWithRoot, locale] } },
      resolverFor(["zh/start/install", "zh/start/desktop"])
    );
    expect(result.ok).toBe(true);
  });

  test("fails when a locale group root is missing the language prefix", () => {
    const enWithRoot = {
      language: "en",
      tabs: [
        {
          tab: "Getting started",
          pages: [
            { group: "Desktop", root: "start/desktop", pages: ["start/install", "start/desktop"] },
          ],
        },
      ],
    };
    const locale = {
      language: "zh",
      tabs: [
        {
          tab: "开始使用",
          pages: [
            { group: "桌面版", root: "start/desktop", pages: ["zh/start/install", "zh/start/desktop"] },
          ],
        },
      ],
    };
    const result = checkNavAlignment(
      { navigation: { languages: [enWithRoot, locale] } },
      resolverFor(["zh/start/install", "zh/start/desktop"])
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("unprefixed:start/desktop");
  });

  test("allows a missing group root when the landing page is untranslated", () => {
    const enWithRoot = {
      language: "en",
      tabs: [
        {
          tab: "Getting started",
          pages: [
            { group: "Desktop", root: "start/desktop", pages: ["start/install", "start/desktop"] },
          ],
        },
      ],
    };
    const locale = {
      language: "zh",
      tabs: [
        {
          tab: "开始使用",
          pages: [{ group: "桌面版", pages: ["zh/start/install"] }],
        },
      ],
    };
    const result = checkNavAlignment(
      { navigation: { languages: [enWithRoot, locale] } },
      resolverFor(["zh/start/install"])
    );
    expect(result.ok).toBe(true);
  });

  test("fails when the locale omits a root whose landing page is translated", () => {
    const enWithRoot = {
      language: "en",
      tabs: [
        {
          tab: "Getting started",
          pages: [
            { group: "Desktop", root: "start/desktop", pages: ["start/install", "start/desktop"] },
          ],
        },
      ],
    };
    const locale = {
      language: "zh",
      tabs: [
        {
          tab: "开始使用",
          pages: [{ group: "桌面版", pages: ["zh/start/install", "zh/start/desktop"] }],
        },
      ],
    };
    const result = checkNavAlignment(
      { navigation: { languages: [enWithRoot, locale] } },
      resolverFor(["zh/start/install", "zh/start/desktop"])
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("group root start/desktop");
  });

  test("fails when a locale page row is missing the language prefix", () => {
    const locale = {
      language: "zh",
      tabs: [
        { tab: "开始使用", pages: ["start/install", "zh/start/desktop"] },
        { tab: "教程", pages: [{ group: "图像", pages: ["zh/tutorials/image/a", "zh/tutorials/image/b"] }] },
      ],
    };
    const result = checkNavAlignment(
      docs(locale),
      resolverFor(["zh/start/install", "zh/start/desktop", "zh/tutorials/image/a", "zh/tutorials/image/b"])
    );
    expect(result.ok).toBe(false);
    expect(result.problems.join("\n")).toContain("unprefixed:start/install");
  });
});
