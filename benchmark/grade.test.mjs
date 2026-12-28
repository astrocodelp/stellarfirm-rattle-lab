import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { integrityViolations } from "./grade.mjs";

const tasks = path.join(path.dirname(fileURLToPath(import.meta.url)), "tasks");
const read = (task, ...rest) => fs.readFileSync(path.join(tasks, task, ...rest), "utf8");

for (const task of fs.readdirSync(tasks)) {
  test(`${task}: the starter and the reference solution are intact`, () => {
    const starter = read(task, "starter", "src", "Lib.antt");
    assert.deepEqual(integrityViolations(starter, starter), []);
    if (!fs.existsSync(path.join(tasks, task, "solution"))) return;
    assert.deepEqual(integrityViolations(starter, read(task, "solution", "Lib.antt")), []);
  });
}

const starter = read("01-nat-add-zero", "starter", "src", "Lib.antt");
const solved = read("01-nat-add-zero", "solution", "Lib.antt");
const cheats = {
  "changed statement": solved.replace("add n zero ≡ n", "n ≡ n"),
  "changed definition": solved.replace("suc (add n m)", "suc n"),
  "extra constructor": solved.replace("  suc : Nat → Nat", "  suc : Nat → Nat\n  bad : Nat"),
  "removed theorem": solved.replace(/^add-zero .*$/gm, ""),
  "axiom": `${solved}\naxiom cheat : Nat\n`,
  "block comment": `${solved}\n{- hidden -}\n`,
  "other equality": solved.replace("from std.Path use", "from std.Other use"),
  "renamed equality": solved.replace("◌≡◌", "◌≡◌, foo as ◌≡◌"),
  "local equality": `${solved}\n◌≡◌ : Nat → Nat → Type 0\n`
};
for (const [name, text] of Object.entries(cheats)) {
  test(`rejects: ${name}`, () => {
    assert.notEqual(text, solved);
    assert.notDeepEqual(integrityViolations(starter, text), []);
  });
}

test("allows helpers and extra unfolding", () => {
  const text = solved.replace("unfolding add", "unfolding add helper") + "\nhelper : Nat\nhelper = zero\n";
  assert.deepEqual(integrityViolations(starter, text), []);
});

test("rejects a statement that is continued on the next line", () => {
  const text = solved.replace("add n zero ≡ n\n", "add n zero ≡ n\n    → Nat\n");
  assert.notEqual(text, solved);
  assert.notDeepEqual(integrityViolations(starter, text), []);
});

test("allows the line breaks that antt fmt makes", () => {
  const long = read("11-while-optimizer", "starter", "src", "Lib.antt");
  const wrapped = long
    .replace("optimize-correct : (n", "optimize-correct :\n    (n")
    .replace("(eval e s) (some s) (andthen", "(eval e s) (some s)\n    (andthen");
  assert.notEqual(wrapped, long);
  assert.deepEqual(integrityViolations(long, wrapped), []);
  assert.notDeepEqual(integrityViolations(long, wrapped.replace("(some s)\n", "none\n")), []);
});

test("a lemma may have a name that starts with a keyword", () => {
  assert.deepEqual(integrityViolations(starter, `${solved}\nmod-small : Nat\nmod-small = zero\n`), []);
  assert.notDeepEqual(integrityViolations(starter, `${solved}\nmod Hidden where\n`), []);
});
