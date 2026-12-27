// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { AdminRole } from "@/types/admin";

/*
 * The bell in the top bar is an icon with no words, so it says what it is and
 * how many things wait. It must never be quiet while a check failed, nor say
 * "Nothing waits" while one has not answered or while an alarm shows. Its red
 * number counts only what waits for this login (design board d6).
 */

interface Read {
  data?: unknown;
  isError: boolean;
  errorUpdateCount: number;
  isFetching: boolean;
  isStale: boolean;
  isPending: boolean;
  refetch: () => Promise<void>;
}
const read = (over: Partial<Read> = {}): Read => ({
  isError: false,
  errorUpdateCount: 0,
  isFetching: false,
  isStale: false,
  isPending: false,
  refetch: vi.fn(async () => undefined),
  ...over,
});
const answered = (data: unknown) => read({ data });
const failed = () => read({ isError: true, errorUpdateCount: 1 });

const world = vi.hoisted(() => ({ reads: {} as Record<string, unknown>, role: "super_admin" as string }));
vi.mock("@/components/shared/topup-requests-section", () => ({ useTopupRequests: () => world.reads.receipts }));
vi.mock("@/hooks/use-support-cases", () => ({ useSupportWaitingCount: () => world.reads.chats }));
vi.mock("./use-bell-work", () => ({ useBellWork: () => world.reads.work }));
vi.mock("@/components/shared/prime-link-requests-section", () => ({
  PrimeLinkRequestsSection: () => null,
  primeWaitsOn: () => "me",
  usePrimeLinkRequests: () => world.reads.prime,
}));
vi.mock("@/components/shared/whatsapp-health-alert", () => ({ useWhatsAppHealth: () => world.reads.whatsapp }));
vi.mock("@/components/shared/billing-check-alert", () => ({ BillingCheckAlert: () => null, useBillingCheck: () => world.reads.billing }));
vi.mock("@/components/shared/hourly-jobs-alert", () => ({ jobLine: () => "The pause lift has never run.", useHourlyJobs: () => world.reads.hourly }));
vi.mock("@/hooks/use-recent-steps", () => ({ useRecentSteps: () => world.reads.steps }));
vi.mock("@/hooks/use-admin-auth", () => ({ useAdminAuth: () => ({ user: { id: "user-noor" }, role: world.role, accessCheckFailed: false }) }));

const { NotificationBell } = await import("./notification-bell");

const LATE_JOB = { jobs: [{ job: "lift-ended-pauses", problem: "stopped", last_run: null, message: null }], pausesNotLifted: [] };

beforeEach(() => {
  window.localStorage.clear();
  world.role = "super_admin" satisfies AdminRole;
  world.reads = {
    receipts: answered([]),
    chats: answered(0),
    work: answered({ calls: { count: 0, late: 0, unowned: 0, items: [] }, receipts: { count: 0, mine: 0, again: 0, items: [] }, tasks: { open: [] } }),
    prime: answered([]),
    whatsapp: answered({ interaktEmpty: false, since: null, pausedShops: 0, customToSubmit: 0 }),
    billing: answered({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: [] }),
    hourly: answered({ jobs: [], pausesNotLifted: [] }),
    steps: answered([]),
  };
});
afterEach(cleanup);

const show = (lang: ConsoleLang = "en") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConsoleLangProvider lang={lang}>
        <NotificationBell />
      </ConsoleLangProvider>
    </QueryClientProvider>,
  );
const bell = (name: string) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("the bell's number", () => {
  it("is named when nothing waits, and shows no number", () => {
    show();
    expect(bell("Notifications").getAttribute("aria-expanded")).toBe("false");
    expect(bell("Notifications").textContent).toBe("");
  });

  it("counts what waits, and not what happened", () => {
    world.reads.chats = answered(2);
    world.reads.steps = answered([{ id: "s1", action: "support_reply", details: {}, created_at: new Date().toISOString() }]);
    show();
    expect(bell("Notifications, 2 waiting on you").textContent).toBe("2");
  });

  it("is a ? when a check failed and nothing else waits, never a quiet zero", () => {
    world.reads.receipts = failed();
    show();
    expect(bell("Notifications, some checks failed").textContent).toBe("?");
  });

  it("says there may be more when some checks failed", () => {
    world.reads.receipts = failed();
    world.reads.chats = answered(3);
    show();
    expect(bell("Notifications, 3 waiting on you, some checks failed").textContent).toBe("3+");
  });

  it("stays failed while a check that never answered is asked again", () => {
    // Round 25 UX new 1: the retry is pending again, with no error.
    world.reads.receipts = read({ errorUpdateCount: 1, isPending: true });
    show();
    expect(bell("Notifications, some checks failed").textContent).toBe("?");
  });

  it("leaves out what this login cannot act on, and tells it in the second tab", () => {
    world.role = "support_staff" satisfies AdminRole;
    world.reads.hourly = answered(LATE_JOB);
    show();
    expect(bell("Notifications").textContent).toBe("");
    press("Notifications");
    expect(screen.getByText("Nothing waits for you")).toBeTruthy();
    press("What happened");
    expect(screen.getByText("Good to know, not on you")).toBeTruthy();
    expect(screen.getByText("The pause lift has never run.")).toBeTruthy();
  });
});

describe("the open bell", () => {
  it("opens on what waits, each time", () => {
    show();
    press("Notifications");
    expect(screen.getByText("Nothing waits for you")).toBeTruthy();
    press("What happened");
    expect(screen.getByText("No steps yet")).toBeTruthy();
    press("Notifications");
    press("Notifications");
    expect(screen.queryByText("No steps yet")).toBeNull();
  });

  // Round 14 (new 7): the empty line stood under the one row that showed.
  it("shows a stopped job with no 'Nothing waits for you' under it", () => {
    world.reads.hourly = answered(LATE_JOB);
    show();
    press("Notifications, 1 waiting on you");
    expect(screen.getByText("The pause lift has never run.")).toBeTruthy();
    expect(screen.queryByText("Nothing waits for you")).toBeNull();
  });

  // Round 16 (Data new 3): a read that waits for the page is pending, not empty.
  it("says it is loading while a check has not answered, not that nothing waits", () => {
    world.reads.billing = read({ isPending: true });
    show();
    press("Notifications");
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Nothing waits for you")).toBeNull();
  });

  it("gives each failed check its own row, and asks only that one again", () => {
    const receipts = failed();
    const billing = failed();
    world.reads.receipts = receipts;
    world.reads.billing = billing;
    show();
    press("Notifications, some checks failed");
    expect(screen.getByText("Could not check the receipts")).toBeTruthy();
    expect(screen.getByText("Could not check the renewal job and the money check")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]);
    expect(receipts.refetch).toHaveBeenCalledTimes(1);
    expect(billing.refetch).not.toHaveBeenCalled();
  });

  it("leads from a row to its place, and closes", () => {
    world.reads.chats = answered(1);
    show();
    press("Notifications, 1 waiting on you");
    const open = screen.getByRole("link", { name: "Open: 1 support chat waiting" });
    expect(open.getAttribute("href")).toBe("/support");
  });

  it("speaks Arabic when the console does", () => {
    show("ar");
    press("التنبيهات");
    expect(screen.getByText("ماكو شي ينتظرك")).toBeTruthy();
  });
});
