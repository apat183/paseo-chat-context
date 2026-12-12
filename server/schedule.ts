import { nextCheckpoint } from "../shared/checkpoints.ts";
type Agent = { workspaceId: string | null; parentAgentId: string | null; background: boolean };
export function interactive(agent: Agent) {
  return !!agent.workspaceId && !agent.parentAgentId && !agent.background;
}
export function eligible(agent: Agent, outcome: string) {
  return interactive(agent) && outcome === "completed";
}

export function schedule() {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const last = new Map<string, string>();
  function cancel(id: string) {
    clearTimeout(timers.get(id));
    timers.delete(id);
  }
  function wait(id: string, turnId: string | null, callback: () => void) {
    if (turnId && last.get(id) === turnId) return false;
    if (!turnId && timers.has(id)) return false;
    cancel(id);
    if (turnId) last.set(id, turnId);
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id);
        callback();
      }, 10000),
    );
    return true;
  }
  return {
    wait,
    cancel,
    forget(id: string) {
      cancel(id);
      last.delete(id);
    },
    clear() {
      for (const id of timers.keys()) cancel(id);
      last.clear();
    },
  };
}

// Use elapsed turn age so a reconnect resumes at the next checkpoint.
export function liveTimers() {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  function cancel(id: string) {
    clearTimeout(timers.get(id));
    timers.delete(id);
  }
  function start(id: string, startedAt: number, callback: () => void) {
    if (timers.has(id)) return;
    function arm() {
      const elapsed = Math.max(0, Date.now() - startedAt);

      timers.set(
        id,
        setTimeout(
          () => {
            arm();
            callback();
          },
          nextCheckpoint(elapsed) - elapsed,
        ),
      );
    }
    arm();
  }
  return {
    start,
    cancel,
    clear() {
      for (const id of timers.keys()) cancel(id);
    },
  };
}
