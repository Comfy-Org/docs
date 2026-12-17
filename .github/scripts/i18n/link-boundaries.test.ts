import { expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkLinkBoundaries, protectProseUrls } from "./link-boundaries.ts";
import { scanLinks } from "./check-link-boundaries.ts";

const url = "https://platform.comfy.org/login";
const linked = `[${url}](${url})`;

test("English URLs define the boundary, including Unicode paths, queries, and fragments", () => {
  const long = url + "/例子?next=true&lang=ja#tab";
  const source = `Visit ${url} or [another page](${long}).`;
  const target = `${long}。请访问${url}으로 이동`;
  const fixed = protectProseUrls(source, target);
  expect(fixed).toBe(`[${long}](${long})。请访问${linked}으로 이동`);
  expect(protectProseUrls(source, fixed)).toBe(fixed);
  expect(checkLinkBoundaries(long, long).issues).toEqual([]);
});

test("preserves punctuation, balanced parentheses and explicit links", () => {
  const redirect = url + "?next=https://example.org/path";
  expect(protectProseUrls(redirect, redirect + "。")).toBe(`[${redirect}](${redirect})。`);
  const wiki = "https://example.org/wiki/Test_(example)";
  const source = `(${wiki}). <${url}> [login](${url} "title")`;
  expect(protectProseUrls(source, source)).toBe(`([${wiki}](${wiki})). <${url}> [login](${url} "title")`);
  expect(protectProseUrls(`${url} ${wiki}`, `${url}，${wiki}。`))
    .toBe(`${linked}，[${wiki}](${wiki})。`);
});

test("skips frontmatter, MDX attributes, comments, literal code and fenced examples", () => {
  const bad = url + "。文字";
  const text = [
    "---", `description: "${bad}"`, "---", `<Card href="${url}" title="${bad}" />`,
    `{/* ${bad} */}`, `<!-- ${bad} -->`, "`" + bad + "`", "```ts", bad, "```",
    "~~~sh", bad, "~~~", `[label]: ${url}`,
  ].join("\r\n");
  expect(protectProseUrls(text, text)).toBe(text);
  expect(checkLinkBoundaries(text, text).issues).toEqual([]);
});

test("ambiguous URLs and malformed explicit destinations require review", () => {
  const suspicious = `[label](${url}。更多)`;
  const result = checkLinkBoundaries(url, suspicious);
  expect(result.text).toBe(suspicious);
  expect(result.issues[0]?.fixable).toBe(false);
  expect(checkLinkBoundaries("", url + "。更多").issues[0]?.fixable).toBe(false);
  expect(() => protectProseUrls(url, url + "/changed")).toThrow();
  expect(() => protectProseUrls(url, url + " " + url)).toThrow();
});

test("audit is read-only and repair is idempotent for pages and snippets", () => {
  const root = mkdtempSync(join(tmpdir(), "link-audit-"));
  try {
    for (const folder of ["ko", "snippets/ko"]) {
      mkdirSync(join(root, folder), { recursive: true });
      writeFileSync(join(root, folder, "../page.mdx"), `[login](${url})`);
      writeFileSync(join(root, folder, "page.mdx"), `# 계정\n${url}에 접속`);
    }
    expect(scanLinks(root, false)).toEqual({ checked: 2, fixed: 0, errors: 2 });
    expect(scanLinks(root, true)).toEqual({ checked: 2, fixed: 2, errors: 0 });
    expect(scanLinks(root, true)).toEqual({ checked: 2, fixed: 0, errors: 0 });
    expect(readFileSync(join(root, "ko/page.mdx"), "utf8")).toBe(`# 계정\n${linked}에 접속`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("translation CLI delimits bare links and refuses a changed destination before writing", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "translate-links-"));
  let response = `로그인하려면 ${url}으로 이동하여 계정 정보를 입력한 다음 계속하세요.`;
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    fetch: () => Response.json({ choices: [{ message: { content: response }, finish_reason: "stop" }] }),
  });
  try {
    cpSync(import.meta.dir, join(cwd, ".github/scripts/i18n"), { recursive: true });
    mkdirSync(join(cwd, "snippets"));
    writeFileSync(join(cwd, "snippets/login.mdx"), `Please visit the [login page](${url}) and log in with your account.`);
    const run = () => Bun.spawn(
      ["bun", ".github/scripts/i18n/translate-i18n.ts", "--snippets", "--force", "--lang", "ko", "login.mdx"],
      { cwd, stdout: "ignore", stderr: "ignore", env: {
        PATH: process.env.PATH, TRANSLATE_API_KEY: "test", TRANSLATE_API_BASE_URL: server.url.origin,
      } }
    ).exited;
    expect(await run()).toBe(0);
    const path = join(cwd, "snippets/ko/login.mdx");
    const good = readFileSync(path, "utf8");
    expect(good).toContain(linked + "으로");
    response = response.replace(url, url + "/changed");
    expect(await run()).toBe(1);
    expect(readFileSync(path, "utf8")).toBe(good);
  } finally {
    server.stop(true);
    rmSync(cwd, { recursive: true, force: true });
  }
}, 15000);
