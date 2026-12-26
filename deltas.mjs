/* The words of a reply as the model writes them.
 *
 * The SDK hands over a text block only once it is finished, so a long answer sat behind the cursor
 * for the seconds it took to write. With `includePartialMessages` it also relays the API's own
 * stream events; this turns the text ones into frames.
 *
 * They are EXTRA: the whole block still goes out as a `text` frame when it ends, and a reader that
 * does not know `text_delta` (the Pi's chat speaks each `text` as one message) skips them. `first`
 * opens a block, so a block the API restarts replaces its first half instead of following it.
 */

export function deltaFrame(msg) {
  if (msg?.type !== "stream_event" || msg.parent_tool_use_id) return null;
  const e = msg.event;
  if (e?.type === "content_block_start" && e.content_block?.type === "text") {
    return { type: "text_delta", first: true, text: e.content_block.text || "" };
  }
  if (e?.type === "content_block_delta" && e.delta?.type === "text_delta" && e.delta.text) {
    return { type: "text_delta", text: e.delta.text };
  }
  return null;
}
