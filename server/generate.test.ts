import test from "node:test";
import assert from "node:assert/strict";
import type { PaseoApi } from "@getpaseo/client";
import { update, messageFor } from "./generate.ts";
import { readCard, recordKey } from "../shared/card.ts";
import { card, record } from "../fixtures/cards.ts";

export function rig() {
  let config = {
    status: "ready" as const,
    revision: "1",
    values: { choice: { providerId: "claude", modelId: "claude-haiku-5-5" }, automatic: true },
  };
  const source = {
    id: "a",
    workspaceId: "w",
    status: "idle",
    labels: {},
    metadata: { other: 4 } as Record<string, unknown>,
    pendingPermissions: [] as unknown[],
  };
  const page = {
    entries: [
      { seqStart: 1, seqEnd: 1, item: { type: "user_message", text: "Order labels" }, turnId: "1" },
      {
        seqStart: 2,
        seqEnd: 2,
        item: { type: "assistant_message", text: "Added" },
        turnId: "1",
        turnMetrics: [{}],
      },
    ],
    epoch: "x",
    window: { minSeq: 1, maxSeq: 2 },
    endCursor: { epoch: "x", seq: 2 },
    startCursor: { epoch: "x", seq: 1 },
    hasOlder: false,
  };
  let calls = 0;
  const handle = {
    refresh: async () => ({ agent: source }),
    setMetadata: async (p: object) => {
      Object.assign(source.metadata, p);
    },
    timeline: { refetch: async () => page },
  };
  const api = {
    agents: { ref: () => handle },
    providers: {
      snapshot: async () => ({
        entries: [
          {
            provider: "claude",
            source: "builtin",
            status: "ready",
            enabled: true,
            models: [{ id: config.values.choice.modelId, label: "Fast" }],
          },
        ],
      }),
    },
  } as unknown as PaseoApi;
  const deps = {
    read: async () => config,
    available: async () => ["claude"],
    run: async () => {
      calls++;
      return card;
    },
  };
  const controller = new AbortController();
  const job = { agentId: "a", expected: null as string | null, revision: "1", api };
  return {
    deps,
    job,
    source,
    handle,
    page,
    controller,
    config,
    calls: () => calls,
    go: () => update(job, controller.signal, deps),
  };
}
test("a cancellation while saving restores the prior card", async () => {
  const r = rig();
  r.source.metadata[recordKey] = record;
  r.job.expected = record.id;
  const set = r.handle.setMetadata;
  r.handle.setMetadata = async (p) => {
    await set(p);
    r.controller.abort();
  };
  await r.go();
  assert.deepEqual(r.source.metadata[recordKey], record);
});
test("runs once, patches only the source key and rejects a stale repeat", async () => {
  const r = rig();
  await r.go();
  const saved = readCard(r.source.metadata, "a")!;
  assert.equal(r.calls(), 1);
  assert.deepEqual(saved.card, card);
  assert.equal(r.source.metadata.other, 4);
  assert.equal(saved.cursor.seq, 2);
  await assert.rejects(r.go(), /superseded/);
  assert.equal(r.calls(), 1);
  r.job.expected = saved.id;
  await r.go();
  assert.notEqual(readCard(r.source.metadata, "a")?.id, saved.id);
});
test("refuses ineligible agents, invalid settings, permissions and lost model", async () => {
  for (const mutate of [
    (r: ReturnType<typeof rig>) => {
      r.source.status = "running";
    },
    (r: ReturnType<typeof rig>) => {
      r.source.pendingPermissions.push({});
    },
    (r: ReturnType<typeof rig>) => {
      r.config.revision = "2";
    },
    (r: ReturnType<typeof rig>) => {
      r.deps.available = async () => [];
    },
  ]) {
    const r = rig();
    mutate(r);
    await assert.rejects(r.go());
    assert.equal(r.calls(), 0);
  }
});
test("provider, validation or storage failure retains prior record with a safe reason", async () => {
  for (const reason of ["quota", "invalid", "write", "permission"]) {
    const r = rig();
    r.source.metadata[recordKey] = record;
    r.job.expected = record.id;
    if (reason === "write")
      r.handle.setMetadata = async () => {
        throw new Error("private");
      };
    else
      r.deps.run = async () => {
        if (reason === "invalid") return { ...card, goal: " " };
        throw new Error("private");
      };
    await assert.rejects(r.go(), (err) => !messageFor(err).includes("private"));
    assert.deepEqual(r.source.metadata[recordKey], record);
  }
});
test("settings change or newer turn during inference cannot commit", async () => {
  for (const mode of ["model", "turn", "cancel"]) {
    const r = rig();
    r.deps.run = async () => {
      if (mode === "model") r.config.revision = "2";
      else if (mode === "turn") r.page.endCursor = { epoch: "x", seq: 6 };
      else r.controller.abort();
      return card;
    };
    await assert.rejects(r.go());
    assert.equal(r.source.metadata[recordKey], undefined);
  }
});
test("a redirect changes the current goal but preserves the original objective", async () => {
  const r = rig();
  await r.go();
  const first = readCard(r.source.metadata, "a")!;
  r.job.expected = first.id;
  r.deps.run = async () => ({
    ...card,
    originalObjective: "Discard the original request",
    goal: "Check mobile layout.",
  });
  await r.go();
  const next = readCard(r.source.metadata, "a")!;
  assert.equal(next.card.originalObjective, "Make the order status easier to read.");
  assert.equal(next.card.goal, "Check mobile layout.");
});

test("live snapshots use visible text once and never advance the completed card", async () => {
  const r = rig();
  Object.assign(r.source, { status: "running", activeTurn: { turnId: "1" } });
  const progress: { fingerprint?: string } = {};
  const liveJob = { ...r.job, event: { turnId: "1", progress } };
  r.page.entries[1].turnMetrics = undefined;
  r.page.entries[1].item.type = "tool_call";
  r.page.entries[1].item.text = "SECRET";
  const prompts: string[] = [];
  const snapshots: string[] = [];
  const go = () =>
    update(liveJob, r.controller.signal, {
      ...r.deps,
      run: async (_model, text) => {
        prompts.push(text);
        return card;
      },
      publish: (record) => snapshots.push(record.turnId!),
    });
  await go();
  await go();
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /still in progress/);
  assert.doesNotMatch(prompts[0], /SECRET/);
  r.page.entries[1].item.text = "ANOTHER SECRET";
  await go();
  assert.equal(prompts.length, 1);
  r.page.entries[1].item = { type: "assistant_message", text: "Checking the layout" };
  await go();
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /Checking the layout/);
  assert.deepEqual(snapshots, ["1", "1"]);
  assert.equal(r.source.metadata[recordKey], undefined);
  r.source.pendingPermissions.push({});
  await assert.rejects(go);
  r.source.pendingPermissions.pop();
  r.config.values.automatic = false;
  await assert.rejects(go);
  r.config.values.automatic = true;
  Object.assign(r.source, { status: "idle", activeTurn: null });
  await assert.rejects(go);
  await update({ ...r.job, event: { turnId: "1" } }, r.controller.signal, r.deps);
  assert.ok(readCard(r.source.metadata, "a"));
});
