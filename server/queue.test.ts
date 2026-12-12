import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import type { PaseoApi } from "@getpaseo/client";
import { statuses } from "./status.ts";
import { createQueue } from "./queue.ts";

const job = (agentId: string) => ({ api: {} as PaseoApi, agentId, expected: null, revision: "x" });
test("quick acknowledgement, limited slots and no duplicate requests", async () => {
  const runs: string[] = [];
  const pending: (() => void)[] = [];
  const status = statuses();
  const q = createQueue(status, async (j) => {
    runs.push(j.agentId);
    await new Promise<void>((resolve) => pending.push(resolve));
  });
  assert.equal(q.add(job("a")), "queued");
  assert.equal(q.add(job("a")), "busy");
  q.add(job("b"));
  q.add(job("c"));
  await tick();
  assert.deepEqual(runs, ["a", "b"]);
  pending[1]();
  await tick();
  assert.deepEqual(runs, ["a", "b", "c"]);
  pending[0]();
  pending[2]();
  await tick();
  assert.equal(status.get("a").status, "idle");
  q.close();
});
test("timeout and errors clear busy state and retain only a safe reason", async () => {
  const status = statuses();
  const q = createQueue(
    status,
    async (j, s) => {
      if (j.agentId === "a") throw new Error("my secret prompt");
      await new Promise<void>((resolve) => s.addEventListener("abort", () => resolve()));
    },
    10,
  );
  q.add(job("a"));
  q.add(job("b"));
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(status.get("a").status, "error");
  assert.doesNotMatch(status.get("a").error!, /secret/);
  assert.match(status.get("b").error!, /Timed out/);
  q.close();
});
test("late completions cannot replace a newer job or show a stale error", async () => {
  const status = statuses();
  const q = createQueue(status, async (_, signal) => {
    await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
    throw new Error("failure");
  });
  q.add(job("a"));
  await tick();
  q.cancel("a");
  q.add({ ...job("a"), revision: "2" });
  await tick();
  assert.equal(status.get("a").status, "updating");
  q.close();
  await tick();
  assert.equal(status.get("a").status, "idle");
  assert.equal(q.add(job("b")), "unavailable");
});
test("shutdown waits for an owned helper to finish cleanup", async () => {
  const status = statuses();
  let cleaned = false;
  const q = createQueue(status, async (_, signal) => {
    await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
    await tick();
    cleaned = true;
  });
  q.add(job("a"));
  await q.close();
  assert.ok(cleaned);
});

test("replacing a queued request never dispatches the stale model revision", async () => {
  const seen: string[] = [];
  const status = statuses();
  const q = createQueue(status, async (item, signal) => {
    seen.push(item.agentId + item.revision);
    if (item.revision === "x")
      await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  });
  for (const id of ["a", "b", "c"]) q.add(job(id));
  q.cancelWhere((j) => j.revision === "x");
  q.add({ ...job("c"), revision: "new" });
  await tick();
  assert.deepEqual(seen, ["ax", "bx", "cnew"]);
  assert.equal(status.get("c").status, "idle");
  await q.close();
});
test("a timed-out provider releases its slot so waiting chats can complete", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const status = statuses();
  const q = createQueue(status, async (item, signal) => {
    if (item.agentId !== "c")
      await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  });
  for (const id of ["a", "b", "c"]) q.add(job(id));
  t.mock.timers.tick(60000);
  await tick();
  assert.equal(status.get("a").status, "error");
  assert.equal(status.get("b").status, "error");
  assert.equal(status.get("c").status, "idle");
  await q.close();
});
