import { test } from "node:test";
import assert from "node:assert/strict";
import { generation, display, targetView, choiceProblem } from "./settings.ts";
import { catalogue } from "./catalogue.ts";

const pair = { providerId: "claude", modelId: "claude-haiku-5-5" };
const available = catalogue([
  { provider: "claude", source: "builtin", status: "ready", models: [{ id: pair.modelId, label: "Fast" }] },
]);
test("new installation has no choice, and device settings cannot change the saved host choice", () => {
  assert.deepEqual(generation.schema.parse({}), { choice: null, automatic: true });
  assert.deepEqual(generation.schema.parse({ choice: pair, automatic: false }), {
    choice: pair,
    automatic: false,
  });
  assert.equal(generation.schema.safeParse({ choice: { providerId: "dev" } }).success, false);
  assert.deepEqual(display.schema.parse({}), { hover: true, inline: false, openIn: "dialog" });
  assert.equal(targetView("explorer", true), "dialog");
  assert.equal(targetView("explorer", false), "explorer");
});
test("a lost selection is never replaced with a model sharing its label", () => {
  assert.equal(choiceProblem(pair, available, ["claude"]), null);
  assert.ok(choiceProblem(pair, [], ["claude"]));
  assert.ok(choiceProblem(pair, available, []));
  assert.ok(choiceProblem({ ...pair, modelId: "different" }, available, ["claude"]));
  assert.ok(choiceProblem(pair, [{ ...available[0], source: "custom" }], ["claude"]));
});
test("Dialog is the default, saved preferences survive and hover is independent", () => {
  for (const view of ["dialog", "tab", "explorer", "popover"] as const) {
    const pref = display.schema.parse({ openIn: view });
    assert.equal(pref.hover, true);
    assert.equal(targetView(pref.openIn, false), view);
    assert.equal(targetView(pref.openIn, true), view === "explorer" ? "dialog" : view);
    assert.equal(display.schema.parse({ ...pref, hover: false }).openIn, view);
  }
});

test("host preferences survive serialisation and clearing an explicit provider", () => {
  for (const choice of [null, pair, { providerId: "other", modelId: "organization/name" }]) {
    for (const automatic of [true, false]) {
      const state = generation.schema.parse({ choice, automatic });
      assert.deepEqual(generation.schema.parse(JSON.parse(JSON.stringify(state))), { choice, automatic });
      assert.equal(generation.schema.parse({ ...state, choice: null }).choice, null);
    }
  }
});
test("unverified routes stay unavailable even if the host lists them as supported", () => {
  for (const provider of ["codex", "antigravity", "unknown"]) {
    const list = [{ ...available[0], provider }];
    assert.ok(choiceProblem({ ...pair, providerId: provider }, list, [provider]));
  }
});
