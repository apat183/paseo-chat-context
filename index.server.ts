import type { PaseoApi } from "@getpaseo/client";
import { schedule, eligible, interactive, liveTimers } from "./server/schedule.ts";
import { readCard, recordKey } from "./shared/card.ts";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { generation } from "./shared/settings.ts";
import { generate, supported } from "./server/helper.ts";
import { statuses } from "./server/status.ts";
import { compatibility, observe, regenerate } from "./shared/rpc.ts";
import { createQueue } from "./server/queue.ts";
import { update, type Dependencies } from "./server/generate.ts";
import { observations, recordWrites } from "./server/observe.ts";

export default function contribute(server: PluginServerContext) {
  return install(server, { available: supported, run: generate });
}

export function install(server: PluginServerContext, runner: Pick<Dependencies, "available" | "run">) {
  const settings = server.registerSettings(generation);
  const status = statuses();
  const writes = recordWrites();
  const watch = observations(interrupt, writes);
  const queue = createQueue(status, async (job, signal) => {
    const release = watch.acquire(job.api.agents.ref(job.agentId));
    try {
      await update(job, signal, {
        ...runner,
        publish: (record) => status.preview(job.agentId, record),
        read: () => settings.read(),
        enqueue: writes.enqueue,
      });
    } finally {
      if (!job.event?.progress) status.preview(job.agentId);
      release();
    }
  });
  const timers = schedule();
  const quiet = new Map<string, symbol>();
  const live = liveTimers();
  const runs = new Map<string, { fingerprint?: string }>();
  let stopped = false;
  function endLive(id: string) {
    runs.delete(id);
    status.running(id);
    live.cancel(id);
    queue.cancelWhere((job) => job.agentId === id && !!job.event?.progress);
  }
  function follow(id: string, turnId: string | null, api: PaseoApi, startedAt = Date.now()) {
    if (stopped || runs.has(id)) return;
    const progress: { fingerprint?: string } = {};
    runs.set(id, progress);
    status.running(id, startedAt);
    async function snapshot() {
      const state = await settings.read();
      if (
        runs.get(id) !== progress ||
        state.status !== "ready" ||
        !state.values.choice ||
        !state.values.automatic
      )
        return;
      const source = (await api.agents.ref(id).refresh())?.agent;
      if (runs.get(id) !== progress) return;
      if (
        !source ||
        source.archivedAt ||
        !source.activeTurn ||
        (turnId && source.activeTurn.turnId !== turnId)
      ) {
        endLive(id);
        status.preview(id);
        return;
      }
      if (source.status !== "running" || source.pendingPermissions.length || source.nextTurnPending) return;
      queue.add({
        agentId: id,
        api,
        expected: readCard(source.metadata, id)?.id ?? null,
        revision: state.revision,
        event: { turnId: source.activeTurn.turnId, progress },
      });
    }
    live.start(id, startedAt, () => {
      void snapshot().catch(() => {});
    });
  }
  function interrupt(id: string) {
    endLive(id);
    status.preview(id);
    quiet.delete(id);
    timers.cancel(id);
    queue.cancel(id);
  }
  const stops = [
    settings.subscribe((state) => {
      for (const id of quiet.keys()) interrupt(id);
      status.clearPreviews();
      for (const progress of runs.values()) delete progress.fingerprint;
      queue.cancelWhere((job) => state.status !== "ready" || job.revision !== state.revision);
    }),
    server.addHook("agent.turn.before", async ({ agent, turnId }, { paseo }) => {
      interrupt(agent.id);
      if (interactive(agent)) follow(agent.id, turnId, paseo);
    }),
    server.addHook("agent.turn.after", async ({ agent, turnId, outcome }, { paseo }) => {
      endLive(agent.id);
      if (!eligible(agent, outcome.kind)) {
        status.preview(agent.id);
        return;
      }
      const id = agent.id;
      const token = Symbol();
      if (quiet.has(id)) return;
      quiet.set(id, token);
      const state = await settings.read();
      if (quiet.get(id) !== token) return;
      if (state.status !== "ready" || !state.values.automatic || !state.values.choice) {
        quiet.delete(id);
        status.preview(id);
        return;
      }
      const saved = readCard(agent.metadata, id);
      const scheduled = timers.wait(id, turnId, () => {
        quiet.delete(id);
        queue.add({
          api: paseo,
          agentId: id,
          expected: saved?.id ?? null,
          revision: state.revision,
          event: { turnId },
        });
      });
      if (scheduled) status.set(id, "waiting");
      else quiet.delete(id);
    }),
    server.addHook("agent.archive.after", async ({ agent }, { paseo }) => {
      interrupt(agent.id);
      timers.forget(agent.id);
      await writes.enqueue(agent.id, async () => {
        const ref = paseo.agents.ref(agent.id);
        if (agent.metadata[recordKey] || (await ref.refresh())?.agent.metadata?.[recordKey]) {
          await ref.setMetadata({ [recordKey]: null });
        }
      });
    }),
  ];
  server.handle(compatibility, async () => ({ supported: await runner.available() }));
  server.handle(observe, ({ agentId }, { push, paseo, signal }) => {
    const release = watch.acquire(paseo.agents.ref(agentId));
    const stop = status.watch(agentId, (event) => void push(event).catch(() => {}));
    void paseo.agents
      .ref(agentId)
      .refresh()
      .then((result) => {
        const agent = result?.agent;
        const start = Date.parse(agent?.activeTurn?.startedAt ?? "");
        if (
          !signal.aborted &&
          agent?.activeTurn &&
          Number.isFinite(start) &&
          !agent.archivedAt &&
          !agent.background &&
          !agent.internal &&
          agent.workspaceId &&
          !agent.labels["paseo.parent-agent-id"]
        ) {
          follow(agentId, agent.activeTurn.turnId, paseo, start);
        }
        if (
          !signal.aborted &&
          result &&
          !result.agent.lastUserMessageAt &&
          !readCard(result.agent.metadata, agentId) &&
          status.get(agentId).status === "idle"
        ) {
          return push({ agentId, status: "empty" });
        }
      })
      .catch(() => {});
    return () => {
      stop();
      release();
    };
  });
  server.handle(regenerate, async ({ agentId, expected }, { paseo }) => {
    const state = await settings.read();
    if (state.status !== "ready" || !state.values.choice) return "unavailable" as const;
    timers.cancel(agentId);
    quiet.delete(agentId);
    return queue.add({ agentId, expected, api: paseo, revision: state.revision });
  });
  return async () => {
    stopped = true;
    live.clear();
    runs.clear();
    status.clearPreviews();
    timers.clear();
    quiet.clear();
    await queue.close();
    watch.close();
    await writes.drain();
    for (const stop of stops) await stop();
  };
}
