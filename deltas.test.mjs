import assert from "node:assert/strict";
import { test } from "node:test";
import { deltaFrame } from "./deltas.mjs";

const ev = (event, extra = {}) => (
  { type: "stream_event", parent_tool_use_id: null, event, ...extra });

test("a text block opens with `first`, then carries its pieces", () => {
  assert.deepEqual(
    deltaFrame(ev({ type: "content_block_start", content_block: { type: "text", text: "" } })),
    { type: "text_delta", first: true, text: "" });
  assert.deepEqual(
    deltaFrame(ev({ type: "content_block_delta", delta: { type: "text_delta", text: "Hi" } })),
    { type: "text_delta", text: "Hi" });
});

test("thinking, tool input, other messages and a subagent's words make no frame", () => {
  const text = { type: "content_block_delta", delta: { type: "text_delta", text: "Hi" } };
  for (const m of [
    ev({ type: "content_block_start", content_block: { type: "thinking", thinking: "" } }),
    ev({ type: "content_block_delta", delta: { type: "input_json_delta", partial_json: "{" } }),
    ev({ type: "message_stop" }),
    ev(text, { parent_tool_use_id: "toolu_1" }),
    { type: "assistant", message: { content: [{ type: "text", text: "Hi" }] } },
    null,
  ]) assert.equal(deltaFrame(m), null);
});
