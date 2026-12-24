import type { SupportTask } from "@/lib/support";

/** What one cell of the Dashboard's top row knows about its number. */
export type NeedState =
  | { kind: "loading" }
  /** Never read: the cell says so, a 0 would pass for "nothing waits". */
  | { kind: "failed"; retrying: boolean }
  /** The read landed but cannot tell the number: the cell's note says why. */
  | { kind: "unknown" }
  /** `keptFrom` is set when a later read failed: the number is from that moment. */
  | { kind: "count"; count: number; keptFrom: number | null };

interface NeedRead<T> {
  data: T | undefined;
  isError: boolean;
  isRefetchError: boolean;
  isFetching: boolean;
  errorUpdateCount: number;
  dataUpdatedAt: number;
}

/**
 * One read as its cell shows it. A read that failed before and is asked again
 * stays "failed" while it runs: TanStack sets it back to pending for every try.
 */
export function needState<T>(read: NeedRead<T>, count: (data: T) => number): NeedState {
  if (read.data !== undefined) {
    return { kind: "count", count: count(read.data), keptFrom: read.isRefetchError ? read.dataUpdatedAt : null };
  }
  if (read.isError || read.errorUpdateCount > 0) return { kind: "failed", retrying: read.isFetching };
  return { kind: "loading" };
}

/** The calls whose time has passed: every shop's, or only the shops of `ownerId`. Oldest first. */
export function lateCalls(tasks: readonly SupportTask[], nowMs: number, ownerId: string | null): SupportTask[] {
  return tasks
    .filter((task) => Date.parse(task.due_at) < nowMs && (ownerId === null || task.owner_id === ownerId))
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
}

/** Every number was read now, and every one is 0: only then may the row say nothing waits. */
export function nothingWaits(states: readonly NeedState[]): boolean {
  return states.every((state) => state.kind === "count" && state.count === 0 && state.keptFrom === null);
}
