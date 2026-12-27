// A translated sentence can attach punctuation or a Korean particle to a bare
// URL. Only the English source tells us where an international URL ends.
type Url = { start: number; end: number; value: string; kind: "bare" | "angle" | "destination" };
export type LinkIssue = { line: number; message: string; fixable: boolean };

const fenceOpener = /^(?<prefix>(?:[ \t]*>|[ \t]*(?:[-+*]|\d{1,9}[.)])(?=[ \t]))*[ \t]*)(?<fence>`{3,}(?!`)(?=[^`\n]*$)|~{3,})[^\n]*(?:\n|$)/m;

function expandTabs(line: string): string {
  if (!line.includes("\t")) return line;
  let column = 0;
  return line.split("\t").map((part, i) => {
    const spaces = i ? 4 - column % 4 : 0;
    column += spaces + part.length;
    return " ".repeat(spaces) + part;
  }).join("");
}

// An empty marker or noninitial number cannot interrupt plain prose. At
// sibling indentation it can start a new item, even after a quoted list.
function* blockStarts(text: string, start: number): Generator<{ start: number; indent: number }, void, number | undefined> {
  let depth = 0;
  const lists: number[] = [];
  let paragraph = false;
  let skipTo = start;
  for (const line of text.matchAll(/^(?<!\r)[^\r\n]*/gm)) {
    if (line.index < skipTo) continue;
    const expanded = expandTabs(line[0]);
    const quote = /^(?: *> ?)+/.exec(expanded)?.[0] ?? "";
    const level = quote.replace(/[ \t]/g, "").length;
    const content = expanded.slice(quote.length);
    const body = content.trimStart();
    const indent = content.length - body.length;
    const container = level > 0 && level !== depth;
    const leavingQuote = level < depth;
    const listIndent = lists.at(-1) ?? 0;
    const sibling = leavingQuote || (listIndent > 0 && indent < listIndent);
    const offset = container || leavingQuote ? 0 : lists.findLast((n) => n <= indent) ?? 0;
    const marker = indent < offset + 4 && /^(?:([-+*])|(\d{1,9})[.)])( +|$)/.exec(body);
    const item = marker && (!paragraph || container || sibling ||
      (body.length > marker[0].length && (marker[1] || Number(marker[2]) === 1)));
    const heading = /^#{1,6}(?: |$)/.test(body);
    const block = !body || heading || /^(?:`{3,}|~{3,}|[=-]+ *$|(?:\* *){3,}$|(?:_ *){3,}$|(?:- *){3,}$)/.test(body);
    if (container || (leavingQuote && (block || item))) lists.length = 0;
    if (body && (block || item || !paragraph)) {
      while (lists.length && lists.at(-1)! > indent) lists.pop();
    }
    if (marker && item) lists.push(indent + marker[0].length);

    const opener = fenceOpener.test(line[0]);
    if (container || block || item || opener || !paragraph) {
      skipTo = (yield { start: line.index, indent: lists.at(-1) ?? 0 }) ?? 0;
    }
    paragraph = !opener && !!body && !heading && !(item && marker && marker[0] === body);
    if (level || block || item) depth = level;
  }
}

// Strip only the enclosing container on each line. A fence ends when its
// quote or list ends, even if no closing delimiter was supplied.
function fenceEnd(text: string, start: number, prefix: string, fence: string, listIndent: number) {
  const closing = new RegExp("^" + fence[0] + "{" + fence.length + ",}[ \\t]*$");
  // Include leading indentation with its list marker, before any nested quote.
  const containers = Array.from(expandTabs(prefix).matchAll(/> ?| *(?:[-+*]|\d{1,9}[.)]) +/g),
    ([part]) => part.startsWith(">") ? ">" : part);
  // A continuation fence can inherit indentation without repeating a marker.
  const explicit = containers.reduce((n, token) => n + (token === ">" ? 0 : token.length), 0);
  if (listIndent > explicit) containers.push(" ".repeat(listIndent - explicit));
  const lines = /[^\n]*(?:\n|$)/gy;
  lines.lastIndex = start;
  while (lines.lastIndex < text.length) {
    const line = lines.exec(text)!;
    let body = expandTabs(line[0].replace(/\r?\n$/, ""));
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
  fenceOpener,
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
  const blocks = blockStarts(text, start);
  let next = blocks.next().value;
  let match;
  while ((match = scanner.exec(text))) {
    const { angle, open, close, ref, bare, ticks, prefix, fence } = match.groups!;
    while (next && next.start < match.index) {
      labels.length = 0;
      next = blocks.next().value;
    }
    // Only the tokenizer can open a fence. A preceding comment or JSX tag
    // may already have consumed a line that looks like an opener.
    if (fence) {
      scanner.lastIndex = fenceEnd(text, scanner.lastIndex, prefix!, fence, next ? next.indent : 0);
      labels.length = 0;
      next = blocks.next(scanner.lastIndex).value;
      continue;
    }
    if (next && next.start === match.index) {
      labels.length = 0;
      next = blocks.next().value;
    }
    if (ticks && next && scanner.lastIndex > next.start) {
      // This opener has no closer in its block. Rescan the following prose.
      scanner.lastIndex = match.index + ticks.length;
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
