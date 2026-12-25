// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { CustomerDetails, CustomerMemory } from "./customer-memory";
import { OwnRecipientFields, useOwnRecipient, type OwnDetails, type OwnRecipient } from "./own-recipient";

const ZAINAB: CustomerMemory = { customer_name: "زينب علي", phone: "07701234567", governorate_code: "BA", address_details: "العشار يم الجسر", saved_at: 1 };
const DETAILS: OwnDetails = { customer_name: "زينب علي", phone: "07701234567", governorate_code: "BA", address_details: "العشار يم الجسر" };

let own: OwnRecipient;
function Page({ governorate, remembered }: { governorate: GovernorateCode | null; remembered?: CustomerDetails }) {
  own = useOwnRecipient(governorate, "ar", remembered);
  return <OwnRecipientFields own={own} promises={{ delivery_promise: { baghdad_hours: 24, provinces_hours: 48 } }} locale="ar" id="to" />;
}
const open = (governorate: GovernorateCode | null = null, remembered?: CustomerDetails) => render(<Page governorate={governorate} remembered={remembered} />);
const field = (name: string) => document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name=${name}]`);
async function check(): Promise<OwnDetails | null> {
  let answer: OwnDetails | null = null;
  await act(async () => {
    answer = await own.check();
  });
  return answer;
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T09:00:00Z") });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ places: [] })));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("who an order of this phone's own goes to", () => {
  it("shows a customer it knows as one card, and orders with that as it is", async () => {
    open();
    act(() => own.recall(ZAINAB));
    expect(document.body.textContent).toContain("زينب علي، 0770 ••• 4567");
    expect(document.body.textContent).toContain("العشار يم الجسر");
    expect(document.body.textContent).toContain("يوصلك الأحد 27 كانون الأول");
    expect(field("phone")).toBeNull();
    expect(own.governorate).toBe("BA");
    expect(await check()).toEqual(DETAILS);
  });

  it("opens the card as the usual fields, filled in, and orders with what they change", async () => {
    open();
    act(() => own.recall(ZAINAB));
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "غيّره" })));
    expect(document.activeElement).toBe(field("address"));
    expect(field("name")?.value).toBe("زينب علي");
    fireEvent.change(field("address")!, { target: { value: "البصرة، الجزائر قرب المستشفى" } });
    expect(await check()).toEqual({ ...DETAILS, address_details: "البصرة، الجزائر قرب المستشفى" });
  });

  it("asks a phone it does not know for the rest of what the page knows already", async () => {
    open("BG");
    expect(own.governorate).toBe("BG");
    act(() => own.recall(null, "زينب"));
    expect(field("name")?.value).toBe("زينب");
    expect(await check()).toBeNull();
    expect([...document.querySelectorAll("[role=alert]")].map((line) => line.textContent)).toEqual(["اكتب رقم موبايلك.", "اكتب عنوانك."]);
  });

  it("fills the fields with what it remembers when that is not enough to order with", () => {
    open();
    act(() => own.recall({ ...ZAINAB, address_details: "" }, "زوزو"));
    expect(own.card).toBeNull();
    // The name they ordered with, not the one they go by on the page.
    expect(field("name")?.value).toBe("زينب علي");
    expect(field("phone")?.value).toBe("07701234567");
  });

  it("starts with the card for a customer the page itself knows, and sends their backup number along", async () => {
    open(null, { ...DETAILS, alt_phone: "07809876543" });
    expect(document.body.textContent).toContain("زينب علي، 0770 ••• 4567");
    expect(await check()).toEqual({ ...DETAILS, alt_phone: "07809876543" });
  });

  it("sends no backup number nobody sees once the card is opened", async () => {
    open(null, { ...DETAILS, alt_phone: "07809876543" });
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "غيّره" })));
    expect(await check()).toEqual(DETAILS);
  });

  it("starts with the fields filled in when the page knows only some of it", () => {
    open(null, { ...DETAILS, phone: "" });
    expect(field("name")?.value).toBe("زينب علي");
    expect(field("address")?.value).toBe("العشار يم الجسر");
  });

  it("leaves what was typed when the card is asked for again", () => {
    open();
    act(() => own.recall(null, "زينب"));
    fireEvent.change(field("name")!, { target: { value: "نور" } });
    act(() => own.recall(null, "زينب"));
    expect(field("name")?.value).toBe("نور");
  });
});
