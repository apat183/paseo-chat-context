import { nextCheckpoint } from "../shared/checkpoints.ts";
import { useEffect, useState } from "react";
import { useAgent, useSettings, useSubscription } from "@getpaseo/plugin/client";
import { readCard } from "../shared/card.ts";
import { observe, type Status } from "../shared/rpc.ts";
import { generation } from "../shared/settings.ts";
import { age, stateFor } from "./presentation.ts";

export function useContextCard(agentId: string) {
  const agent = useAgent(agentId);
  const host = useSettings(generation);
  const [event, setEvent] = useState<Status>();
  useSubscription(observe, { agentId }, setEvent);
  const active = agent?.status === "running" || agent?.attentionReason === "permission";
  const automatic = host.status === "ready" && !!host.values.choice && host.values.automatic;
  const showPreview =
    automatic &&
    event?.agentId === agentId &&
    event.preview?.agentId === agentId &&
    (active || event.status === "waiting" || event.status === "updating");
  const saved = (showPreview && event?.preview) || readCard(agent?.metadata, agentId);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!saved && !active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [saved?.id, active]);
  const state =
    !agent || host.status === "loading"
      ? { label: "Loading…", busy: true }
      : stateFor(
          agentId,
          !!saved,
          host.status === "ready" && !!host.values.choice,
          active,
          showPreview ? event : event && { ...event, preview: undefined },
        );
  if (state.label === "Chat active" && agent?.attentionReason === "permission")
    state.label = "Waiting for permission";
  else if (state.label === "Chat active" && automatic && !saved) {
    const started = (event?.agentId === agentId && event.startedAt) || now;
    const ageMs = Number.isFinite(started) ? Math.max(0, now - started) : 0;
    const next = nextCheckpoint(ageMs);
    state.label = "Chat active · Next check in about " + Math.ceil((next - ageMs) / 60_000) + " min";
  }
  return { saved, time: saved && age(saved.generatedAt, now), ...state };
}
