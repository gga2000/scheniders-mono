import { describe, expect, it } from "vitest";
import { sellsWords, unfinishedCounts, unfinishedSignupMessage, unfinishedState, type UnfinishedSignup } from "./unfinished-signups";

const ID = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
const person: UnfinishedSignup = {
  id: ID,
  phone: "07701234567",
  shop_name: "ليالي",
  sells: ["perfume"],
  last_seen_at: "2026-12-31T08:00:00Z",
  messaged_at: null,
  messaged_by_email: null,
  came_back: false,
  tenant_id: null,
};
const messaged = { ...person, messaged_at: "2026-12-31T09:00:00Z" };
const back = { ...messaged, came_back: true, tenant_id: "t1" };

describe("people who left the sign-up", () => {
  it("wait, were messaged, or came back", () => {
    expect([person, messaged, back].map(unfinishedState)).toEqual(["waiting", "messaged", "came_back"]);
    expect(unfinishedCounts([person, person, messaged, back])).toEqual({ waiting: 2, messaged: 1, came_back: 1 });
  });

  it("get a message with their shop's name and the link that opens where they stopped", () => {
    expect(unfinishedSignupMessage(person)).toContain("محلك «ليالي» بعده محفوظ");
    expect(unfinishedSignupMessage(person)).toContain(`https://app.usefermi.com/signup?back=${ID}`);
    expect(unfinishedSignupMessage(person, { "signup.unfinished": "كمّل {signup_link}" })).toBe(`كمّل https://app.usefermi.com/signup?back=${ID}`);
  });

  it("say what they sell in the page's language, without an id the console does not know", () => {
    expect(sellsWords(["perfume", "rockets", "toString", "beauty"], "en")).toBe("Perfume, Makeup & skincare");
    expect(sellsWords(["perfume", "beauty"], "ar")).toBe("عطور، مكياج وعناية");
  });
});
