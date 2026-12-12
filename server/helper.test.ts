import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, command, parseRun } from "./helper.ts";
import { card } from "../fixtures/cards.ts";

const choice = { providerId: "claude", modelId: "claude-haiku-5-5" };
const start = {
  type: "system",
  subtype: "init",
  model: choice.modelId,
  tools: ["StructuredOutput"],
  mcp_servers: [],
};
const end = {
  type: "result",
  subtype: "success",
  is_error: false,
  structured_output: card,
  modelUsage: { [choice.modelId]: {} },
};

test("only verified CLI versions and built-in Claude qualify", () => {
  assert.equal(classify("2.1.346 (Claude Code)", false), true);
  assert.equal(classify("2.1.347 (Claude Code)", false), false);
  assert.equal(classify("2.1.346 (Claude Code)", true), false);
  for (const providerId of ["codex", "antigravity", "custom"])
    assert.throws(() => command({ ...choice, providerId }));
  assert.throws(() => command({ ...choice, modelId: "--bad-flag" }));
  assert.throws(() => command({ ...choice, modelId: "claude-haiku-5-5,other" }));
  const args = command(choice);
  assert.equal(args[args.indexOf("--tools") + 1], "");
  for (const flag of [
    "--restricted",
    "--safe-mode",
    "--no-session-persistence",
    "--strict-mcp-config",
    "--disable-slash-commands",
  ])
    assert.ok(args.includes(flag));
});
test("requires the verified model, only structured output and zero connected tools", () => {
  assert.deepEqual(parseRun([start, end], choice), card);
  for (const list of [
    [end],
    [{ ...start, tools: ["Bash"] }, end],
    [{ ...start, mcp_servers: [{}] }, end],
    [start, { ...end, modelUsage: { other: {} } }],
    [start, { ...end, structured_output: {} }],
    [start, { type: "assistant", message: { content: [{ type: "tool_use", name: "Read" }] } }, end],
  ]) {
    assert.throws(() => parseRun(list, choice));
  }
});
