import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopPageData } from "@/lib/shop-link/page-data";
import { aGood, aList, aMove, anAsk, aPage, aPlan, idOf } from "@/lib/testing/shop-page-rows";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { ShopPage } from "./shop-page";

const CODE = "0123456789abcdef01234567";
const TENANT = idOf(500);
let answer: { status: number; body: unknown };
let said: Record<string, unknown>[];
let host: HTMLDivElement;
let root: Root;

const show = (over: Partial<ShopPageData> = {}, first: "goods" | "account" | "lists" = "goods") =>
  act(async () => root.render(<ShopPage page={aPage(over)} store="متجر التجربة" tenantId={TENANT} code={CODE} locale="ar" whatsapp="07700000000" first={first} />));
/** Leaves the page, ready to open it again. */
const leave = async () => {
  await act(async () => root.unmount());
  root = createRoot(host);
};
const nameOf = (el: Element) => el.getAttribute("aria-label") ?? el.textContent;
const buttons = () => [...host.querySelectorAll("button")].filter((b) => !b.closest("[hidden]"));
const button = (name: string) => buttons().find((b) => nameOf(b) === name);
const press = async (name: string) => {
  const found = button(name);
  if (!found) throw new Error(`no button «${name}» among: ${buttons().map(nameOf).join(" | ")}`);
  await act(async () => found.click());
};
const box = (name: string) => host.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`);
/** What React hears when somebody types. */
const type = (field: HTMLInputElement | HTMLTextAreaElement | null, value: string) =>
  act(async () => {
    if (!field) throw new Error("no such box");
    const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
const texts = () => host.textContent ?? "";
const status = () => host.querySelector("[role=status]")?.textContent;
const trouble = () => host.querySelector("[role=alert]")?.textContent;
/** What was said to the store, past the page saying it was opened. */
const calls = () => said.filter((call) => call.say !== "seen");

beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
beforeEach(() => {
  answer = { status: 200, body: { ok: true } };
  said = [];
  refresh.mockClear();
  window.localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
    said.push(JSON.parse(init.body));
    return Response.json(answer.body, { status: answer.status });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("a shop's own page", () => {
  it("tells the merchant it was opened", async () => {
    await show();
    expect(said).toEqual([{ say: "seen", tenant_id: TENANT, code: CODE }]);
  });

  it("sends the list it picked, with the prices it saw, and shows where it went", async () => {
    await show();
    expect(button("دز القائمة")).toBeUndefined();
    await press("ضيف درزن عطر 1");
    await press("زيد درزن عطر 1");
    expect(texts()).toContain("240,000درزنين، يصير عليك 360,000");
    await press("دز القائمة");
    await type(host.querySelector("dialog textarea"), " باجر ");
    await press("دزها هسه");
    expect(calls()).toEqual([{ say: "ask", tenant_id: TENANT, code: CODE, id: expect.stringMatching(/^[0-9a-f-]{36}$/), items: [{ product_id: idOf(1), variant_id: null, qty: 24, price: 10_000 }], note: "باجر" }]);
    expect(status()).toBe("وصلتنا قائمتك. تابعها من هنا.");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(window.localStorage.length).toBe(0);
  });

  it("keeps the list when it did not go, and sends the same one again", async () => {
    await show();
    await press("ضيف درزن عطر 1");
    await press("دز القائمة");
    answer = { status: 500, body: null };
    await press("دزها هسه");
    expect(trouble()).toBe("ما وصلت. شيّك النت وجرّب مرة ثانية.");
    expect(refresh).not.toHaveBeenCalled();
    answer = { status: 200, body: { ok: true } };
    await press("دزها هسه");
    expect(calls()).toHaveLength(2);
    expect(calls()[1]).toEqual(calls()[0]);
  });

  it("reads the page again when prices moved under the list", async () => {
    await show();
    await press("ضيف درزن عطر 1");
    await press("دز القائمة");
    answer = { status: 200, body: { ok: false, reason: "price" } };
    await press("دزها هسه");
    expect(trouble()).toContain("تغيرت أسعار");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("finds the half-made list after the page was closed", async () => {
    await show();
    await press("ضيف درزن عطر 2");
    await leave();
    await show();
    expect(box("كم درزن عطر 2")?.value).toBe("1");
  });

  it("takes a typed number, Arabic digits too, and no more than there is", async () => {
    await show({ goods: [aGood(1, { dozens: 7 })] });
    await press("ضيف درزن عطر 1");
    const many = box("كم درزن عطر 1");
    await type(many, "٦");
    expect(texts()).toContain("648,000");
    await type(many, "50");
    expect(many?.value).toBe("7");
    await type(many, "");
    expect(box("كم درزن عطر 1")?.value).toBe("");
    await act(async () => many?.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(box("كم درزن عطر 1")).toBeNull();
  });

  it("finds a good however its name is typed", async () => {
    await show({ goods: [aGood(1, { name: "أزارو" }), aGood(2, { name: "ديور" })] });
    await type(box("دوّر بالبضاعة"), "ازارو");
    expect([...host.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["أزارو"]);
  });

  it("says a good ran out, or that less than a dozen is left", async () => {
    await show({ goods: [aGood(1, { dozens: 0, in_stock: false }), aGood(2, { dozens: 0 })] });
    expect(texts()).toContain("خلصان هسه");
    expect(texts()).toContain("باقي أقل من درزن");
    expect(button("ضيف درزن عطر 1")).toBeUndefined();
  });

  it("agrees on the number that stands there, or says it is wrong", async () => {
    await show({}, "account");
    await press("الرقم صحيح");
    await press("اكو فرق");
    expect(calls().map(({ say, balance }) => [say, balance])).toEqual([["agree", 120_000], ["differ", 120_000]]);
  });

  it("does not ask again once the two agreed, until something moves", async () => {
    await show({ settled: { on: "2026-12-31", balance: 120_000, since: 0 } }, "account");
    expect(texts()).toContain("اتفقنا على الرقم اليوم");
    expect(button("الرقم صحيح")).toBeUndefined();
    await show({ settled: { on: "2026-12-31", balance: 90_000, since: 30_000 } }, "account");
    expect(button("الرقم صحيح")).toBeDefined();
  });

  it("shows goods on trial as not owed", async () => {
    await show({ trial: [{ name: "عطر 1", image: null, price: 10_000, pieces: 12 }], moves: [aMove(3, { kind: "trial", adds: 0, amount: 120_000 })], balance: 0 }, "account");
    expect(texts()).toContain("تدفع بس على اللي ينباع منها.");
    expect(texts()).toContain("صافي");
    expect([...host.querySelectorAll("section li")].at(-1)?.lastElementChild?.textContent).toBe("تصريف");
  });

  it("takes a waiting list back to change it", async () => {
    await show({ asks: [anAsk(7)] }, "lists");
    await press("ارجعها وغيّرها");
    expect(calls()).toEqual([{ say: "drop", tenant_id: TENANT, code: CODE, id: idOf(7) }]);
    expect(box("كم درزن عطر 1")?.value).toBe("2");
  });

  it("leaves the list where it is when the merchant was faster", async () => {
    await show({ asks: [anAsk(7)] }, "lists");
    answer = { status: 200, body: { ok: false, reason: "answered" } };
    await press("ارجعها وغيّرها");
    expect(status()).toContain("بدينا نجهز");
    expect(window.localStorage.length).toBe(0);
  });

  it("says where a list is and what was missing from it", async () => {
    await show({ lists: [aList(12, { cut: [{ name: "عطر 2", missing: 14 }] })] }, "lists");
    expect(texts()).toContain("قائمة 12");
    expect(document.querySelector("[aria-current=step]")?.textContent).toBe("بالطريق");
    expect(texts()).toContain("عطر 2 (درزن واحد وقطعتين)");
  });
});

describe("while the merchant changes his prices", () => {
  const down = { goods: [], shut: { until: "2026-12-31T07:30:00+00:00" } };

  it("shows the shutter and when he is back, and nothing to send", async () => {
    await show();
    await press("ضيف درزن عطر 1");
    await show(down);
    expect(texts()).toContain("دنعدّل الأسعار");
    expect(status()).toBe("نرجعلك 10:30 الصبح");
    expect(button("دز القائمة")).toBeUndefined();
    await show();
    expect(box("كم درزن عطر 1")?.value).toBe("1");
  });

  it("looks by itself whether the shutter went up", async () => {
    vi.useFakeTimers();
    try {
      await show(down);
      await act(async () => vi.advanceTimersByTime(60_000));
      expect(refresh).toHaveBeenCalledTimes(1);
      await show();
      await act(async () => vi.advanceTimersByTime(180_000));
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not offer to take a list back that could not be sent again", async () => {
    await show({ ...down, asks: [anAsk(5)] }, "lists");
    expect(texts()).toContain("تنتظر جوابنا");
    expect(button("ارجعها وغيّرها")).toBeUndefined();
  });

  it("says why a list did not go when the shutter came down under it", async () => {
    await show();
    await press("ضيف درزن عطر 1");
    await press("دز القائمة");
    answer = { status: 200, body: { ok: false, reason: "shut" } };
    await press("دزها هسه");
    expect(trouble()).toContain("نزّلنا الكبنك");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe("a debt in steps", () => {
  it("is agreed with one press, by the plan it is looking at", async () => {
    await show({ plan: aPlan() }, "account");
    expect(texts()).toContain("500,000");
    expect(texts()).toContain("كل خميس");
    expect(texts()).toContain("يخلص 25/2");
    await press("إي، موافق");
    expect(calls()).toEqual([{ say: "plan", tenant_id: TENANT, code: CODE, id: idOf(900) }]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("says the next step, what is late, and that it is over", async () => {
    await show({ plan: aPlan({ agreed_on: "2026-12-31" }) }, "account");
    expect(texts()).toContain("الجاي 500,000 يوم 7/1");
    expect(texts()).toContain("اتفقنا على هالأقساط");
    expect(button("إي، موافق")).toBeUndefined();
    await show({ plan: aPlan({ agreed_on: "2026-12-01", first_on: "2026-12-26", late: 500_000, next_on: "2026-12-26" }) }, "account");
    expect(texts()).toContain("متأخر 500,000 من يوم 26/12");
    await show({ plan: aPlan({ agreed_on: "2026-12-01", still: 0, next_on: null, next_amount: null }) }, "account");
    expect(texts()).toContain("خلص الدين");
  });

  it("calls nothing late before the shop said yes", async () => {
    await show({ plan: aPlan({ first_on: "2026-12-26", late: 500_000, next_on: "2026-12-26" }) }, "account");
    expect(texts()).not.toContain("متأخر");
  });
});

describe("goods that just came", () => {
  const goods = [aGood(1), aGood(2, { fresh: true }), aGood(3, { had: true })];
  const names = () => [...host.querySelectorAll("li h2")].map((h) => h.textContent);

  it("stand first, apart from the rest", async () => {
    await show({ goods });
    expect(texts()).toContain("وصل جديد");
    expect(names()).toEqual(["عطر 2", "عطر 1", "عطر 3"]);
  });

  it("are looked through with everything else in a search", async () => {
    await show({ goods });
    await type(box("دوّر بالبضاعة"), "عطر");
    expect(texts()).not.toContain("وصل جديد");
    expect(names()).toEqual(["عطر 1", "عطر 2", "عطر 3"]);
  });
});
