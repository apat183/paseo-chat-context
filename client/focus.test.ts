import test from "node:test";
import assert from "node:assert/strict";
import { focusedChat, collapsedLine } from "./focus.ts";
import { record } from "../fixtures/cards.ts";
test("reads the focused main agent and clears on file, unknown or missing tab", () => {
  const tabs = [
    { id: "1", panelId: "paseo/agent", params: { agentId: "a" } },
    { id: "2", panelId: "paseo/agent", params: { agentId: "b" } },
    { id: "3", panelId: "paseo/file", params: { agentId: "a" } },
    { id: "4", panelId: "paseo/agent", params: { agentId: 3 } },
  ];
  assert.equal(focusedChat({ tabs, focusedTabId: "1" }), "a");
  assert.equal(focusedChat({ tabs, focusedTabId: "2" }), "b");
  for (const focusedTabId of ["3", "4", "5", null]) assert.equal(focusedChat({ tabs, focusedTabId }), null);
});
test("a collapsed footer keeps focus visible with an open item as fallback", () => {
  assert.equal(collapsedLine(record.card), record.card.focus);
  assert.equal(collapsedLine({ ...record.card, focus: "" }), record.card.open[0]);
});
