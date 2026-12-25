// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipientFields, useRecipient, type KnownRecipient, type Recipient, type WrittenRecipient } from "./recipient-fields.client";

const STRANGER: KnownRecipient = { name: false, phone: null, address: false, arrivalHours: null };
const ALL_KNOWN: KnownRecipient = { name: true, phone: "07•• ••• ••67", address: true, arrivalHours: 24 };

let host: HTMLDivElement;
let root: Root;
let recipient: Recipient;

function Page({ known }: { known: KnownRecipient }) {
  recipient = useRecipient(known, "ar");
  return <RecipientFields recipient={recipient} promises={{ delivery_promise: { baghdad_hours: 24 } }} locale="ar" id="to" />;
}
const open = (known: KnownRecipient) => act(async () => root.render(<Page known={known} />));
const field = (name: string) => host.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name=${name}]`);
const said = () => [...host.querySelectorAll("[role=alert]")].map((line) => line.textContent);
const change = (index: number) =>
  act(async () => [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === "غيّره")[index].click());
async function check(): Promise<WrittenRecipient | null> {
  let answer: WrittenRecipient | null = null;
  await act(async () => {
    answer = await recipient.check();
  });
  return answer;
}

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T09:00:00Z") });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ places: [] })));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("useRecipient and its fields", () => {
  it("asks a stranger for everything, says what is missing and stands in the first of it", async () => {
    await open(STRANGER);
    expect(await check()).toBeNull();
    expect(said()).toEqual(["اكتب اسمك.", "اكتب رقم موبايلك.", "اكتب عنوانك."]);
    expect(document.activeElement).toBe(field("name"));
    await act(async () => recipient.set("customer_name", "زينب علي"));
    expect(said()).toEqual(["اكتب رقم موبايلك.", "اكتب عنوانك."]);
  });

  it("gives back what was written, the number in the form orders keep", async () => {
    await open(STRANGER);
    await act(async () => {
      recipient.set("customer_name", " زينب علي ");
      recipient.set("phone", "+964 770 123 4567");
      recipient.set("address_details", "بغداد، شارع فلسطين قرب الجسر");
    });
    expect(await check()).toEqual({
      customer_name: "زينب علي",
      phone: "07701234567",
      address_details: "بغداد، شارع فلسطين قرب الجسر",
      governorate_code: "BG",
    });
  });

  it("tells a short number, and an address that only names the governorate", async () => {
    await open({ ...STRANGER, name: true });
    await act(async () => {
      recipient.set("phone", "0770 123");
      recipient.set("address_details", "بغداد");
    });
    expect(await check()).toBeNull();
    expect(said()).toEqual(["الرقم ناقص: 7 من 11 رقم", "كمّل عنوانك: المنطقة وأقرب نقطة."]);
  });

  it("keeps what the shop has to itself: no name, no address, a masked number and the day", async () => {
    await open(ALL_KNOWN);
    expect(host.querySelector("input, textarea, select")).toBeNull();
    expect(host.textContent).toContain("عنوانك مكتوب عدنا");
    expect(host.textContent).toContain("يوصلك باجر، السبت 26 كانون الأول");
    expect(host.textContent).toContain("نتصل بيك على 07•• ••• ••67");
    expect(await check()).toEqual({});
  });

  it("opens what the customer wants to change, and keeps the known one when they leave it empty", async () => {
    await open(ALL_KNOWN);
    await change(1);
    expect(document.activeElement).toBe(field("phone"));
    await change(0);
    expect(document.activeElement).toBe(field("address"));
    expect(await check()).toEqual({});
    await act(async () => recipient.set("phone", "0750 1"));
    expect(await check()).toBeNull();
    await act(async () => recipient.set("phone", "0750 111 2233"));
    expect(await check()).toEqual({ phone: "07501112233" });
  });

  it("sends nothing this browser remembers while the page asks for nothing", async () => {
    await open(ALL_KNOWN);
    await act(async () =>
      recipient.fill({ customer_name: "زينب", phone: "0770 123 4567", governorate_code: "BA", address_details: "العشار يم الجسر", saved_at: 1 }),
    );
    expect(await check()).toEqual({});
    // Opened to change, the remembered address is there to use.
    await change(0);
    expect(field("address")?.value).toBe("العشار يم الجسر");
    expect(await check()).toEqual({ address_details: "العشار يم الجسر", governorate_code: "BA" });
  });

  it("fills in this browser's own customer without touching what was typed", async () => {
    await open(STRANGER);
    await act(async () => recipient.set("customer_name", "نور"));
    await act(async () =>
      recipient.fill({ customer_name: "زينب", phone: "0770 123 4567", governorate_code: "BA", address_details: "العشار يم الجسر", saved_at: 1 }),
    );
    expect(recipient.form).toEqual({ customer_name: "نور", phone: "0770 123 4567", governorate_code: "BA", address_details: "العشار يم الجسر" });
    expect((await check())?.governorate_code).toBe("BA");
  });
});
