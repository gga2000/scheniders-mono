import { describe, expect, it } from "vitest";
import type { Order } from "@/types/order";
import { answerOrder, callsOn, dropOrder, dueCalls, isRunStatus, noteAnswer, orderAfter, putAside, restOfRun, runMarks, runResults, startRun, takeBack, type OrderRun } from "./order-run";

const NOW = Date.parse("2026-12-25T09:00:00Z");

const order = (id: string, day: number, extra: Partial<Order> = {}) =>
    ({ id, created_at: `2026-12-${String(day).padStart(2, "0")}T08:00:00Z`, status: "new", scheduled_date: null, ...extra }) as unknown as Order;

/** Rows as the page holds them: every answer in the run is ahead of them. */
const rows = (...list: Order[]) => {
    const statuses = new Map(list.map((o) => [o.id, o.status]));
    return {
        list,
        statusOf: (id: string) => statuses.get(id),
        statuses,
        rest: (run: OrderRun) => restOfRun(run, list, NOW).map((o) => o.id),
    };
};

function started(list: readonly Order[]): OrderRun {
    const run = startRun("new", list, NOW);
    if (!run) throw new Error("nothing to run over");
    return run;
}

describe("callsOn", () => {
    it("is the new orders on «الكل», and those that wait for an answer on their own tab", () => {
        expect(["all", "new", "contacted", "confirmed", "in_transit", "return_pending"].map(callsOn)).toEqual(["new", "new", "contacted", null, null, null]);
    });
});

describe("startRun", () => {
    it("opens the longest wait first, whatever order the rows came in", () => {
        const run = started([order("c", 24), order("a", 20), order("b", 22)]);
        expect(run.ids).toEqual(["a", "b", "c"]);
        expect(run.openId).toBe("a");
    });

    it("takes only orders that wait in that status, and no refund orders", () => {
        const run = started([order("a", 20), order("b", 21, { status: "confirmed" }), order("r", 19, { is_return: true })]);
        expect(run.ids).toEqual(["a"]);
    });

    it("leaves orders parked for a later day for that day", () => {
        const run = started([order("later", 18, { scheduled_date: "2026-12-28" }), order("due", 19, { scheduled_date: "2026-12-25" }), order("a", 20)]);
        expect(run.ids).toEqual(["due", "a"]);
    });

    it("runs over parked orders when they are all there is", () => {
        expect(started([order("later", 18, { scheduled_date: "2026-12-28" })]).ids).toEqual(["later"]);
    });

    it("has nothing to run over when nobody waits", () => {
        expect(startRun("new", [], NOW)).toBeNull();
        expect(startRun("contacted", [order("a", 20)], NOW)).toBeNull();
    });
});

it("counts the calls due now, not the parked ones or the refunds", () => {
    const list = [order("b", 21), order("a", 20), order("later", 18, { scheduled_date: "2026-12-28" }), order("r", 19, { is_return: true }), order("x", 19, { status: "contacted" })];
    expect(dueCalls("new", list, NOW).map((o) => o.id)).toEqual(["a", "b"]);
    expect(dueCalls("contacted", list, NOW).map((o) => o.id)).toEqual(["x"]);
});

describe("answering", () => {
    const { list, statusOf, statuses } = rows(order("a", 20), order("b", 21), order("c", 22));

    it("opens the next order at once, before the row says so", () => {
        const run = answerOrder(started(list), "a", "confirmed", statusOf);
        expect(run.openId).toBe("b");
        expect(statuses.get("a")).toBe("new");
        expect(runMarks(run)).toEqual(["answered", "open", "left"]);
    });

    it("goes back to an order whose answer is taken back", () => {
        const one = answerOrder(started(list), "a", "confirmed", statusOf);
        const back = answerOrder(one, "a", "new", statusOf);
        expect(back.openId).toBe("a");
        expect(answerOrder(back, "a", "cancelled", statusOf).openId).toBe("b");
    });

    it("passes over an order somebody else answered meanwhile", () => {
        const run = answerOrder(started(list), "a", "confirmed", (id) => (id === "b" ? "confirmed" : statusOf(id)));
        expect(run.openId).toBe("c");
        expect(runMarks(run)).toEqual(["answered", "answered", "open"]);
    });

    it("passes over an order that is gone", () => {
        expect(answerOrder(started(list), "a", "confirmed", (id) => (id === "b" ? undefined : statusOf(id))).openId).toBe("c");
    });

    it("keeps the open order when another one gets a status", () => {
        expect(answerOrder(started(list), "c", "cancelled", statusOf).openId).toBe("a");
    });

    it("does not touch the run for an order outside it", () => {
        const run = started(list);
        expect(answerOrder(run, "x", "confirmed", statusOf)).toBe(run);
    });

    it("writes an answer down and stays, when the merchant is not done with the order", () => {
        const run = noteAnswer(started(list), "a", "contacted");
        expect(run.openId).toBe("a");
        expect(runResults(run)).toEqual([{ status: "contacted", ids: ["a"] }]);
        expect(noteAnswer(run, "x", "contacted")).toBe(run);
    });

    it("ends after the last one", () => {
        let run = started(list);
        for (const id of ["a", "b", "c"]) run = answerOrder(run, id, "confirmed", statusOf);
        expect(run.openId).toBeNull();
    });
});

describe("putting aside", () => {
    const { list, statusOf, rest } = rows(order("a", 20), order("b", 21), order("c", 22));

    it("opens the next and keeps the one put aside for the end", () => {
        const run = putAside(started(list), statusOf);
        expect(run.openId).toBe("b");
        expect(run.aside).toEqual(["a"]);
        expect(runMarks(run)).toEqual(["aside", "open", "left"]);
    });

    it("ends when the rest are aside, and one answered later no longer waits", () => {
        let run = putAside(started(list), statusOf);
        run = answerOrder(run, "b", "confirmed", statusOf);
        run = putAside(run, statusOf);
        expect(run.openId).toBeNull();
        expect(rest(run)).toEqual(["a", "c"]);
        expect(rest(answerOrder(run, "a", "confirmed", statusOf))).toEqual(["c"]);
    });

    it("only moves on from an order that no longer waits", () => {
        const run = putAside(noteAnswer(started(list), "a", "contacted"), statusOf);
        expect(run.openId).toBe("b");
        expect(run.aside).toEqual([]);
        expect(runMarks(run)).toEqual(["answered", "open", "left"]);
    });

    it("counts an order that arrived meanwhile among the rest, but not one parked for later", () => {
        let run = started(list);
        for (const id of ["a", "b", "c"]) run = answerOrder(run, id, "confirmed", statusOf);
        const later = [...list, order("late", 25), order("parked", 25, { scheduled_date: "2026-12-28" })];
        expect(restOfRun(run, later, NOW).map((o) => o.id)).toEqual(["late"]);
    });

    it("reads ahead to the order after the open one", () => {
        const run = started(list);
        expect(orderAfter(run, statusOf)).toBe("b");
        expect(orderAfter(putAside(putAside(run, statusOf), statusOf), statusOf)).toBeNull();
    });
});

describe("an order that is gone", () => {
    const { list, statusOf } = rows(order("a", 20), order("b", 21), order("c", 22));

    it("leaves the run, and the next opens in its place", () => {
        const run = dropOrder(putAside(started(list), statusOf), "b", statusOf);
        expect(run.ids).toEqual(["a", "c"]);
        expect(run.openId).toBe("c");
        expect(runMarks(run)).toEqual(["aside", "open"]);
    });

    it("keeps the open order when another one goes", () => {
        const run = dropOrder(started(list), "c", statusOf);
        expect(run.openId).toBe("a");
        expect(run.ids).toEqual(["a", "b"]);
    });
});

describe("a change that was not saved", () => {
    const { list, statusOf, rest } = rows(order("a", 20), order("b", 21));

    it("puts the order at the end, not in front of the open one", () => {
        const run = takeBack(answerOrder(started(list), "a", "confirmed", statusOf), "a", undefined, statusOf);
        expect(run.openId).toBe("b");
        expect(rest(putAside(run, statusOf))).toEqual(["a", "b"]);
        expect(runMarks(run)).toEqual(["aside", "open"]);
        expect(runResults(run)).toEqual([]);
    });

    it("stays on an order the merchant had not left", () => {
        const run = takeBack(noteAnswer(started(list), "a", "contacted"), "a", undefined, statusOf);
        expect(run.openId).toBe("a");
        expect(run.aside).toEqual([]);
    });

    it("has nothing to do with an order outside the run", () => {
        const run = started(list);
        expect(takeBack(run, "x", undefined, () => "new")).toBe(run);
    });

    it("moves on again when it was the answer that could not be taken back", () => {
        const answered = answerOrder(started(list), "a", "confirmed", statusOf);
        const undone = answerOrder(answered, "a", "new", statusOf);
        expect(undone.openId).toBe("a");
        const run = takeBack(undone, "a", "confirmed", statusOf);
        expect(run.openId).toBe("b");
        expect(run.aside).toEqual([]);
    });
});

describe("runResults", () => {
    it("counts the merchant's own answers, the most common first", () => {
        const { list, statusOf } = rows(order("a", 20), order("b", 21), order("c", 22), order("d", 23));
        let run = started(list);
        run = answerOrder(run, "a", "no_response", statusOf);
        run = answerOrder(run, "b", "confirmed", statusOf);
        run = answerOrder(run, "c", "confirmed", statusOf);
        run = putAside(run, statusOf);
        expect(runResults(run)).toEqual([
            { status: "confirmed", ids: ["b", "c"] },
            { status: "no_response", ids: ["a"] },
        ]);
    });
});

it("knows the statuses it can run over", () => {
    expect(isRunStatus("new")).toBe(true);
    expect(isRunStatus("contacted")).toBe(true);
    expect(isRunStatus("confirmed")).toBe(false);
    expect(isRunStatus(undefined)).toBe(false);
});
