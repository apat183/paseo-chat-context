import { test } from "node:test";
import assert from "node:assert/strict";
import { card } from "../fixtures/cards.ts";
import { agyProfile, agySettings, agySession, checkConfig, agyVersion } from "./antigravity.ts";
import { choiceProblem } from "../shared/settings.ts";
const choice = { providerId: "antigravity", modelId: "gemini-4-hydrogen" };
const cwd = "/tmp/fixture";
const name = "context-text-only";
const start = {
  event: "init",
  conversation_id: "a",
  init: {
    agent: name,
    model: choice.modelId + "-low",
    cwd,
    permission_mode: "request-review",
    tools: ["run_command", "finish"],
  },
};
const finish = { event: "step_update", step_update: { step_type: "finish", state: "DONE" } };
const end = {
  event: "result",
  result: { status: "SUCCESS", num_turns: 1, conversation_id: "a", structured_output: card },
};
test("only verified direct Antigravity model IDs are selectable with a compatible CLI", () => {
  assert.equal(agyVersion("1.5.30\n"), true);
  assert.equal(agyVersion("1.5.29"), false);
  for (const id of [
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-4-carbon",
    "claude-opus-5-5",
    "claude-sonnet-5-5",
    "gemini-pro-orchestrator",
    "other",
  ]) {
    const listing = [
      {
        provider: "antigravity",
        source: "custom",
        label: "Antigravity",
        status: "ready",
        models: [{ id, label: id }],
      },
    ];
    const current = { ...choice, modelId: id };
    assert.equal(
      !choiceProblem(current, listing, ["antigravity"]),
      !["gemini-pro-orchestrator", "other"].includes(id),
    );
    assert.ok(choiceProblem(current, listing, []));
  }
});
test("Antigravity checks the session policy before accepting text", () => {
  assert.match(agyProfile, /tools: \[finish\]/);
  for (const key of ["inheritMcp", "inheritCustomizations", "subagent"])
    assert.ok(agyProfile.includes(key + ": false"));
  const config = agySettings(cwd);
  const inspect = (p: unknown) =>
    checkConfig({ event: "command_result", command: { name: "config", data: { config: p } } }, cwd);
  inspect(config);
  for (const invalid of [
    { ...config, enableTerminalSandbox: false },
    { ...config, permissions: { deny: ["command(*)"] } },
    { ...config, allowNonWorkspaceAccess: true },
  ])
    assert.throws(() => inspect(invalid));
});
test("only a matching session can receive text and return a single valid card", () => {
  const session = agySession(choice, cwd, "mock text");
  assert.throws(() => session.done());
  const input = JSON.parse(session.event(start)!);
  assert.equal(input.message.content, "mock text");
  session.event(finish);
  session.event(end);
  assert.deepEqual(session.done(), card);
  for (const key of ["model", "agent", "cwd", "permission_mode"]) {
    const other = agySession(choice, cwd, "mock text");
    assert.throws(() => other.event({ ...start, init: { ...start.init, [key]: "unexpected" } }));
  }
  for (const invalid of [
    start,
    { event: "step_update", step_update: { step_type: "tool", tool_name: "run_command" } },
    { event: "step_update", step_update: { step_type: "subagent" } },
    { event: "prompt" },
    { ...end, result: { ...end.result, denied_actions: [{}] } },
    { ...end, result: { ...end.result, conversation_id: "b" } },
    { ...end, result: { ...end.result, structured_output: {} } },
  ]) {
    const other = agySession(choice, cwd, "mock text");
    other.event(start);
    assert.throws(() => other.event(invalid));
  }
});
