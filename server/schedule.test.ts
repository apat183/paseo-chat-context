import test from "node:test";
import assert from "node:assert/strict";
import { schedule, eligible } from "./schedule.ts";

test("only successful interactive turns qualify", () => {
  const a = { workspaceId: "w", parentAgentId: null, background: false };
  assert.ok(eligible(a, "completed"));
  for (const reason of ["failed", "canceled"]) assert.ok(!eligible(a, reason));
  assert.ok(!eligible({ ...a, parentAgentId: "p" }, "completed"));
  assert.ok(!eligible({ ...a, background: true }, "completed"));
  assert.ok(!eligible({ ...a, workspaceId: null }, "completed"));
});
test("follow-up at second nine folds in the previous turn without duplicate timers", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = schedule();
  const ran: string[] = [];
  s.wait("a", "1", () => ran.push("1"));
  t.mock.timers.tick(9000);
  s.cancel("a");
  s.wait("a", "2", () => ran.push("2"));
  t.mock.timers.tick(9999);
  s.wait("a", "2", () => ran.push("duplicate"));
  assert.equal(ran.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual([...ran], ["2"]);
  s.wait("a", "2", () => ran.push("duplicate"));
  s.wait("b", "3", () => ran.push("b"));
  s.cancel("b");
  t.mock.timers.tick(12000);
  assert.deepEqual([...ran], ["2"]);
  s.wait("a", "4", () => ran.push("4"));
  s.clear();
  t.mock.timers.tick(12000);
  assert.deepEqual([...ran], ["2"]);
});

test("live checkpoints follow turn age, resume on the next boundary and release their timers", async (t) => {
  const { liveTimers } = await import("./schedule.ts");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const timers = liveTimers();
  const minutes: number[] = [];
  const run = () => {
    minutes.push(Date.now() / 60000);
  };
  timers.start("a", 0, run);
  timers.start("a", 0, run);
  for (let i = 1; i <= 91; i++) t.mock.timers.tick(60000);
  assert.deepEqual(minutes, [1, 5, 10, 20, 30, 60, 90]);
  timers.cancel("a");
  t.mock.timers.tick(60 * 60000);
  assert.equal(minutes.length, 7);
  timers.start("b", Date.now() - 13 * 60000, run);
  t.mock.timers.tick(7 * 60000 - 1);
  assert.equal(minutes.length, 7);
  t.mock.timers.tick(1);
  assert.equal(minutes.length, 8);
  timers.clear();
  t.mock.timers.tick(60 * 60000);
  assert.equal(minutes.length, 8);
});
