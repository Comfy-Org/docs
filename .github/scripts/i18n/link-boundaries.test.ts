import { expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkLinkBoundaries, protectProseUrls } from "./link-boundaries.ts";
import { auditScope, scanLinks } from "./check-link-boundaries.ts";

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
    expect(scanLinks(root, false, new Set(["ko/page.mdx"]))).toEqual({ checked: 1, fixed: 0, errors: 1 });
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
    const run = (force = true) => Bun.spawn(
      ["bun", ".github/scripts/i18n/translate-i18n.ts", "--snippets", ...(force ? ["--force"] : []), "--lang", "ko", "login.mdx"],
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
    expect(await run(false)).toBe(1);
    response = response.replace(url + "/changed", url);
    expect(await run(false)).toBe(0);
    response = response.replace(url, url + "/changed");
    expect(await run(false)).toBe(0);
  } finally {
    server.stop(true);
    rmSync(cwd, { recursive: true, force: true });
  }
}, 15000);

test("strict mode respects link labels, destinations and titles as a unit", () => {
  for (const text of [
    `[${url}](/guide)`, `[guide](/guide "${url}")`, `[${url}](mailto:help@example.org)`,
    `[Flux.1 [dev]：](${url})`, `[outer [inner [link]]](${url} 'title')`,
    `[nested](${url}/a_(b_(c)))`, `![docs [preview]](${url})`, `[label](<${url}>)`,
  ]) expect(protectProseUrls(text, text)).toBe(text);
  expect(() => protectProseUrls(`[Flux [dev]](${url})`, "[Flux [dev]](https://wrong.org)")).toThrow();
});

test("a longer fence ends the code block and exposes subsequent prose", () => {
  for (const char of ["~", "`"]) {
    const fence = char.repeat(4);
    const block = [fence + "js", char.repeat(3), char.repeat(5) + " text",
      char === "~" ? "````" : "~~~~", url, char.repeat(5) + "  "].join("\n");
    const source = [block, url, block].join("\n");
    expect(protectProseUrls(source, source)).toBe([block, linked, block].join("\n"));
    expect(() => protectProseUrls(source, [block, url + "/wrong", block].join("\n"))).toThrow();
  }
});

test("inline code spans close only on a matching run of backticks", () => {
  const example = "``a `b` " + url + " ``` c``";
  expect(protectProseUrls(example + " " + url, example + " " + url)).toBe(example + " " + linked);
});

test("PR checks scope to changed files unless the checker changed", () => {
  expect(auditScope(["ko/a.mdx", "snippets/zh/test.md"])).toEqual(new Set(["ko/a.mdx", "snippets/zh/test.md"]));
  expect(auditScope([".github/scripts/i18n/link-boundaries.ts"])).toBeUndefined();
  expect(auditScope([".github/scripts/i18n/translation-config.json"])).toBeUndefined();
  expect(auditScope([".github/scripts/i18n/i18n-config.mjs"])).toBeUndefined();
  expect(auditScope([".github/workflows/translated-link-boundaries.yml"])).toBeUndefined();
});

test("an ordinary run retries only the rejected section after a forced refresh", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "retry-links-"));
  const requests: string[] = [];
  let corrupt = false;
  const server = Bun.serve({
    hostname: "127.0.0.1", port: 0,
    async fetch(request) {
      const { messages } = await request.json();
      const source = messages.at(-1).content.split("=== English Source ===\n")[1]
        .split("\n\n=== ")[0].split("\n\nTranslate/update")[0].trim();
      requests.push(source);
      const content = corrupt ? source.replace(url, url + "/wrong") : source;
      return Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] });
    },
  });
  try {
    cpSync(import.meta.dir, join(cwd, ".github/scripts/i18n"), { recursive: true });
    const paragraph = "Read the documentation for this example. ".repeat(45);
    const source = `---\ntitle: Account\ndescription: Learn how to access your account and sign in securely.\n---\n\n## Login\n\n[Login](${url})\n\n${paragraph}\n\n## Help\n\n${paragraph}\n`;
    writeFileSync(join(cwd, "guide.mdx"), source);
    const run = (...flags: string[]) => Bun.spawn(
      ["bun", ".github/scripts/i18n/translate-i18n.ts", "--pages-only", "--lang", "ko", ...flags, "guide.mdx"],
      { cwd, stdout: "ignore", stderr: "ignore", env: {
        PATH: process.env.PATH, TRANSLATE_API_KEY: "test", TRANSLATE_API_MODEL: "test",
        TRANSLATE_API_BASE_URL: server.url.origin,
      } }
    ).exited;
    expect(await run()).toBe(0);
    corrupt = true;
    expect(await run("--force")).toBe(1);
    const saved = () => readFileSync(join(cwd, "ko/guide.mdx"), "utf8");
    expect(saved()).toContain(`[Login](${url})`);
    expect(saved()).toContain('"Login": 00000000');
    requests.length = 0;
    corrupt = false;
    expect(await run()).toBe(0);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("## Login");
    expect(saved()).not.toContain('"Login": 00000000');

    // Insert a failing block between two current sections. A second rejection
    // must keep the final section aligned with its own saved translation.
    writeFileSync(join(cwd, "guide.mdx"), source.replace("## Help", `## New\n\n[New](${url})\n\n${paragraph}\n\n## Help`));
    writeFileSync(join(cwd, "ko/guide.mdx"), saved().replace("## Help", "## 도움말"));
    corrupt = true;
    for (let i = 0; i < 2; i++) {
      requests.length = 0;
      expect(await run()).toBe(1);
      expect(saved()).toContain('"New": 00000000');
      expect(saved()).toContain("## 도움말");
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain("## New");
    }
  } finally {
    server.stop(true);
    rmSync(cwd, { recursive: true, force: true });
  }
}, 15000);

test("linked images validate the image and outer destinations independently", () => {
  const image = "https://example.org/preview.png";
  for (const destination of [url, "/guide"]) {
    const label = `![Flux [dev]](${image} "preview")`;
    const source = `[${label}](${destination})`;
    expect(protectProseUrls(source, source)).toBe(source);
    expect(() => protectProseUrls(source, source.replace(image, image + "?wrong"))).toThrow();
    expect(() => protectProseUrls(source, source.replace(label, "preview"))).toThrow();
    expect(() => protectProseUrls(source, source.replace(label, label.repeat(2)))).toThrow();
    expect(checkLinkBoundaries(source, source.replace(image, image + "。")).issues[0]?.fixable).toBe(false);
  }
  const both = `[![preview](${image})](${url})`;
  expect(() => protectProseUrls(both, both.replace(url, url + "/other"))).toThrow();
  const display = `[${url} and \`![code](${image})\`](/guide)`;
  expect(protectProseUrls(display, display)).toBe(display);
});

test("unmatched backticks cannot hide a URL in a later block", () => {
  for (const boundary of ["\n\n", "\r\n \t\r\n", "\n~~~js\ncode\n~~~\n", "\n```js\ncode\n```\n", "\n## Heading\n"]) {
    const text = "`unmatched" + boundary + "Visit " + url + " then `code`.";
    expect(() => protectProseUrls(text, text.replace(url, url + "/other"))).toThrow();
    const audit = checkLinkBoundaries(text, text.replace(url, url + "에"));
    expect(audit.issues).toHaveLength(1);
    expect(audit.text).toBe(text.replace(url, linked + "에"));
  }
  const soft = "``example\n" + url + " and `code``` end``";
  expect(protectProseUrls(soft, soft)).toBe(soft);
});

test("angle URLs in labels are display text while real destinations remain protected", () => {
  const image = "https://example.org/preview.png";
  for (const source of [
    `[<${url}>](/guide)`, `![<${url}>](${image})`, `[![<${url}>](${image})](${url})`,
  ]) {
    const translated = source.replace(`<${url}>`, "계정");
    expect(protectProseUrls(source, translated)).toBe(translated);
    if (source.includes(image)) {
      expect(() => protectProseUrls(source, translated.replace(image, image + "/wrong"))).toThrow();
    }
  }
  expect(() => protectProseUrls(`<${url}>`, "계정")).toThrow();
  expect(() => protectProseUrls(`[계정](<${url}>)`, "[계정](/guide)")).toThrow();
});

test("unmatched labels and code spans stop at Markdown block boundaries", () => {
  for (const marker of ["- ", "+ ", "* ", "1. ", "1) ", "> ", ">quote ", "  - ", "---\n", "## "]) {
    const source = "[unfinished\r\n" + marker + "<" + url + ">\nend](/guide)";
    expect(() => protectProseUrls(source, source.replace(url, url + "/wrong"))).toThrow();
    expect(checkLinkBoundaries(source, source.replace(url, url + "。")).issues[0]?.fixable).toBe(false);
    const code = "`unfinished\n" + marker + "<" + url + "> then `code`";
    expect(() => protectProseUrls(code, code.replace(url, url + "/wrong"))).toThrow();
  }
  const label = "[wrapped\n<" + url + ">](/guide)";
  expect(protectProseUrls(label, "[계정](/guide)")).toBe("[계정](/guide)");
});

test("continued quotes and noninitial numbers in prose preserve wrapped labels and code", () => {
  for (const [prefix, next] of [["> ", "> "], ["> > ", ">> "], ["", "2) "], ["", "42. "]] as const) {
    const label = prefix + "[read\n" + next + url + "](/guide)";
    expect(protectProseUrls(label, label)).toBe(label);
    expect(protectProseUrls(label, label.replace(url, "계정"))).toBe(label.replace(url, "계정"));
    const code = prefix + "`literal\r\n" + next + url + "`";
    expect(protectProseUrls(code, code)).toBe(code);
  }
  for (const [prefix, next] of [["1) ", "2) "], ["1. ", "2. "], ["> ", ">> "], ["> ", ">\n> "]] as const) {
    const source = prefix + "[unfinished\n" + next + "<" + url + ">](/guide)";
    expect(() => protectProseUrls(source, source.replace(url, url + "/wrong"))).toThrow();
  }
});

test("fences in quotes and lists stop at their own closing delimiter or container end", () => {
  for (const [open, next] of [["> ", "> "], ["> > ", ">> "], ["- ", "  "], ["> 1. ", ">    "]] as const) {
    for (const char of ["~", "`"]) {
      const block = [open + char.repeat(4) + "js", next + char.repeat(3), next + url,
        next + char.repeat(5), next + url].join("\r\n");
      expect(protectProseUrls(block, block)).toBe(block.slice(0, -url.length) + linked);
      const unclosed = open + char.repeat(3) + "\n" + next + url + "\n";
      expect(protectProseUrls(unclosed + url, unclosed + url)).toBe(unclosed + linked);
    }
  }
});

test("empty list siblings split blocks while indented continuations preserve spans", () => {
  for (const marker of ["*", "+", "-", "1."]) {
    for (const gap of ["", "  "]) {
      const start = marker + " [open\n" + marker + gap + "\n";
      const source = start + "<" + url + ">](/guide)";
      expect(() => protectProseUrls(source, source.replace(url, url + "/wrong"))).toThrow();
      const code = start.replace("[", "`") + url + "`";
      expect(() => protectProseUrls(code, code.replace(url, url + "/wrong"))).toThrow();
    }
  }
  for (const [prefix, next] of [["", "*\n"], ["", "+\n"], ["", "1.\n"], ["1. ", "   2. "],
    ["> 1. ", "    2. "], ["> 1. ", ">    2. "]] as const) {
    const text = prefix + "[open\n" + next + url + "](/guide)";
    expect(protectProseUrls(text, text)).toBe(text);
    const code = prefix + "`open\n" + next + url + "`";
    expect(protectProseUrls(code, code)).toBe(code);
  }
  const separate = "> 1. [open\n2. <" + url + ">](/guide)";
  expect(() => protectProseUrls(separate, separate.replace(url, url + "/wrong"))).toThrow();
});

test("dedenting ends nested list labels and unclosed continuation fences", () => {
  const source = "1. parent\n   - [unfinished\n2. <" + url + ">](/guide)";
  expect(() => protectProseUrls(source, source.replace(url, url + "/wrong"))).toThrow();
  for (const prefix of ["- item\n  ", "1. parent\n   - item\n     ", "> - item\n>   "]) {
    const indent = prefix.split("\n").at(-1);
    const block = prefix + "~~~text\n" + indent + url + "\n";
    const out = prefix.startsWith(">") ? "> " : "";
    const text = block + out + url;
    expect(protectProseUrls(text, text)).toBe(block + out + linked);
    expect(checkLinkBoundaries(text, text + "에").text).toBe(block + out + linked + "에");
  }
});

test("fence-like lines in metadata, comments and JSX attributes cannot hide following links", () => {
  for (const region of ["---\ndescription: |\n  ~~~\n---", "<!--\n~~~\n-->", "{/*\n```\n*/}", '<Card text="\n~~~\n" />']) {
    const source = region + "\n" + url;
    expect(() => protectProseUrls(source, source + "/wrong")).toThrow();
    expect(checkLinkBoundaries(source, source + "에").text).toBe(region + "\n" + linked + "에");
  }
});

test("tabs preserve heading, thematic break and list fence boundaries", () => {
  for (const boundary of ["##\tHeading", "*\t*\t*", "_\t_\t_"]) {
    const source = "[unfinished\n" + boundary + "\n<" + url + ">](/guide)";
    expect(() => protectProseUrls(source, source.replace(url, url + "/wrong"))).toThrow();
  }
  for (const opener of ["- item\n\t", "1.\t", "-\t"]) {
    const block = opener + "~~~\n\t" + url + "\n\t~~~\n";
    expect(protectProseUrls(block + url, block + url)).toBe(block + linked);
  }
});

test("list indentation stays on its own side of quote markers and uses tab stops", () => {
  for (const [open, next] of [["  - > ", "    > "], [">   - ", ">     "], ["1.\t", "    "], ["1.  ", "\t"]] as const) {
    const block = open + "~~~text\n" + next + url + "\n" + next + "~~~\n";
    expect(protectProseUrls(block + url, block + url)).toBe(block + linked);
    expect(checkLinkBoundaries(block, block.replace(url, url + "에")).issues).toEqual([]);
  }
});
