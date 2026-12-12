import test from "node:test";
import assert from "node:assert/strict";
import { manualRequest } from "./actions.ts";
import { record } from "../fixtures/cards.ts";
test("refuses busy actions or mismatched chat and only sends the displayed revision", () => {
  assert.equal(manualRequest("a", record, true), null);
  assert.equal(manualRequest("b", record, false), null);
  assert.deepEqual(manualRequest("a", record, false), { agentId: "a", expected: "first" });
  assert.deepEqual(manualRequest("b", null, false), { agentId: "b", expected: null });
});
