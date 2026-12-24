import { describe, expect, it } from "vitest";
import type { LeadActivity, LeadFollowUp } from "@/types/leads";
import { dayTimeWords, lastTouches, leadPageLink, nextFollowUp, nextStepPicks } from "./lead-next-step";

const step = (id: string, scheduled_at: string, is_completed = false) => ({ id, scheduled_at, is_completed }) as LeadFollowUp;
const act = (id: string, activity_type: LeadActivity["activity_type"], created_at: string) => ({ id, activity_type, created_at }) as LeadActivity;

describe("the lead's next step", () => {
  it("is the open follow-up that comes first, and says how many come after it", () => {
    const found = nextFollowUp([step("late", "2026-12-20T07:00:00Z", true), step("b", "2026-12-28T07:00:00Z"), step("a", "2026-12-23T07:00:00Z")]);
    expect(found.next?.id).toBe("a");
    expect(found.more).toBe(1);
  });

  it("is none when everything is done", () => {
    expect(nextFollowUp([step("a", "2026-12-23T07:00:00Z", true)])).toEqual({ next: null, more: 0 });
  });

  it("says its day on the Baghdad calendar", () => {
    // 22:30 UTC on the 24th is already the 25th in Baghdad.
    const now = new Date("2026-12-24T22:30:00Z");
    expect(dayTimeWords("2026-12-25T08:00:00Z", now)).toBe("Today, 11:00");
    expect(dayTimeWords("2026-12-26T08:00:00Z", now)).toBe("Tomorrow, 11:00");
    expect(dayTimeWords("2026-12-24T08:00:00Z", now)).toBe("Yesterday, 11:00");
    expect(dayTimeWords("2026-12-28T08:00:00Z", now)).toBe("Mon 28 Dec, 11:00");
  });
});

describe("the days offered for the next step", () => {
  it("are tomorrow, in three days and in a week, at 10:00", () => {
    expect(nextStepPicks(new Date("2026-12-21T09:00:00Z"))).toEqual(["2026-12-22T10:00", "2026-12-24T10:00", "2026-12-28T10:00"]);
  });

  it("never fall on a Friday", () => {
    // Thursday: tomorrow is Friday, so the first day offered is Saturday.
    expect(nextStepPicks(new Date("2026-12-24T09:00:00Z"))).toEqual(["2026-12-26T10:00", "2026-12-27T10:00", "2026-12-31T10:00"]);
  });
});

describe("the last touches", () => {
  it("are the newest three things a person did, never the score or a tag moving by itself", () => {
    const touches = lastTouches([
      act("call", "call", "2026-12-20T10:00:00Z"),
      act("score", "score_change", "2026-12-24T10:00:00Z"),
      act("note", "note", "2026-12-23T10:00:00Z"),
      act("tag", "tag_change", "2026-12-24T11:00:00Z"),
      act("stage", "status_change", "2026-12-22T10:00:00Z"),
      act("old", "whatsapp", "2026-12-01T10:00:00Z"),
    ]);
    expect(touches.map((touch) => touch.id)).toEqual(["note", "stage", "call"]);
  });
});

describe("the lead's own page", () => {
  const link = (platform_url: string | null, handle: string | null = null) => leadPageLink({ platform: "instagram", platform_url, handle });

  it("is the link on file, with or without https", () => {
    expect(link("https://instagram.com/lian")).toBe("https://instagram.com/lian");
    expect(link("instagram.com/lian")).toBe("https://instagram.com/lian");
  });

  it("is the platform's page for the handle when no link is on file", () => {
    expect(link(null, "@lian")).toBe("https://www.instagram.com/lian");
    expect(leadPageLink({ platform: "referral", platform_url: null, handle: "lian" })).toBeNull();
  });

  it("never opens anything but a web address", () => {
    expect(link("javascript:alert(1)")).toBeNull();
    expect(link("ask Noor")).toBeNull();
    expect(link(null)).toBeNull();
  });
});
