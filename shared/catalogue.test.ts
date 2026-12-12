import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogue, findChoice, discover, readyCatalogue } from "./catalogue.ts";

const models = [
  { id: "org/mini", label: "Mini" },
  { id: "retired", label: "Legacy", isSelectable: false },
];
const source = [
  { provider: "dev", label: "Partner", enabled: true, status: "ready", models },
  { provider: "codex", enabled: false, status: "ready", models },
  { provider: "other", enabled: true, status: "ready", models, shownModels: ["other"] },
  { provider: "loading", enabled: true, status: "loading" },
];
test("honours enabled providers, selectable models and visibility", () => {
  const choices = catalogue(source);
  assert.deepEqual(
    choices.map((c) => c.provider),
    ["dev", "other", "loading"],
  );
  assert.deepEqual(
    choices[0].models.map((m) => m.id),
    ["org/mini"],
  );
  assert.equal(choices[1].models.length, 0);
  assert.equal(choices[2].status, "loading");
});
test("matches the provider and full model ID, never a label or a partial ID", () => {
  const list = catalogue(source);
  assert.equal(findChoice(list, { providerId: "dev", modelId: "org/mini" })?.label, "Mini");
  for (const providerId of ["other", "dev", "codex"]) {
    assert.equal(findChoice(list, { providerId, modelId: "mini" }), undefined);
  }
});
test("a loading provider that times out does not hide ready alternatives", async () => {
  const list = catalogue(source);
  const ready = await readyCatalogue(list, async () => {
    throw new Error("timeout");
  });
  assert.deepEqual(
    ready.map((p) => p.provider),
    list.map((p) => p.provider),
  );
  assert.equal(ready[0].models[0].id, "org/mini");
  assert.equal(ready.at(-1)?.status, "unavailable");
});
test("a provider with a failed model lookup stays visible alongside healthy providers", async () => {
  const missing = { provider: "missing", status: "ready", enabled: true };
  for (const listModels of [
    async () => ({ error: "denied" }),
    async () => {
      throw new Error("no connection");
    },
  ]) {
    const api = { providers: { snapshot: async () => ({ entries: [...source, missing] }), listModels } };
    const result = await discover(api as unknown as import("@getpaseo/client").PaseoApi, "missing");
    assert.equal(result.at(-1)?.status, "unavailable");
    assert.equal(result[0].models[0].id, "org/mini");
  }
});
