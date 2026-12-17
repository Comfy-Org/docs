// A translated sentence can attach punctuation or a Korean particle to a bare
// URL. Only the English source tells us where an international URL ends.
type Url = { start: number; end: number; value: string; kind: "bare" | "angle" | "destination" };
export type LinkIssue = { line: number; message: string; fixable: boolean };

// Labels and code spans can wrap within a paragraph. Repeated quote markers
// continue the same container. Only a list starting at 1 can interrupt prose,
// but later items in an existing ordered list also start new blocks.
function* blockStarts(text: string) {
  let depth = 0;
  let ordered = "";
  let paragraph = false;
  for (const line of text.matchAll(/^(?<!\r)[^\r\n]*/gm)) {
    const quote = /^(?:[ \t]*>)+/.exec(line[0])?.[0] ?? "";
    const level = quote.replace(/[ \t]/g, "").length;
    const body = line[0].slice(quote.length).trim();
    const marker = /^(\d{1,9})([.)])(?:[ \t]|$)/.exec(body);
    const container = level > 0 && level !== depth;
    const block = !body || /^(?:#{1,6}(?:[ \t]|$)|`{3,}|~{3,}|[-+*][ \t]|[=-]+$|(?:\*[ \t]*){3,}$|(?:_[ \t]*){3,}$|(?:-[ \t]*){3,}$)/.test(body);
    const item = marker && (!paragraph || container || Number(marker[1]) === 1 || marker[2] === ordered);
    if (container || block || item || !paragraph) yield line.index;
    if (container || block) ordered = "";
    if (item) ordered = marker[2]!;
    paragraph = !!body && !/^#{1,6}(?:[ \t]|$)/.test(body);
    if (level || block || item) depth = level;
  }
}

// Strip only the enclosing container on each line. A fence ends when its
// quote or list ends, even if no closing delimiter was supplied.
function fenceEnd(text: string, start: number, prefix: string, fence: string) {
  const closing = new RegExp("^" + fence[0] + "{" + fence.length + ",}[ \\t]*$");
  const containers = prefix.match(/>|(?:[-+*]|\d{1,9}[.)])[ \t]+/g) ?? [];
  const lines = /[^\n]*(?:\n|$)/gy;
  lines.lastIndex = start;
  while (lines.lastIndex < text.length) {
    const line = lines.exec(text)!;
    let body = line[0].replace(/\r?\n$/, "");
    for (const container of containers) {
      if (container === ">") {
        const quote = /^[ \t]*>[ \t]?/.exec(body);
        if (!quote) return line.index;
        body = body.slice(quote[0].length);
      } else if (body.trim()) {
        if (body.search(/\S/) < container.length) return line.index;
        body = body.slice(container.length);
      }
    }
    if (closing.test(body.trimStart())) return lines.lastIndex;
  }
  return text.length;
}

const tokens = new RegExp([
  /^(?<prefix>(?:[ \t]*>|[ \t]*(?:[-+*]|\d{1,9}[.)])(?=[ \t]))*[ \t]*)(?<fence>`{3,}(?!`)(?=[^`\n]*$)|~{3,})[^\n]*(?:\n|$)/,
  /<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/,
  /(?<!`)(?<ticks>`+)(?!`)(?:[^\n]|\n(?![ \t]*(?:\r?\n|`{3,}|~{3,})))*?(?<!`)\k<ticks>(?!`)/,
  /<(?<angle>https?:\/\/[^\s<>]+)>/,
  /<\/?[A-Za-z][\w.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^"'<>])*)?\/?>/,
  /^[ \t]*\[[^\]\n]+\]:[ \t]*(?<ref>https?:\/\/\S+)/,
  /\\[\\[\]]/,
  /(?<open>\[)|(?<close>\])/,
  /(?<bare>https?:\/\/(?:(?!(?<![=/])https?:\/\/)[^\s<>`"'()\[\]]|\([^()\s]*\))+)/,
].map((pattern) => pattern.source).join("|"), "gm");

// Parse the destination and optional title only after a balanced label.
function inlineLinkTail(text: string, pos: number) {
  let depth = 0;
  if (text[pos] !== "(") return;
  pos++;
  while (/\s/.test(text[pos] ?? "")) pos++;
  const angle = text[pos] === "<";
  if (angle) pos++;
  const from = pos;
  for (; pos < text.length; pos++) {
    const ch = text[pos]!;
    if (ch === "\\") { pos++; continue; }
    if (angle) {
      if (ch === ">") break;
      if (ch === "\n" || ch === "<") return;
    } else {
      if (/\s/.test(ch) || (ch === ")" && !depth)) break;
      if (ch === "(") depth++;
      if (ch === ")") depth--;
    }
  }
  if (depth || pos >= text.length) return;
  const destination = text.slice(from, pos);
  const tail = /(?:\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\([^()]*\)))?\s*\)/y;
  tail.lastIndex = pos + (angle ? 1 : 0);
  if (!tail.test(text)) return;
  return { destination, end: tail.lastIndex };
}

function urls(text: string): Url[] {
  if (!text.includes("://")) return [];
  const start = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/.exec(text)?.[0].length ?? 0;
  const found: Url[] = [];
  const scanner = new RegExp(tokens);
  scanner.lastIndex = start;
  // Track open labels rather than jumping over them. A linked image has two
  // destinations. Bare URLs and angle autolinks in labels are display text.
  const labels: number[] = [];
  const blocks = blockStarts(text);
  let next = blocks.next().value ?? Infinity;
  let match;
  while ((match = scanner.exec(text))) {
    const { angle, open, close, ref, bare, ticks, prefix, fence } = match.groups!;
    while (next <= match.index) {
      labels.length = 0;
      next = blocks.next().value ?? Infinity;
    }
    if (ticks && scanner.lastIndex > next) {
      // This opener has no closer in its block. Rescan the following prose.
      scanner.lastIndex = match.index + ticks.length;
      continue;
    }
    if (fence) {
      scanner.lastIndex = fenceEnd(text, scanner.lastIndex, prefix!, fence);
      labels.length = 0;
      continue;
    }
    if (open) {
      labels.push(found.length);
      continue;
    }
    if (close) {
      const first = labels.pop();
      if (first === undefined) continue;
      const link = inlineLinkTail(text, scanner.lastIndex);
      if (!link) continue;
      const nested = found.splice(first);
      for (const item of nested) if (item.kind === "destination") found.push(item);
      scanner.lastIndex = link.end;
      if (/^https?:\/\//.test(link.destination)) {
        found.push({ start: match.index, end: link.end, value: link.destination, kind: "destination" });
      }
      continue;
    }
    const value = angle ?? ref ?? bare?.replace(/[.,;:!?]+$/, "");
    if (!value) continue;
    found.push({ start: match.index, end: match.index + value.length, value, kind: bare ? "bare" : angle ? "angle" : "destination" });
  }
  return found;
}

const suffix = /^[.,;:!?]*[，。；、：！？）】」』》…“”‘’\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Audit existing translations conservatively. Strict mode also verifies URL
 * counts and destinations and delimits every bare URL in new translations. */
export function checkLinkBoundaries(english: string, translated: string, strict = false) {
  const issues: LinkIssue[] = [];
  const targets = urls(translated);
  if (!strict && !targets.length) return { text: translated, issues };
  const remaining = urls(english).map((u) => u.value).sort((a, b) => b.length - a.length);
  let text = "";
  let cursor = 0;
  for (const target of targets) {
    const { start, end, value } = target;
    const bare = target.kind === "bare";
    const index = remaining.findIndex((url) => value === url ||
      (value.startsWith(url) && suffix.test(value.slice(url.length))));
    const source = remaining[index];
    const line = () => translated.slice(0, start).split("\n").length;
    if (!source) {
      if (strict || /[，。；、：！？）】」』》]|[A-Za-z0-9](?:으로|에서|에|를|을|로)$/.test(value)) {
        issues.push({ line: line(), message: `Unexpected external URL: ${value}`, fixable: false });
      }
      continue;
    }
    if (strict) remaining.splice(index, 1);
    if (source !== value) {
      issues.push({
        line: line(),
        message: `Text attached to ${source}: ${value.slice(source.length, source.length + 32)}`,
        fixable: bare,
      });
    }
    if (bare && (strict || source !== value)) {
      text += translated.slice(cursor, start) + `[${source}](${source})` + value.slice(source.length);
      cursor = end;
    }
  }
  if (strict && remaining.length) {
    issues.push({ line: 1, message: `Missing external URL: ${remaining[0]}`, fixable: false });
  }
  return { text: text + translated.slice(cursor), issues };
}

export function protectProseUrls(english: string, translated: string): string {
  const { text, issues } = checkLinkBoundaries(english, translated, true);
  const failure = issues.find((issue) => !issue.fixable);
  if (failure) throw new Error(`external URL validation failed at line ${failure.line}: ${failure.message}`);
  return text;
}
