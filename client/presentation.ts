import type { Card } from "../shared/card.ts";
import type { Status } from "../shared/rpc.ts";

function shorten(value: string, length: number) {
  const flat = value.replace(/\s+/g, " ");
  return flat.length <= length ? flat : flat.slice(0, length - 1).trimEnd() + "…";
}

export function preview(card: Card | undefined, enabled: boolean) {
  if (!enabled || !card) return undefined;
  const next = card.open[0] || card.focus;
  const goal = shorten(card.originalObjective ?? card.goal, next ? 77 : 170);
  return "Context · " + goal + (next ? " · " + shorten(next, 90) : "");
}

export function age(created: number, now: number) {
  const min = Math.floor((now - created) / 60000);
  if (min < 1) return "now";
  if (min < 60) return min + "m";
  if (min < 1440) return Math.floor(min / 60) + "h";
  return Math.floor(min / 1440) + "d";
}

export function stateFor(id: string, saved: boolean, configured: boolean, running: boolean, event?: Status) {
  const current = event?.agentId === id ? event : undefined;
  if (!configured)
    return { label: "Choose a summary model in Settings.", action: "Choose a model", busy: false };
  if (current?.preview && current.preview.agentId === id) {
    const label =
      current.status === "error"
        ? "In progress · " + current.error
        : current.status === "updating"
          ? "In progress · Updating…"
          : running
            ? "In progress"
            : "In progress · Final update pending";
    return { label, busy: true };
  }
  if (running)
    return {
      label:
        current?.status === "updating"
          ? "Preparing live summary…"
          : current?.status === "error"
            ? "Chat active · " + current.error
            : "Chat active",
      busy: true,
    };
  if (current?.status === "updating") return { label: "Updating…", busy: true };
  if (!saved && current?.status === "empty") return { label: "Waiting for the first reply", busy: false };
  if (current?.status === "error")
    return { label: (saved ? "Out of date · " : "") + current.error, action: "Retry", busy: false };
  return {
    label: current?.status === "waiting" ? "Update pending" : saved ? "" : "No summary yet",
    action: saved ? "Refresh" : "Generate",
    busy: false,
  };
}
