import test from "node:test";
import assert from "node:assert/strict";
import { preview, age, stateFor } from "./presentation.ts";
import { record } from "../fixtures/cards.ts";

test("hover preview is short, identifies the action and can be turned off", () => {
  const long = { ...record.card, goal: "long ".repeat(52) };
  assert.ok(preview(long, true)!.includes("Verify the labels"));
  assert.ok(preview(long, true)!.length <= 180);
  assert.equal(preview(long, false), undefined);
  assert.equal(age(0, 125000), "2m");
});
test("updating never hides the previous card and a late event is ignored", () => {
  const active = { agentId: "a", status: "updating" as const };
  assert.equal(stateFor("a", true, true, false, active).busy, true);
  assert.equal(stateFor("b", false, true, false, active).action, "Generate");
  assert.equal(stateFor("a", false, false, false, undefined).action, "Choose a model");
  assert.equal(stateFor("a", true, true, true, active).label, "Preparing live summary…");
});
test("a remembered objective wins over the new goal on hover", () => {
  const text = preview({ ...record.card, goal: "Work on a different task." }, true);
  assert.ok(text?.includes("Make the order status easier to read."));
  assert.ok(!text?.includes("different task"));
});
test("a saved card can be refreshed even when a restored chat has no message timestamp", () => {
  const empty = { agentId: "a", status: "empty" as const };
  assert.equal(stateFor("a", true, true, false, empty).action, "Refresh");
  assert.equal(stateFor("a", false, true, false, empty).label, "Waiting for the first reply");
});
test("in-progress cards stay labelled and cannot be refreshed as completed turns", () => {
  const event = { agentId: "a", status: "idle" as const, preview: record };
  const current = stateFor("a", true, true, true, event);
  assert.match(current.label, /In progress/);
  assert.equal(current.busy, true);
  assert.equal(stateFor("b", false, true, true, event).label, "Chat active");
  assert.match(stateFor("a", true, true, false, { ...event, status: "waiting" }).label, /In progress/);
});
