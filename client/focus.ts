import type { Card } from "../shared/card.ts";

type Layout = {
  focusedTabId: string | null;
  tabs: readonly { id: string; panelId: string; params: { readonly agentId?: unknown } }[];
};

export function focusedChat({ focusedTabId, tabs }: Layout) {
  const tab = tabs.find((t) => t.id === focusedTabId);
  const id = tab?.params.agentId;
  return tab?.panelId === "paseo/agent" && typeof id === "string" && id.length > 0 ? id : null;
}

export function collapsedLine(card: Card) {
  return card.focus || card.open[0] || card.goal;
}
