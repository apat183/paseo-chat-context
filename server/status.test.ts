import test from "node:test";
import assert from "node:assert/strict";
import { statuses } from "./status.ts";
test("status starts live, releases observers and never crosses chats", () => {
  const status = statuses();
  const seen: string[] = [];
  const stop = status.watch("a", (s) => seen.push(s.status));
  status.set("b", "updating");
  status.set("a", "updating");
  const second = status.watch("a", (s) => seen.push(s.status));
  stop();
  second();
  status.set("a", "idle");
  assert.deepEqual(seen, ["idle", "updating", "updating"]);
});
