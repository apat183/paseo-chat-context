import type { Status } from "../shared/rpc.ts";
import type { Saved } from "../shared/card.ts";

export function statuses() {
  type Listener = (s: Status) => void;
  const latest = new Map<string, Status>();
  const listeners = new Map<string, Set<Listener>>();
  const get = (id: string): Status => latest.get(id) ?? { agentId: id, status: "idle" };
  function emit(event: Status) {
    if (event.status === "idle" && !event.preview && event.startedAt === undefined)
      latest.delete(event.agentId);
    else latest.set(event.agentId, event);
    listeners.get(event.agentId)?.forEach((fn) => fn(event));
  }
  function preview(id: string, record?: Saved) {
    if (record && record.agentId !== id) return;
    if (get(id).preview !== record) emit({ ...get(id), preview: record });
  }
  return {
    get,
    preview,
    running(id: string, startedAt?: number) {
      if (get(id).startedAt !== startedAt) emit({ ...get(id), startedAt });
    },
    clearPreviews() {
      for (const id of latest.keys()) preview(id);
    },
    set(id: string, status: Status["status"], error?: string) {
      emit({ agentId: id, status, error, startedAt: get(id).startedAt, preview: get(id).preview });
    },
    watch(id: string, fn: Listener) {
      const set = listeners.get(id) ?? new Set<Listener>();
      listeners.set(id, set);
      set.add(fn);
      fn(get(id));
      return () => {
        set.delete(fn);
        if (!set.size) listeners.delete(id);
      };
    },
  };
}
