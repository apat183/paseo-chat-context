import { createHash, randomUUID } from "node:crypto";
import type { PaseoApi } from "@getpaseo/client";
import type { PluginSettingsState } from "@getpaseo/plugin/server";
import { Card, readCard, recordKey, Saved } from "../shared/card.ts";
import { discover, type Choice } from "../shared/catalogue.ts";
import { choiceProblem, generation } from "../shared/settings.ts";
import { readHistory } from "./history.ts";
import { promptFor } from "./prompt.ts";

export type Job = {
  api: PaseoApi;
  agentId: string;
  expected: string | null;
  revision: string;
  event?: { turnId: string | null; progress?: { fingerprint?: string } };
};
export type Dependencies = {
  enqueue?: (id: string, fn: () => Promise<void>) => Promise<void>;
  publish?(record: Saved): void;
  read(): Promise<PluginSettingsState<typeof generation.schema>>;
  available(): Promise<string[]>;
  run(choice: Choice, prompt: string, signal: AbortSignal): Promise<Card>;
};

const reasons: Record<string, string> = {
  provider: "The provider could not finish. Check login and quota.",
  restricted: "Restricted mode could not be verified. Check Settings.",
  unsupported: "Model unavailable. Check Settings.",
  "wrong-model": "The provider reported a different model. Check Settings.",
  invalid: "The response was not a valid summary.",
  history: "Could not read the chat history.",
  timeout: "Timed out after 60 seconds.",
  write: "Could not save this summary.",
  permission: "Finish the current turn or permission request first.",
};

export function messageFor(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  return Object.hasOwn(reasons, code) ? reasons[code] : "Could not update the summary.";
}

export async function update(job: Job, signal: AbortSignal, deps: Dependencies) {
  const { api, agentId, revision, event } = job;
  const handle = api.agents.ref(agentId);
  const live = event?.progress;
  async function check() {
    if (signal.aborted) throw new Error("superseded");
    const [state, fetched] = await Promise.all([deps.read(), handle.refresh()]);
    const agent = fetched?.agent;
    if (
      !agent ||
      agent.id !== agentId ||
      agent.archivedAt ||
      agent.background ||
      agent.internal ||
      !agent.workspaceId ||
      agent.labels["paseo.parent-agent-id"] ||
      signal.aborted ||
      state.status !== "ready" ||
      state.revision !== revision ||
      !state.values.choice ||
      (event && !state.values.automatic)
    )
      throw new Error("superseded");
    if (
      (live
        ? agent.status !== "running" || !event?.turnId || agent.activeTurn?.turnId !== event.turnId
        : agent.status !== "idle" || !!agent.activeTurn) ||
      agent.pendingPermissions.length ||
      agent.nextTurnPending
    ) {
      throw new Error("permission");
    }
    const saved = readCard(agent.metadata, agentId);
    if ((saved?.id ?? null) !== job.expected) throw new Error("superseded");
    return { saved, choice: state.values.choice };
  }
  const { saved, choice } = await check();
  const history = await readHistory((options) => handle.timeline.refetch(options), saved, event);
  const fingerprint = live
    ? createHash("sha256")
        .update(JSON.stringify(history.turns.at(-1)))
        .digest("hex")
    : undefined;
  if (live && fingerprint === live.fingerprint) return;
  if (
    event &&
    !live &&
    saved &&
    history.previous &&
    (history.cursor.seq <= saved.cursor.seq || (event.turnId && event.turnId === saved.turnId))
  )
    return;
  const [list, supported] = await Promise.all([discover(api, choice.providerId), deps.available()]);
  if (choiceProblem(choice, list, supported)) throw new Error("unsupported");
  await check();
  if (live) live.fingerprint = fingerprint;
  const result = Card.safeParse(await deps.run(choice, promptFor(history, !!live), signal));
  if (!result.success) throw new Error("invalid");
  // A redirect may change the current goal, never the original request.
  if (history.previous?.originalObjective) result.data.originalObjective = history.previous.originalObjective;
  const tail = await handle.timeline.refetch({ direction: "tail", limit: 1 });
  if (
    tail.error ||
    tail.epoch !== history.cursor.epoch ||
    !tail.endCursor ||
    (live ? tail.endCursor.seq < history.cursor.seq : tail.endCursor.seq !== history.cursor.seq)
  )
    throw new Error("superseded");
  await check();
  const record = Saved.parse({
    ...choice,
    version: 1,
    id: randomUUID(),
    agentId,
    generatedAt: Date.now(),
    card: result.data,
    cursor: history.cursor,
    ...(history.turnId ? { turnId: history.turnId } : {}),
    partial: history.partial,
  });
  if (live) {
    if (!signal.aborted) deps.publish?.(record);
    return;
  }
  async function commit() {
    if (signal.aborted) throw new Error("superseded");
    try {
      await handle.setMetadata({ [recordKey]: record });
      if (signal.aborted) {
        // An invalidation can arrive while the daemon is applying the patch.
        const source = (await handle.refresh())?.agent;
        if (readCard(source?.metadata, agentId)?.id === record.id) {
          await handle.setMetadata({ [recordKey]: source?.archivedAt || !history.previous ? null : saved });
        }
      }
    } catch {
      throw new Error("write");
    }
  }
  return deps.enqueue ? deps.enqueue(agentId, commit) : commit();
}
