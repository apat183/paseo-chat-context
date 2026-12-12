import type { Saved } from "../shared/card.ts";

type Cursor = Saved["cursor"];
export type Entry = {
  seqStart: number;
  seqEnd: number;
  turnId?: string;
  item: { type: string; text?: string };
  turnMetrics?: unknown[];
};
export type Page = {
  entries: Entry[];
  epoch: string;
  endCursor: Cursor | null;
  startCursor: Cursor | null;
  window: { minSeq: number; maxSeq: number };
  hasOlder: boolean;
  gap?: boolean;
  staleCursor?: boolean;
  reset?: boolean;
  error?: string | null;
  retirements?: { seq: number; retireFromSeq: number }[];
};
type Boundary = { turnId: string | null; progress?: object };
type Fetch = (input: {
  direction: "before" | "after" | "tail";
  cursor?: Cursor;
  limit: number;
  wholeTurns?: boolean;
}) => Promise<Page>;

export function invalidates(saved: Saved, page: Page) {
  const { epoch, seq } = saved.cursor;
  return (
    page.epoch !== epoch ||
    seq > page.window.maxSeq ||
    page.staleCursor ||
    page.retirements?.some((r) => r.seq > seq && r.retireFromSeq <= seq)
  );
}

function clip(text: string, limit: number) {
  if (text.length <= limit) return text;
  const half = Math.floor((limit - 1) / 2);
  const start = text.slice(0, half).replace(/[\uD800-\uDBFF]$/, "");
  const end = text.slice(-half).replace(/^[\uDC00-\uDFFF]/, "");
  return start + "…" + end;
}

export function buildHistory(
  entries: Entry[],
  cursor: Cursor,
  saved: Saved | null,
  event?: Boundary,
  incomplete = false,
) {
  const groups: {
    ask: string;
    answer: string;
    id?: string;
    end: number;
    complete: boolean;
    failed: boolean;
  }[] = [];
  for (const row of entries) {
    const { item, turnId, seqEnd } = row;
    if (item.type === "user_message" && (!turnId || groups.at(-1)?.id !== turnId)) {
      groups.push({ ask: "", answer: "", id: turnId, end: seqEnd, complete: false, failed: false });
    }
    const group = groups.at(-1);
    if (!group || (turnId && group.id && turnId !== group.id)) continue;
    if (turnId && !group.id) group.id = turnId;
    if (item.type === "user_message") group.ask += "\n" + (item.text ?? "");
    if (item.type === "assistant_message") group.answer += "\n" + (item.text ?? "");
    if (item.type === "error") group.failed = true;
    if (row.turnMetrics?.length) group.complete = true;
    group.end = seqEnd;
  }
  const eligible = groups.filter(
    (g) =>
      !g.failed &&
      g.ask.trim() &&
      (g.answer.trim() || (event?.progress && event.turnId && event.turnId === g.id)) &&
      (g.complete || (event?.turnId && g.id === event.turnId)),
  );
  const last = eligible.at(-1);
  if (!last) throw new Error("empty");
  if (event && (last !== groups.at(-1) || (event.turnId && event.turnId !== last.id)))
    throw new Error("superseded");
  const recent = saved ? eligible.filter((g) => g.end > saved.cursor.seq) : [];
  const source = recent.length ? recent : eligible.slice(-8);
  // The first page may end in the middle of a long turn. Its opening
  // request can still establish the objective without trusting its reply.
  const opening = incomplete && groups[0]?.ask.trim() && !groups[0].failed ? groups[0] : eligible[0];
  // Reserve space before the newest-first pass if that pass could drop the opener.
  const overBudget = source.reduce((n, g) => n + g.ask.trim().length + g.answer.trim().length, 0) > 24000;
  const reserve = source[0] !== opening || (overBudget && source.length > 1);
  const first = !saved?.card.originalObjective && reserve ? clip(opening.ask.trim(), 3000) : "";
  let partial =
    incomplete ||
    !!saved?.partial ||
    (!saved && eligible.length > 8) ||
    groups.some((g) => !g.failed && !eligible.includes(g));
  let left = 24000 - first.length;
  const turns = [];
  for (const group of [...source].reverse()) {
    if (first && group === opening && left < group.ask.trim().length + group.answer.trim().length) {
      partial = true;
      break;
    }
    if (left < 10) {
      partial = true;
      break;
    }
    const ask = group.ask.trim(),
      answer = group.answer.trim();
    const askLimit = Math.max(Math.floor(left / 2), left - answer.length);
    const question = clip(ask, askLimit);
    const reply = clip(answer, left - question.length);
    partial ||= question !== ask || reply !== answer;
    turns.unshift({ ask: question, answer: reply });
    left -= question.length + reply.length;
  }
  return { previous: saved?.card ?? null, first, turns, partial, cursor, turnId: last.id };
}

export async function readHistory(fetch: Fetch, saved: Saved | null, event?: Boundary) {
  let page = await fetch({ direction: "tail", limit: 100, wholeTurns: true });
  const cursor = page.endCursor;
  if (page.error) throw new Error("history");
  if (!cursor) throw new Error("empty");
  const rows = new Map<number, Entry>();
  let incomplete = false;
  for (let i = 0; i < 12; i++) {
    if (page.error || page.epoch !== cursor.epoch) throw new Error("history");
    if (saved && invalidates(saved, page)) saved = null;
    incomplete ||= !!(page.reset || page.gap || page.staleCursor);
    for (const row of page.entries) if (row.seqEnd <= cursor.seq) rows.set(row.seqStart, row);
    const start = page.startCursor;
    if (!page.hasOlder || !start || (saved?.card.originalObjective && start.seq <= saved.cursor.seq)) break;
    if (i === 11) {
      incomplete = true;
      break;
    }
    const older = await fetch({ direction: "before", cursor: start, limit: 150, wholeTurns: true });
    if (!older.startCursor || older.startCursor.seq >= start.seq) {
      incomplete = true;
      break;
    }
    page = older;
  }
  if (incomplete && page.hasOlder && !saved?.card.originalObjective) {
    const head = await fetch({
      direction: "after",
      cursor: { epoch: cursor.epoch, seq: Math.max(0, page.window.minSeq - 1) },
      limit: 100,
      wholeTurns: true,
    });
    if (head.epoch !== cursor.epoch || head.error) throw new Error("history");
    for (const row of head.entries) if (row.seqEnd <= cursor.seq) rows.set(row.seqStart, row);
  }
  return buildHistory(
    [...rows.values()].sort((a, b) => a.seqStart - b.seqStart),
    cursor,
    saved,
    event,
    incomplete,
  );
}
