import { describe, expect, it } from "vitest";
import { changeTitle, takeBackCandidates, toTimelineEntries, withTakeBack, type WalletRow } from "./shop-timeline";

/* Package 3 on the shop's timeline: money taken back, owner changes, window calls. */

const now = new Date("2026-12-16T12:00:00Z");
const row = (over: Partial<WalletRow>): WalletRow => ({
  id: "a1",
  type: "topup",
  amount_iqd: 25_000,
  balance_after_iqd: 25_000,
  description: "cash at the office",
  created_by: "staff-1",
  created_at: "2026-12-16T11:56:00Z",
  reference_id: "admin_topup:req:shop",
  ...over,
});

describe("take back on the timeline", () => {
  it("offers only money added by hand in the last 30 minutes", () => {
    const rows = [
      row({ id: "hand" }),
      row({ id: "old", created_at: "2026-12-16T11:29:00Z" }),
      row({ id: "receipt", reference_id: "topup_request:x" }),
      row({ id: "system", created_by: null }),
      row({ id: "charge", type: "charge", reference_id: "admin_topup:x" }),
    ];
    expect(takeBackCandidates(rows, now).map((r) => r.id)).toEqual(["hand"]);
  });

  it("marks the line with when its half hour ends, unless it was taken back", () => {
    const rows = [row({ id: "hand" })];
    const entries = toTimelineEntries({ wallet: rows, logs: [], notes: [], names: new Map() });
    const marked = withTakeBack(entries, takeBackCandidates(rows, now), new Set());
    expect(marked[0]?.takeBack).toEqual({ txId: "hand", until: "2026-12-16T12:26:00.000Z" });
    expect(withTakeBack(entries, takeBackCandidates(rows, now), new Set(["hand"]))[0]?.takeBack).toBeUndefined();
  });

  it("names the minus line and keeps only the reason", () => {
    const back = row({ id: "b1", type: "adjustment", amount_iqd: -25_000, balance_after_iqd: 0, description: "Taken back: wrong shop", reference_id: "take_back:a1" });
    const [entry] = toTimelineEntries({
      wallet: [back],
      logs: [{ id: "l1", admin_user_id: "staff-1", admin_label: null, actor_email: null, action: "take_back_topup", details: { tx_id: "a1", amount_iqd: 25_000 }, created_at: back.created_at }],
      notes: [],
      names: new Map([["staff-1", "Ali"]]),
    });
    expect(entry).toMatchObject({ title: "Money taken back", detail: "wrong shop", amount: -25_000, who: "Ali" });
    expect(entry?.ar?.title).toBe("انسحبت فلوس انضافت بالغلط");
  });
});

describe("owner and call steps", () => {
  it("has words in both languages", () => {
    expect(changeTitle("owner_phone_changed", {})).toBe("Owner's phone changed");
    expect(changeTitle("owner_email_changed", {}, "ar")).toBe("تغيّر إيميل دخول صاحب المتجر");
    expect(changeTitle("owner_login_link_sent", {})).toBe("Login link sent to the owner");
    expect(changeTitle("support_call_edited", { outcome: "no_answer" })).toBe("Changed a call: No answer");
  });

  it("shows a window call's note and promised time", () => {
    const [entry] = toTimelineEntries({
      wallet: [],
      logs: [
        {
          id: "c1",
          admin_user_id: null,
          admin_label: null,
          actor_email: "ali@example.com",
          action: "support_task_logged",
          details: { task_id: null, outcome: "later", note: "asks about labels", call_back_at: "2026-12-17T07:00:00Z" },
          created_at: "2026-12-16T11:00:00Z",
        },
      ],
      notes: [],
      names: new Map(),
    });
    expect(entry?.detail).toBe("Call back Thu 17 Dec, 10:00 · asks about labels");
  });
});
