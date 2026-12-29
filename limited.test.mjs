import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import {
  fromAway, gateFor, homeAt, LIMITED_BUILTINS, LIMITED_ENV, LIMITED_EXEC_TOOLS, LIMITED_TOOLS,
  plainAt,
} from "./limited.mjs";

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const inside = () => ({ ok: true });

test("a limited turn has the card tools and web search, and nothing else", () => {
  assert.deepEqual(LIMITED_BUILTINS, ["WebSearch"]);
  for (const name of [
    "Read", "Write", "Edit", "NotebookEdit", "Bash", "BashOutput", "KillShell", "Glob", "Grep",
    "WebFetch", "mcp__exec__update_context", "mcp__archive__list_conversations",
    "mcp__archive__search_conversations", "mcp__archive__read_conversation",
  ]) assert.ok(!LIMITED_TOOLS.includes(name), name);
  // Only tools the full set has too: a renamed one must not linger here unseen.
  const full = read("./exec-tools.mjs").split("export const EXEC_TOOLS = [")[1].split("]")[0];
  for (const n of LIMITED_EXEC_TOOLS) assert.ok(full.includes(`"${n}"`), n);
});

test("the gate refuses what the turn's list lacks, and still checks the path", async () => {
  const gate = gateFor(LIMITED_TOOLS, inside);
  for (const name of ["Bash", "WebFetch", "mcp__exec__update_context", "SomethingNew"]) {
    assert.equal((await gate(name, {})).behavior, "deny", name);
  }
  const input = { id: "c1" };
  assert.deepEqual(await gate("mcp__exec__archive_card", input),
    { behavior: "allow", updatedInput: input });
  const out = gateFor(["Read"], () => ({ ok: false, reason: "no" }));
  assert.equal((await out("Read", {})).behavior, "deny");
});

test("the server picks the short set by path, for the turn and for the started process", () => {
  const src = read("./server.mjs");
  for (const line of [
    'handleQuery(req, res, body, req.url === "/query-limited")',
    'warmUp(req.url === "/warm-limited")',
    "turnMessages(await turnSetup(limited), makeInput",
    "...sandboxOptions(limited),",
    "tools: limited ? LIMITED_BUILTINS : BUILTIN_TOOLS,",
    "mcpServers: mcpServers(limited),",
    "canUseTool: limited ? canUseLimitedTool : canUseTool,",
    "JSON.stringify([Boolean(limited), resume",
    "const signin = !limited && pendingLogin();",
    "delete body.files;", "prompt = limited ? plainAt(prompt) : homeAt(prompt);",
    "env: childEnv(limited),",
  ]) assert.ok(src.includes(line), line);
});

test("a file named in the message is not read", () => {
  assert.equal(LIMITED_ENV.CLAUDE_CODE_DISABLE_ATTACHMENTS, "1");
  assert.equal(plainAt("@/a/b '@c.txt' x@/d\n@\"e f\" @srv:r"),
    "@ /a/b '@ c.txt' x@ /d\n@ \"e f\" @ srv:r");
  assert.equal(plainAt("mail a@b, 5 @ 2$"), "mail a@b, 5 @ 2$");
});

test("a stored turn keeps its mark, and typed text cannot make one", () => {
  assert.ok(fromAway("<exec-context>\nTYPED ON THE PI AWAY FROM HOME: x\n</exec-context>\n\nhi"));
  assert.ok(!fromAway("<exec-context>\nTODAY: x\n</exec-context>\n\nTYPED ON THE PI AWAY FROM HOME"));
  assert.ok(!fromAway("TYPED ON THE PI AWAY FROM HOME"));
  assert.ok(!fromAway(undefined));
});

test("a full turn opens files of the sandbox only by name", () => {
  for (const p of ["@/etc/passwd", "@~/.claude/x", '@"/a b"', "@'/a'", "@../x", "@a/../../x", "@..",
    "x @/a", '@"a b/../../x"']) {
    assert.equal(homeAt(p), p.replace("@", "@ "), p);
  }
  for (const p of ["@notes.txt", "@uploads/a.pdf", "mail a@b, 5 @ 2", "@bob", "hm @bob..."]) {
    assert.equal(homeAt(p), p, p);
  }
});
