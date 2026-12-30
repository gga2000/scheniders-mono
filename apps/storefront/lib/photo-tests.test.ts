import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("./supabase/server", () => ({ createSupabaseServiceClient: () => ({}) }));

const { oldInStrip, oldPhotosFor, photoTestShowsOld } = await import("./photo-tests");

const TEST = { id: "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d", product_id: "p1", old_url: "old.jpg", new_url: "new.jpg" };

describe("the two halves of a photo test", () => {
  // The same example stands in packages/supabase/tests/behaviour/photo-edits.test.sql:
  // the database must count a visitor under the photo the store showed them.
  it("splits visitors the way the database counts them", () => {
    expect([..."abcdefgh"].map((visitor) => (photoTestShowsOld(TEST.id, visitor) ? "1" : "0")).join("")).toBe("01100010");
  });

  it("shows the old photo to its half only", () => {
    expect(oldPhotosFor([TEST], "b").get("p1")).toBe(TEST);
    expect(oldPhotosFor([TEST], "a").size).toBe(0);
    expect(oldPhotosFor([TEST], undefined).size).toBe(0);
  });

  it("puts the old photo in the new one's place, once", () => {
    expect(oldInStrip(["new.jpg", "side.jpg", "old.jpg"], TEST)).toEqual(["old.jpg", "side.jpg"]);
    expect(oldInStrip(["side.jpg"], TEST)).toEqual(["side.jpg"]);
  });
});
