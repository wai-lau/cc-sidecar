/* The next turn's CLI process, started before the message arrives.
 *
 * Starting it takes about 0.9 s on the droplet, and every message paid that before the model saw a
 * word (measured 2026-12-26: 1.54 s to the first model event cold, 0.69 s warm). One is started
 * when a turn ends and when the panel opens, and dropped after TTL_MS unused: it holds about
 * 240 MB of a 2 GB box, so it is not kept all day, and not started when memory is short.
 *
 * `key` is everything the process was started with that a later turn could find changed (which
 * conversation, the prompt, the card tools). A turn with another key gets a cold start.
 */

import fs from "node:fs";

const TTL_MS = 3 * 60 * 1000;
const MIN_FREE_MB = 500;

export function freeMb(read = () => fs.readFileSync("/proc/meminfo", "utf8")) {
  try {
    return Number(/^MemAvailable:\s+(\d+) kB/m.exec(read())[1]) / 1024;
  } catch {
    return 0;   // cannot tell: do not add to it
  }
}

export function createWarmer({ startup, free = freeMb, ttlMs = TTL_MS, minFreeMb = MIN_FREE_MB }) {
  let held = null;   // {key, controller, ready: Promise<WarmQuery|null>, timer}

  function drop() {
    const h = held;
    held = null;
    if (!h) return;
    clearTimeout(h.timer);
    h.ready.then((w) => { try { w?.close(); } catch { /* already gone */ } });
  }

  /** Start one for `key` unless it is already held. `build(controller)` makes its options. */
  function prepare(key, build) {
    if (held?.key === key) {
      clearTimeout(held.timer);
    } else {
      drop();
      if (free() < minFreeMb) return false;
      const controller = new AbortController();
      const h = { key, controller };
      h.ready = Promise.resolve().then(() => startup({ options: build(controller) }))
        .catch(() => { if (held === h) drop(); return null; });
      held = h;
    }
    held.timer = setTimeout(drop, ttlMs);
    held.timer.unref?.();
    return true;
  }

  /** The held process if it was started for `key`: {controller, query}. Null = start cold. */
  async function take(key) {
    const h = held;
    if (!h || h.key !== key) { drop(); return null; }
    held = null;
    clearTimeout(h.timer);
    const w = await h.ready;
    return w && { controller: h.controller, query: (prompt) => w.query(prompt) };
  }

  return { prepare, take, drop };
}
