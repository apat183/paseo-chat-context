import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { install } from "../index.server.ts";
import { recordKey, readCard } from "../shared/card.ts";
import { card } from "../fixtures/cards.ts";
import { regenerate, observe } from "../shared/rpc.ts";
import type { Entry } from "./history.ts";

test("saved card follows two clients, a burst, 20 turns, correction, failure, restart and archive", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_700_000_000_000 });
  const hooks = new Map<string, Function>();
  const rpc = new Map<string, Function>();
  const entries: Entry[] = [];
  const prompts: string[] = [];
  const metadata: Record<string, unknown> = { unrelated: "preserve" };
  const agent = {
    id: "a",
    workspaceId: "w",
    status: "idle",
    pendingPermissions: [],
    metadata,
    labels: {},
    lastUserMessageAt: "today",
  };
  const choice = { providerId: "claude", modelId: "claude-haiku-5-5" };
  const settings = {
    status: "ready",
    revision: "r1",
    values: { choice: null as typeof choice | null, automatic: true },
  };
  let subscriptions = 0;
  const handle = {
    id: "a",
    refresh: async () => ({ agent }),
    setMetadata: async (patch: object) => {
      Object.assign(metadata, patch);
    },
    timeline: {
      subscribe: () => {
        subscriptions++;
        return Object.assign(
          () => {
            subscriptions--;
          },
          { ready: Promise.resolve() },
        );
      },
      refetch: async () => ({
        epoch: "x",
        startCursor: { epoch: "x", seq: 1 },
        endCursor: { epoch: "x", seq: entries.length },
        entries,
        window: { minSeq: 1, maxSeq: entries.length },
      }),
    },
  };
  const paseo = {
    agents: { ref: () => handle },
    providers: {
      snapshot: async () => ({
        entries: [
          {
            provider: "claude",
            source: "builtin",
            enabled: true,
            status: "ready",
            models: [{ id: choice.modelId, label: "Fast" }],
          },
        ],
      }),
    },
  };
  const server = {
    registerSettings: () => ({
      read: async () => settings,
      subscribe: (fn: Function) => {
        hooks.set("settings", fn);
        return () => hooks.delete("settings");
      },
    }),
    handle: (key: { name: string }, fn: Function) => rpc.set(key.name, fn),
    addHook: (name: string, fn: Function) => {
      hooks.set(name, fn);
      return () => hooks.delete(name);
    },
  } as unknown as PluginServerContext;
  let fail = false;
  const start = () =>
    install(server, {
      available: async () => ["claude"],
      run: async (_choice, prompt) => {
        prompts.push(prompt);
        if (fail) throw new Error("private data");
        return {
          ...card,
          originalObjective: prompts.length === 1 ? card.originalObjective : "Changed",
          goal: prompts.length > 1 ? "Redirected" : card.goal,
        };
      },
    });
  let stop = start();
  const get = () => readCard(metadata, "a");
  const events: string[] = [];
  let preview: string | undefined;
  const watch = () =>
    rpc.get(observe.name)!(
      { agentId: "a" },
      {
        paseo,
        signal: new AbortController().signal,
        push: async (s: { status: string; preview?: { turnId?: string } }) => {
          events.push(s.status);
          preview = s.preview?.turnId;
        },
      },
    );
  const refresh = () => rpc.get(regenerate.name)!({ agentId: "a", expected: get()?.id ?? null }, { paseo });
  const turn = async (n: number) => {
    await hooks.get("agent.turn.before")!({ agent }, { paseo });
    for (const [type, text] of [
      ["user_message", "Request " + n],
      ["tool_call", "secret"],
      ["assistant_message", "Answer " + n],
    ]) {
      const seq = entries.length + 1;
      entries.push({
        seqStart: seq,
        seqEnd: seq,
        turnId: String(n),
        item: { type, text },
        turnMetrics: type === "assistant_message" ? [{}] : undefined,
      });
    }
    await hooks.get("agent.turn.after")!(
      { agent, turnId: String(n), outcome: { kind: "completed" } },
      { paseo },
    );
  };
  const one = watch(),
    two = watch();
  assert.equal(await refresh(), "unavailable");
  await turn(1);
  t.mock.timers.tick(11000);
  await tick();
  assert.equal(prompts.length, 0);
  settings.values.choice = choice;
  hooks.get("settings")!(settings);
  await turn(2);
  t.mock.timers.tick(9000);
  await turn(3);
  one();
  two();
  t.mock.timers.tick(9999);
  await tick();
  assert.equal(prompts.length, 0);
  t.mock.timers.tick(1);
  await tick();
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /Request 2/);
  assert.match(prompts[0], /Request 3/);
  assert.doesNotMatch(prompts[0], /secret/);
  for (let i = 4; i <= 20; i++) {
    await turn(i);
    t.mock.timers.tick(10000);
    await tick();
    assert.equal(get()?.turnId, String(i));
    assert.equal(get()?.card.originalObjective, card.originalObjective);
    assert.ok(prompts.at(-1)?.includes(card.decisions[0]));
  }
  assert.equal(get()?.card.goal, "Redirected");
  const previous = get()?.id;
  assert.ok(previous);
  await stop();
  assert.equal(subscriptions, 0);
  stop = start();
  const release = watch();
  await tick();
  assert.equal(prompts.length, 18);
  fail = true;
  assert.deepEqual(await Promise.all([refresh(), refresh()]), ["queued", "busy"]);
  await tick();
  assert.equal(get()?.id, previous);
  assert.equal(events.at(-1), "error");
  fail = false;
  await refresh();
  await tick();
  assert.notEqual(get()?.id, previous);
  assert.equal(prompts.length, 20);
  const oldRecord = get()?.id;
  const append = (type: string, text: string) => {
    const seq = entries.length + 1;
    entries.push({ seqStart: seq, seqEnd: seq, turnId: "21", item: { type, text } });
  };
  const advance = async (ms: number) => {
    t.mock.timers.tick(ms);
    await tick();
  };
  await hooks.get("agent.turn.before")!({ agent, turnId: "21" }, { paseo });
  Object.assign(agent, { status: "running", activeTurn: { turnId: "21" } });
  append("user_message", "Check phone");
  append("tool_call", "private tool output");
  await advance(59999);
  assert.equal(prompts.length, 20);
  await advance(1);
  assert.equal(prompts.length, 21);
  assert.equal(preview, "21");
  assert.equal(get()?.id, oldRecord);
  assert.doesNotMatch(prompts.at(-1)!, /private tool output/);
  append("reasoning", "private thought");
  await advance(4 * 60000);
  assert.equal(prompts.length, 21);
  append("assistant_message", "Verified landscape");
  await advance(5 * 60000);
  assert.equal(prompts.length, 22);
  assert.match(prompts.at(-1)!, /Verified landscape/);
  assert.doesNotMatch(prompts.at(-1)!, /private thought/);
  assert.equal(get()?.id, oldRecord);
  Object.assign(agent, { status: "idle", activeTurn: null });
  await hooks.get("agent.turn.after")!({ agent, turnId: "21", outcome: { kind: "completed" } }, { paseo });
  await advance(9999);
  assert.equal(prompts.length, 22);
  await advance(1);
  assert.equal(prompts.length, 23);
  assert.equal(get()?.turnId, "21");
  assert.equal(preview, undefined);
  await advance(60 * 60000);
  assert.equal(prompts.length, 23);
  await hooks.get("agent.archive.after")!({ agent }, { paseo });
  assert.equal(metadata[recordKey], null);
  assert.equal(metadata.unrelated, "preserve");
  release();
  await stop();
  assert.equal(subscriptions, 0);
  assert.equal(hooks.size, 0);
});
