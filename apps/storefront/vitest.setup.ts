import { afterEach, vi } from "vitest";
import { dropAfter, queueAfter } from "./lib/testing/after-tasks";

// `after` from next/server needs a live request; see lib/testing/after-tasks.
// A test file that mocks next/server itself replaces this.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: queueAfter,
}));

afterEach(() => dropAfter());
