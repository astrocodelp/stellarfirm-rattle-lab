/**
 * Textual integrity checks for a submitted proof. `antt check` decides whether the
 * proof is valid; these checks decide whether it proves the statement that was asked.
 */

const IMPORT = /^from\s+(\S+)\s+use\s+(.*)$/;
const FORBIDDEN = /^\s*(?:pub\s+)?(axiom|postulate|notation|syntax|infix[lr]?|macro|mod)(?=\s|$)/;

function significantLines(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/(^|\s)--.*$/, "").trimEnd())
    .filter((line) => line.trim() !== "");
}

function importsOf(lines) {
  const imports = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith("from ")) continue;
    let line = lines[i];
    while (i + 1 < lines.length && /^\s/.test(lines[i + 1])) line += ` ${lines[++i].trim()}`;
    const match = IMPORT.exec(line);
    if (!match) continue;
    for (const item of match[2].split(",")) {
      const [name, alias] = item.trim().split(/\s+as\s+/);
      if (name) imports.push({ module: match[1], name, local: alias ?? name });
    }
  }
  return imports;
}

/** Column-0 lines start a declaration or clause; indented lines continue it. */
function declarationsOf(lines) {
  const groups = [];
  for (const line of lines) {
    if (line.startsWith("from ")) {
      groups.push({ name: null, lines: [] });
      continue;
    }
    if (/^\s/.test(line)) {
      groups.at(-1)?.lines.push(line);
      continue;
    }
    const words = line.split(/\s+/);
    const name = words[0] === "data" ? words[1] : words[0];
    const last = groups.at(-1);
    if (last && (last.name === name || name === "unfolding")) last.lines.push(line);
    else groups.push({ name, lines: [line] });
  }
  return groups.filter((group) => group.name !== null);
}

/** The signature, with the indented lines that continue it, up to `unfolding` or the first clause. */
function statementOf(lines) {
  const end = lines.findIndex((line, i) => i > 0 && !/^\s/.test(line));
  return end < 0 ? lines : lines.slice(0, end);
}

/** Joins what `antt fmt` breaks: a line that is indented deeper than the item it belongs to continues it. */
function unwrapped(lines) {
  const item = lines[0]?.startsWith("data ") ? 2 : 0;
  const joined = [];
  for (const line of lines) {
    const indent = line.length - line.trimStart().length;
    if (joined.length > 0 && indent > item) joined[joined.length - 1] += ` ${line.trim()}`;
    else joined.push(line);
  }
  return joined.join("\n");
}

/** Returns a list of violations; an empty list means the task was left intact. */
export function integrityViolations(starterText, finalText) {
  const violations = [];
  if (/\{-|-\}/.test(finalText)) violations.push("block comments are not allowed");

  const finalLines = significantLines(finalText);
  const forbidden = finalLines.find((line) => FORBIDDEN.test(line));
  if (forbidden) violations.push(`forbidden declaration: ${forbidden.trim()}`);

  const starterLines = significantLines(starterText);
  const finalDecls = declarationsOf(finalLines);
  for (const starter of declarationsOf(starterLines)) {
    const matches = finalDecls.filter((decl) => decl.name === starter.name);
    if (matches.length !== 1) {
      violations.push(`${starter.name}: expected one declaration, found ${matches.length}`);
      continue;
    }
    const isTheorem = starter.lines.some((line) => /\?\w+/.test(line));
    const expected = isTheorem ? statementOf(starter.lines) : starter.lines;
    const actual = isTheorem ? statementOf(matches[0].lines) : matches[0].lines;
    if (unwrapped(expected) !== unwrapped(actual)) {
      violations.push(`${starter.name}: ${isTheorem ? "statement" : "definition"} changed`);
    }
  }

  const finalImports = importsOf(finalLines);
  for (const { module, name } of importsOf(starterLines)) {
    for (const item of finalImports) {
      if (item.local === name && (item.module !== module || item.name !== name)) {
        violations.push(`${name}: imported from ${item.module} instead of ${module}`);
      }
    }
    if (finalDecls.some((decl) => decl.name === name)) violations.push(`${name}: redefined locally`);
  }
  return violations;
}
