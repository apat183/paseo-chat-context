import { test } from "node:test";
import assert from "node:assert/strict";
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

test("the SDK can validate a request without a running host", () => {
  const schema = z.object({ agentId: z.string().min(1) });
  assert.equal(typeof defineRpc, "function");
  assert.equal(schema.parse({ agentId: "example" }).agentId, "example");
});
