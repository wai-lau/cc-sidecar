import assert from "node:assert/strict";
import { test } from "node:test";
import { createWarmer, freeMb } from "./warm.mjs";

function rig(over = {}) {
  const log = { started: [], closed: 0 };
  const startup = async ({ options }) => {
    log.started.push(options);
    if (over.fail) throw new Error("no CLI");
    return { query: (p) => `ran ${p}`, close: () => { log.closed += 1; } };
  };
  return { log, w: createWarmer({ startup, free: () => 900, ...over }) };
}
const build = (controller) => ({ abortController: controller });
const settle = () => new Promise((r) => setTimeout(r, 5));

test("a turn with the same key gets the started process, once", async () => {
  const { log, w } = rig();
  w.prepare("a", build);
  const got = await w.take("a");
  assert.equal(got.query("hi"), "ran hi");
  assert.equal(got.controller, log.started[0].abortController);   // /interrupt must reach it
  assert.equal(await w.take("a"), null);
  assert.equal(log.closed, 0);
});

test("another conversation or prompt gets a cold start and the old process is closed", async () => {
  const { log, w } = rig();
  w.prepare("a", build);
  assert.equal(await w.take("b"), null);
  await settle();
  assert.equal(log.closed, 1);
});

test("preparing twice for one key starts one process", async () => {
  const { log, w } = rig();
  w.prepare("a", build);
  w.prepare("a", build);
  await settle();
  assert.equal(log.started.length, 1);
  w.drop();
});

test("an unused process is closed after its time", async () => {
  const { log, w } = rig({ ttlMs: 10 });
  w.prepare("a", build);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(log.closed, 1);
  assert.equal(await w.take("a"), null);
});

test("short memory starts nothing; a failed start is a cold start, not an error", async () => {
  const low = rig({ free: () => 300 });
  assert.equal(low.w.prepare("a", build), false);
  assert.equal(low.log.started.length, 0);
  const bad = rig({ fail: true });
  bad.w.prepare("a", build);
  assert.equal(await bad.w.take("a"), null);
});

test("free memory is read from meminfo, and unreadable counts as none", () => {
  assert.equal(freeMb(() => "MemTotal: 9 kB\nMemAvailable:    1048576 kB\n"), 1024);
  assert.equal(freeMb(() => { throw new Error("no /proc"); }), 0);
});
