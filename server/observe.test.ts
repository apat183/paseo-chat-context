import test from "node:test";
import assert from "node:assert/strict";
import type { PaseoAgentHandle, PaseoAgentTimelineEvent } from "@getpaseo/client";
import { observations, recordWrites } from "./observe.ts";
import { record } from "../fixtures/cards.ts";
import { recordKey } from "../shared/card.ts";

test("views share an observer, rewinds retain unaffected records and release on last detach", async () => {
  let callback!: (e: PaseoAgentTimelineEvent) => void;
  let count = 0,
    deleted = 0;
  const handle = {
    id: "a",
    timeline: {
      subscribe: (fn: typeof callback) => {
        count++;
        callback = fn;
        return Object.assign(
          () => {
            count--;
          },
          { ready: Promise.resolve() },
        );
      },
    },
    refresh: async () => ({ agent: { metadata: { [recordKey]: record } } }),
    setMetadata: async () => {
      deleted++;
    },
  } as unknown as PaseoAgentHandle;
  const writes = recordWrites();
  const watch = observations(() => {}, writes);
  const a = watch.acquire(handle);
  const b = watch.acquire(handle);
  assert.equal(count, 1);
  callback({ agentId: "a", event: { type: "rewind", epoch: "x", seq: 8, retireFromSeq: 3 } });
  await writes.drain();
  assert.equal(deleted, 0);
  callback({ agentId: "a", event: { type: "rewind", epoch: "x", seq: 9, retireFromSeq: 2 } });
  await writes.drain();
  assert.equal(deleted, 1);
  a();
  assert.equal(count, 1);
  b();
  assert.equal(count, 0);
});
test("archive during a pending write always clears the key last", async () => {
  const writes = recordWrites();
  const order: string[] = [];
  let go!: () => void;
  const pending = new Promise<void>((r) => (go = r));
  void writes.enqueue("a", async () => {
    await pending;
    order.push("save");
  });
  void writes.enqueue("a", async () => {
    order.push("clear");
  });
  go();
  await writes.drain();
  assert.deepEqual(order, ["save", "clear"]);
});
