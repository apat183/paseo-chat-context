import { messageFor, type Job } from "./generate.ts";
import type { statuses } from "./status.ts";

type Run = (job: Job, signal: AbortSignal) => Promise<void>;
type Active = { controller: AbortController; job: Job };

export function createQueue(status: ReturnType<typeof statuses>, run: Run, timeoutMs = 60000) {
  const pending = new Map<string, Job>();
  const active = new Map<string, Active>();
  const runningJobs = new Set<Promise<void>>();
  let closed = false;

  async function execute(job: Job) {
    const id = job.agentId;
    const controller = new AbortController();
    active.set(id, { controller, job });
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      status.set(id, "error", messageFor(new Error("timeout")));
    }, timeoutMs);
    try {
      await run(job, controller.signal);
      if (!controller.signal.aborted) status.set(id, "idle");
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = error instanceof Error ? error.message : "";
      if (code === "empty") status.set(id, "empty");
      else if (code === "superseded") status.set(id, "idle");
      else status.set(id, "error", messageFor(error));
    } finally {
      clearTimeout(timer);
      active.delete(id);
      pump();
    }
  }

  function pump() {
    for (const [id, job] of pending) {
      if (closed || active.size >= 2) break;
      if (active.has(id)) continue;
      pending.delete(id);
      const task = execute(job);
      runningJobs.add(task);
      void task.finally(() => runningJobs.delete(task));
    }
  }
  function cancel(id: string) {
    pending.delete(id);
    active.get(id)?.controller.abort();
    status.set(id, "idle");
  }
  function cancelWhere(matches: (job: Job) => boolean) {
    for (const [id, job] of pending) if (matches(job)) cancel(id);
    for (const [id, item] of active) if (matches(item.job)) cancel(id);
  }
  return {
    add(job: Job) {
      if (closed) return "unavailable" as const;
      const id = job.agentId;
      const running = active.get(id);
      if ((running && !running.controller.signal.aborted) || pending.has(id)) return "busy" as const;
      pending.set(id, job);
      status.set(id, "updating");
      pump();
      return "queued" as const;
    },
    cancel,
    cancelWhere,
    async close() {
      closed = true;
      cancelWhere(() => true);
      await Promise.allSettled([...runningJobs]);
    },
  };
}
