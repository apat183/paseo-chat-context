/** Elapsed milliseconds at the next automatic in-progress check. */
export function nextCheckpoint(elapsed: number) {
  const minute = 60000;
  const next =
    [1, 5, 10, 20, 30].find((m) => m * minute > elapsed) ?? (Math.floor(elapsed / (30 * minute)) + 1) * 30;
  return next * minute;
}
