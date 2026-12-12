import { test } from "node:test";
import assert from "node:assert/strict";
import { Card, readCard, recordKey } from "./card.ts";
import { card, record } from "../fixtures/cards.ts";

test("bounds the model response and refuses spoofed fields", () => {
  for (const invalid of [
    { goal: " " },
    { focus: "a".repeat(800) },
    { decisions: ["a", "b", "c", "d"] },
    { source: "other" },
  ]) {
    assert.equal(Card.safeParse({ ...card, ...invalid }).success, false);
  }
});
test("only the expected chat can display a compatible record", () => {
  const stored = { [recordKey]: record };
  assert.deepEqual(readCard(stored, "a"), record);
  assert.equal(readCard(stored, "fork"), null);
  assert.equal(readCard({ [recordKey]: { ...record, version: 2 } }, "a"), null);
});
test("legacy cards stay readable until the next refresh recovers their original request", () => {
  const { originalObjective: _, ...legacy } = card;
  const stored = readCard({ [recordKey]: { ...record, card: legacy } }, "a");
  assert.ok(stored);
  assert.equal(stored.card.originalObjective, undefined);
});
