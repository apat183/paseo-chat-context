import type { Saved } from "../shared/card.ts";

export function manualRequest(agentId: string, card: Saved | null, busy: boolean) {
  if (busy || (card && card.agentId !== agentId)) return null;
  return { agentId, expected: card?.id ?? null };
}
