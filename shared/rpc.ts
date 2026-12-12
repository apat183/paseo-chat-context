import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { Saved } from "./card.ts";
import { z } from "zod";

export const compatibility = defineRpc({
  name: "context.compatibility",
  input: z.object({}),
  output: z.object({ supported: z.array(z.string()) }),
});
const agentId = z.string().min(1);
const status = z.strictObject({
  agentId,
  status: z.enum(["idle", "empty", "waiting", "updating", "error"]),
  error: z.string().optional(),
  preview: Saved.optional(),
  startedAt: z.number().optional(),
});
export type Status = z.infer<typeof status>;
export const observe = defineSubscription({
  name: "context.status",
  input: z.strictObject({ agentId }),
  event: status,
});

export const regenerate = defineRpc({
  name: "context.regenerate",
  input: z.strictObject({ agentId, expected: z.string().nullable() }),
  output: z.enum(["queued", "busy", "unavailable"]),
});
