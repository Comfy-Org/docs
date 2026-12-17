// A translated sentence can attach punctuation or a Korean particle to a bare
// URL. Only the English source tells us where an international URL ends.
type Url = { start: number; end: number; value: string; bare: boolean };
export type LinkIssue = { line: number; message: string; fixable: boolean };

// Skip literal MDX contexts before looking for prose URLs. Consume complete
// links so a URL used as the label isn't counted as a second destination.
const tokens = new RegExp([
  /^[ \t]*(?<backticks>`{3,})(?!`)[^\n]*\n[\s\S]*?^[ \t]*\k<backticks>`*[ \t]*\r?$/,
  /^[ \t]*(?<tildes>~{3,})(?!~)[^\n]*\n[\s\S]*?^[ \t]*\k<tildes>~*[ \t]*\r?$/,
  /<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/,
  /(?<!`)(?<ticks>`+)(?!`)[\s\S]*?(?<!`)\k<ticks>(?!`)/,
  /<(?<angle>https?:\/\/[^\s<>]+)>/,
  /<\/?[A-Za-z][\w.:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^"'<>])*)?\/?>/,
  /^[ \t]*\[[^\]\n]+\]:[ \t]*(?<ref>https?:\/\/\S+)/,
  /(?<label>\[)/,
  /(?<bare>https?:\/\/(?:(?!(?<![=/])https?:\/\/)[^\s<>`"'()\[\]]|\([^()\s]*\))+)/,
].map((pattern) => pattern.source).join("|"), "gm");

// Read the entire label before looking at the destination. A URL in the
// label or optional title is display text, even for a relative or mailto link.
function inlineLink(text: string, start: number) {
  let depth = 1;
  let pos = start + 1;
  for (; pos < text.length && depth; pos++) {
    if (text[pos] === "\\") pos++;
    else if (text[pos] === "[") depth++;
    else if (text[pos] === "]") depth--;
    else if (text[pos] === "\n" && text[pos + 1] === "\n") return;
  }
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
  let match;
  while ((match = scanner.exec(text))) {
    const { angle, label, ref, bare } = match.groups!;
    if (label) {
      const link = inlineLink(text, match.index);
      if (!link) continue;
      scanner.lastIndex = link.end;
      if (/^https?:\/\//.test(link.destination)) {
        found.push({ start: match.index, end: link.end, value: link.destination, bare: false });
      }
      continue;
    }
    const value = angle ?? ref ?? bare?.replace(/[.,;:!?]+$/, "");
    if (!value) continue;
    found.push({ start: match.index, end: match.index + value.length, value, bare: !!bare });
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
    const { start, end, value, bare } = target;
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
