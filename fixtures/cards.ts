import type { Card, Saved } from "../shared/card.ts";

export const card: Card = {
  originalObjective: "Make the order status easier to read.",
  goal: "Make the order status easier to read.",
  focus: "Check the compact view.",
  progress: ["Added text labels."],
  decisions: ["Keep the existing colours."],
  open: ["Verify the labels on a phone."],
};
export const record: Saved = {
  id: "first",
  version: 1,
  agentId: "a",
  generatedAt: 12345,
  partial: false,
  providerId: "claude",
  modelId: "claude-haiku-5-5",
  cursor: { epoch: "x", seq: 2 },
  card,
};
