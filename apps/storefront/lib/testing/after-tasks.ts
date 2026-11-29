// next/server `after` has no request scope under vitest, so the real one
// throws. The storefront test setup (vitest.setup.ts) swaps it for this
// queue: a deferred task runs only when the test calls `flushAfter()`, the
// way it runs only once the response is sent in production. A test that
// asserts on work done after the response flushes first; anything left in
// the queue is dropped when the test ends.

type AfterTask = (() => unknown) | PromiseLike<unknown>;

const queue: AfterTask[] = [];

/** Stands in for next/server `after`. */
export function queueAfter(task: AfterTask): void {
  queue.push(task);
}

/** Runs every queued task, and any task those queue in turn, in order. */
export async function flushAfter(): Promise<void> {
  while (queue.length > 0) {
    for (const task of queue.splice(0)) {
      await (typeof task === "function" ? task() : task);
    }
  }
}

/** Forgets tasks a test did not flush, so they never leak into the next test. */
export function dropAfter(): void {
  queue.length = 0;
}
