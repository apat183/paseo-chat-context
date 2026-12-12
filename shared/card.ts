import { z } from "zod";

export const recordKey = "chat-context.summary";
const line = z.string().trim().min(1).max(240);
const list = z.array(line).max(3);

const StoredCard = z.strictObject({
  originalObjective: line.optional(),
  goal: line,
  focus: z.string().trim().max(240),
  progress: list,
  decisions: list,
  open: list,
});
export const Card = StoredCard.required({ originalObjective: true });
export type Card = z.infer<typeof StoredCard>;
export const Saved = z.strictObject({
  version: z.literal(1),
  id: z.string().min(1),
  agentId: z.string().min(1),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  generatedAt: z.number().int().nonnegative(),
  cursor: z.strictObject({ epoch: z.string().min(1), seq: z.number().int().nonnegative() }),
  turnId: z.string().optional(),
  partial: z.boolean(),
  card: StoredCard,
});
export type Saved = z.infer<typeof Saved>;
export function readCard(metadata: Readonly<Record<string, unknown>> | null | undefined, agentId: string) {
  const result = Saved.safeParse(metadata?.[recordKey]);
  return result.success && result.data.agentId === agentId ? result.data : null;
}
