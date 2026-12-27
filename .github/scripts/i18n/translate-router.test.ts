import { describe, expect, test } from "bun:test";
import { forwardArgv, syncRouterNav } from "./translate-router.ts";
import { createLocaleCtx, prose, withLocaleCtx } from "./code-page-locale.ts";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadProseCache, saveProseCache, proseCacheKey } from "./code-page-prose.ts";

describe("automatic Router translation", () => {
  test("updates fill misses without requiring a separate command", () => {
    expect(forwardArgv([])).toContain("--fill-missing");
    expect(forwardArgv(["--lang", "zh", "--paths", "hi3d/embroidery"])).toEqual([
      "--lang", "zh", "--only", "hi3d/embroidery", "--fill-missing",
    ]);
    const ctx = createLocaleCtx("zh", {
      cache: { [proseCacheKey("zh", "API")]: "API" },
      fillMode: "missing",
    });
    withLocaleCtx(ctx, () => {
      prose("API");
      prose("New description");
      prose("New description");
    });
    expect([...ctx.pending]).toEqual(["New description"]);
  });

  test("read-only and offline flags override networked repairs", () => {
    for (const flag of ["--dry-run", "--check", "--check-cache", "--offline"]) {
      const args = forwardArgv([flag, "--fill-translations"]);
      expect(args).not.toContain("--fill-missing");
      expect(args).not.toContain("--fill-translations");
    }
  });

  test("model navigation restores missing localized pages without changing other groups", () => {
    const index = "development/comfy-router/models";
    const model = index + "/hi3d/embroidery/code";
    const nav = (language: string, pages: string[]) => ({
      language, tabs: [{ pages: ["unrelated", { group: language, pages }] }],
    });
    const doc = { navigation: { languages: [
      nav("en", [index, model]), nav("zh", ["zh/" + index]), nav("ja", ["ja/" + index]),
    ] } };
    const synced = syncRouterNav(JSON.stringify(doc), ["zh"]);
    const expected = structuredClone(doc);
    expected.navigation.languages[1] = nav("zh", ["zh/" + index, "zh/" + model]);
    expect(JSON.parse(synced)).toEqual(expected);
    expect(syncRouterNav(synced, ["zh"])).toBe(synced);
  });
});

test("main translation command resumes a failed Router fill and reuses the result", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "router-auto-"));
  let requests = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    fetch() {
      requests++;
      if (requests === 1) return new Response("Unavailable", { status: 503 });
      return Response.json({ choices: [{ message: { content: "从环境中读取 COMFY_API_KEY。" }, finish_reason: "stop" }] });
    },
  });
  try {
    const root = join(import.meta.dir, "../../..");
    for (const path of [
      ".github/scripts/i18n", ".github/scripts/snippets",
      "development/comfy-router/models/google/nano-banana-pro/code.yaml",
      "router-schemas/hi3d/embroidery.json",
    ]) cpSync(join(root, path), join(cwd, path), { recursive: true });
    const key = proseCacheKey("zh", "Reads COMFY_API_KEY from the environment.");
    const cache = loadProseCache("zh", cwd);
    delete cache[key];
    saveProseCache("zh", cache, cwd);
    const page = "development/comfy-router/models/hi3d/embroidery/code.mdx";
    const run = (...flags: string[]) => Bun.spawn(
      ["bun", ".github/scripts/i18n/translate-i18n.ts", "--lang", "zh", page, ...flags],
      {
        cwd, stdout: "ignore", stderr: "ignore",
        env: { PATH: process.env.PATH, TRANSLATE_API_KEY: "test", TRANSLATE_API_BASE_URL: server.url.origin },
      }
    ).exited;
    expect(await run("--dry-run")).toBe(0);
    expect(requests).toBe(0);
    expect(await run()).toBe(1);
    expect(loadProseCache("zh", cwd)[key]).toBeUndefined();
    expect(await run()).toBe(0);
    expect(loadProseCache("zh", cwd)[key]).toBe("从环境中读取 COMFY_API_KEY。");
    expect(readFileSync(join(cwd, "zh", page), "utf8")).toContain("# 从环境中读取 COMFY_API_KEY。");
    expect(await run()).toBe(0);
    expect(requests).toBe(2);
  } finally {
    server.stop(true);
    rmSync(cwd, { recursive: true, force: true });
  }
}, 15000);
