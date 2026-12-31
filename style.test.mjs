import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

// Exec's voice is its own system prompt (S-9). No plugin, output style or settings file may
// add to it, so every place that starts the model says so itself.
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8")
  .replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
const MODULES = fs.readdirSync(new URL(".", import.meta.url))
  .filter((f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs"));

test("no settings file is read, for a turn or a title", () => {
  for (const f of ["server.mjs", "title-gen.mjs"]) {
    assert.deepEqual(read(f).match(/settingSources:[^\n]*/g), ["settingSources: [],"], f);
  }
});

test("no module gives the model a plugin, an output style or Claude Code's own prompt", () => {
  for (const f of MODULES) {
    assert.doesNotMatch(read(f), /\bplugins\s*:|\boutputStyle\b|--plugin-dir|\bpreset\s*:/, f);
  }
});

// warm.mjs only passes on the options it is given.
test("only these modules start the model", () => {
  const starters = MODULES.filter((f) => /[^.\w](query|startup)\(\{/.test(read(f)));
  assert.deepEqual(starters.sort(), 
    ["probe-tools.mjs", "server.mjs", "title-gen.mjs", "warm.mjs"]);
});
