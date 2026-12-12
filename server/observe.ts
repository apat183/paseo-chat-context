import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import { readCard, recordKey } from "../shared/card.ts";
import { invalidates } from "./history.ts";

type PaseoAgentHandle = ReturnType<PluginHandlerContext["paseo"]["agents"]["ref"]>;

// Metadata patches have no compare-and-swap. Archive and invalidation must run
// behind any patch already in progress for this chat.
export function recordWrites() {
  const tails = new Map<string, Promise<void>>();
  return {
    enqueue(id: string, write: () => Promise<void>) {
      const next = (tails.get(id) ?? Promise.resolve()).catch(() => {}).then(write);
      tails.set(id, next);
      const done = () => {
        if (tails.get(id) === next) tails.delete(id);
      };
      void next.then(done, done);
      return next;
    },
    async drain() {
      await Promise.allSettled([...tails.values()]);
    },
  };
}

export function observations(cancel: (id: string) => void, writes: ReturnType<typeof recordWrites>) {
  const live = new Map<string, { refs: number; stop: () => void }>();
  function acquire(handle: PaseoAgentHandle) {
    const { id } = handle;
    let item = live.get(id);
    if (!item) {
      const sub = handle.timeline.subscribe(({ event }) => {
        if (event.type !== "replacement" && event.type !== "rewind" && event.type !== "subscription_restored")
          return;
        cancel(id);
        void writes
          .enqueue(id, async () => {
            const saved = readCard((await handle.refresh())?.agent.metadata, id);
            if (!saved) return;
            const clear =
              event.type === "subscription_restored"
                ? invalidates(
                    saved,
                    await handle.timeline.refetch({ direction: "after", cursor: saved.cursor, limit: 100 }),
                  )
                : event.epoch !== saved.cursor.epoch ||
                  (event.type === "rewind" &&
                    event.retireFromSeq <= saved.cursor.seq &&
                    saved.cursor.seq < event.seq);
            if (clear) await handle.setMetadata({ [recordKey]: null });
          })
          .catch(() => {});
      });
      void sub.ready.catch(() => {
        if (live.get(id) === item) live.delete(id);
      });
      item = { refs: 0, stop: () => sub() };
      live.set(id, item);
    }
    item.refs++;
    let released = false;
    return () => {
      if (released || live.get(id) !== item) return;
      released = true;
      if (--item.refs === 0) {
        live.delete(id);
        item.stop();
      }
    };
  }
  return {
    acquire,
    close() {
      for (const item of live.values()) item.stop();
      live.clear();
    },
  };
}
