// @vitest-environment jsdom
import { act, useLayoutEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FoundPlace } from "@scheniders/shared/address-text";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { AddressBox } from "./address-box";
import { useAddressFinder, type SettledAddress } from "./use-address-finder";
import { useStillWhilePressed } from "./use-still-while-pressed";

const place = (governorate_code: string, name: string, chars: number, confidence = "contains"): FoundPlace => ({
  governorate_code,
  place: name,
  district: null,
  confidence,
  aside: false,
  first_word: 1,
  words: name.split(" ").length,
  chars,
  common: false,
});

let host: HTMLDivElement;
let root: Root;
let form: { governorate: string; settle: () => Promise<SettledAddress>; fill: (text: string, governorate: string) => void };
/** What the places list was asked, and what it answers by the area's name. */
let asked: { where: string; street: string }[];
let places: Record<string, FoundPlace[] | "down">;
let promises: PromiseSettings;
/** What was brought on the screen, by its words. */
let shown: string[];

function Form({ remembered }: { remembered: string }) {
  const [text, setText] = useState("");
  const [governorate, setGovernorate] = useState(remembered);
  const finder = useAddressFinder({ text, governorate, setGovernorate });
  const fill = (said: string, code: string) => {
    setText(said);
    setGovernorate(code);
  };
  form = { governorate, settle: finder.settle, fill };
  return (
    <AddressBox
      finder={finder}
      value={text}
      onChange={setText}
      locale="ar"
      promises={promises}
      field={{ id: "address" }}
    />
  );
}

async function open(remembered = "") {
  await act(async () => root.render(<Form remembered={remembered} />));
}

/** Writes in the box and lets the reader load, without the shopper's pause. */
async function type(text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => vi.dynamicImportSettled());
}
/** What this phone remembers, or a form emptied for somebody else. */
async function fill(text: string, governorate: string) {
  await act(async () => form.fill(text, governorate));
  await act(async () => vi.dynamicImportSettled());
}
const pause = () => act(async () => vi.advanceTimersByTimeAsync(500));
const box = () => host.querySelector<HTMLTextAreaElement>("textarea[name=address]")!;
const leave = () =>
  act(async () => {
    box().focus();
    box().blur();
  });
const read = () => host.querySelector("[aria-live]")?.textContent ?? "";
const list = () => host.querySelector<HTMLSelectElement>("select[name=governorate]");

async function pickFromList(code: string) {
  await act(async () => {
    const select = list()!;
    select.value = code;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

beforeAll(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-25T09:00:00Z") });
  asked = [];
  promises = { delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } };
  places = {
    الكرادة: [place("BGD", "الكرادة", 6)],
    "حي العسكري": [place("NJF", "حي العسكري", 9), place("KRK", "حي العسكري", 9), place("AMA", "حي العسكري", 9)],
    العشار: [place("BAS", "العشار", 5)],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      const query = JSON.parse(init.body);
      asked.push(query);
      const answer = places[query.where] ?? [];
      if (answer === "down") throw new TypeError("Failed to fetch");
      return Response.json({ places: answer });
    }),
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media }));
  shown = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    shown.push(this.textContent ?? "");
  };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the address box", () => {
  it("shows the governorate the text names at once, the area when they pause, and asks no list", async () => {
    await open();
    await type("بغداد، الكرادة، قرب ساحة الحرية");
    expect(read()).toContain("بغداد");
    expect(read()).not.toContain("الكرادة");
    expect(form.governorate).toBe("BG");
    await pause();
    expect(asked).toEqual([]);
    expect(read()).toContain("بغداد، الكرادة");
    expect(read()).toContain("قرب ساحة الحرية");
    expect(read()).toContain("يوصلك باجر، السبت 26 كانون الأول");
  });

  it("lets a late road say the day itself, and why", async () => {
    promises = { ...promises, road_now: [{ id: "r1", governorates: ["BG"], text_i18n: { ar: "الزيارة تأخر الطريق" }, delay_days: 2, until: "2026-12-30" }] };
    await open();
    await type("بغداد، الكرادة");
    expect(read()).toContain("بغداد: الزيارة تأخر الطريق");
    expect(read()).toContain("يوصلك الاثنين بدل السبت");
    expect(read()).not.toContain("باجر");
  });

  it("says no day in a shop that set no delivery time", async () => {
    promises = {};
    await open();
    await type("بغداد، الكرادة");
    expect(read()).toContain("بغداد");
    expect(read()).not.toContain("يوصلك");
  });

  it("finds the governorate from the area alone, asking once and only after a pause", async () => {
    await open();
    await type("الكر");
    await type("الكرادة");
    expect(asked).toEqual([]);
    await pause();
    await type("الكرادة قرب ساحة الحرية");
    await pause();
    expect(asked).toEqual([{ where: "الكرادة", street: "" }]);
    expect(read()).toContain("بغداد، الكرادة");
    expect(form.governorate).toBe("BG");
  });

  it("asks once about an area that is in several, and the text can still overrule the answer", async () => {
    await open();
    await type("حي العسكري قرب مدرسة النور");
    await pause();
    expect(read()).toContain("حي العسكري بأي محافظة؟");
    expect(form.governorate).toBe("");
    const chips = [...host.querySelectorAll("button")];
    expect(chips.map((b) => b.textContent)).toEqual(["النجف", "كركوك", "ميسان"]);
    await act(async () => chips[0].click());
    await pause();
    expect(read()).toContain("النجف، حي العسكري");
    expect(form.governorate).toBe("NA");

    await type("حي العسكري قرب مدرسة النور كركوك");
    await pause();
    expect(read()).toContain("كركوك، حي العسكري");
    expect(form.governorate).toBe("KI");
  });

  it("asks about a common name even when the list knows only one place called so", async () => {
    places["حي الأمل"] = [{ ...place("KRB", "حي الأمل", 3), common: true }];
    await open();
    await type("حي الأمل قرب المدرسة");
    await pause();
    expect(read()).toContain("حي الأمل بأي محافظة؟");
    expect(read()).toContain("اختارها حتى نوصّل الطلب صح.");
    expect(read()).not.toContain("موجود بأكثر من وحدة");
    expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["كربلاء"]);
    expect(await form.settle()).toEqual({ governorate: "", tellsMore: true });
  });

  it("waits until the shopper is done to say it knows nothing, then offers the whole list", async () => {
    await open();
    await type("الشارع مال بيتنا");
    await pause();
    expect(read()).toBe("");
    await leave();
    expect(read()).toContain("بأي محافظة؟");
    await pickFromList("BA");
    expect(read()).toContain("البصرة");
    expect(form.governorate).toBe("BA");
    expect(box().value).toBe("الشارع مال بيتنا");
  });

  it("brings what it understood on the screen once the shopper stops writing, never while they write", async () => {
    await open();
    await act(async () => box().focus());
    await type("الكرادة");
    await pause();
    expect(read()).toContain("بغداد، الكرادة");
    expect(shown).toEqual([]);
    await leave();
    expect(shown.at(-1)).toContain("بغداد، الكرادة");

    // Back in the box: the card changes and the page stays where they write.
    shown = [];
    await act(async () => box().focus());
    await type("البصرة العشار");
    await pause();
    expect(read()).toContain("البصرة، العشار");
    expect(shown).toEqual([]);
  });

  it("stays as it is while something else on the page is pressed, so the button under it does not move", async () => {
    const press = (type: string, on: Element) => act(async () => void on.dispatchEvent(new MouseEvent(type, { bubbles: true })));
    await open();
    await type("بغداد، المنصور، قرب جامع الرحمن");
    const before = read();
    expect(before).not.toContain("المنصور");
    const button = document.body.appendChild(document.createElement("button"));
    await press("mousedown", button);
    await leave();
    expect(read()).toBe(before);
    await press("mouseup", button);
    await press("click", button);
    expect(read()).toContain("المنصور");

    // A press that ends without a click lets go too, and so does one whose end is never told.
    await type("بغداد، الكرادة");
    await press("mousedown", button);
    await leave();
    expect(read()).not.toContain("الكرادة");
    await press("mouseup", button);
    await act(async () => vi.advanceTimersByTimeAsync(0));
    expect(read()).toContain("الكرادة");
    await type("بغداد، الجادرية");
    await press("mousedown", button);
    await leave();
    await act(async () => vi.advanceTimersByTimeAsync(1_000));
    expect(read()).toContain("الجادرية");
    button.remove();
  });

  it("keeps what it just drew when the press comes in the same moment", async () => {
    // Drawn, and pressed before anything else has run.
    function Pressed({ says }: { says: string }) {
      const part = useRef<HTMLParagraphElement>(null);
      const still = useStillWhilePressed(says, part);
      useLayoutEffect(() => {
        if (says === "after") document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      }, [says]);
      return <p ref={part}>{still}</p>;
    }
    await act(async () => root.render(<Pressed says="before" />));
    await act(async () => root.render(<Pressed says="after" />));
    expect(host.textContent).toBe("after");
  });

  it("falls back to the list when the places list cannot be reached", async () => {
    places["الكرادة"] = "down";
    await open();
    await type("الكرادة");
    await pause();
    expect(read()).toContain("بأي محافظة؟");
    expect(list()).not.toBeNull();
  });

  it("keeps the governorate this browser ordered to before, unless the text says another", async () => {
    await open("BG");
    expect(read()).toBe("");
    await type("يم بيت أبو علي");
    expect(read()).toContain("بغداد");
    await type("البصرة العشار");
    await pause();
    expect(read()).toContain("البصرة، العشار");
    expect(form.governorate).toBe("BA");
    await type("");
    expect(read()).toBe("");
    expect(form.governorate).toBe("BG");
  });

  it("answers the order button at once, without the pause", async () => {
    await open();
    await type("الكرادة داخل");
    places["الكرادة داخل"] = places["الكرادة"];
    let answer: SettledAddress | undefined;
    await act(async () => {
      answer = await form.settle();
    });
    expect(answer).toEqual({ governorate: "BG", tellsMore: true });
    expect(form.governorate).toBe("BG");
    expect(asked).toHaveLength(1);
  });

  it("tells the order button when the shopper has to choose, or wrote only a governorate", async () => {
    await open();
    await type("حي العسكري");
    let answer: SettledAddress | undefined;
    await act(async () => {
      answer = await form.settle();
    });
    expect(answer).toEqual({ governorate: "", tellsMore: true });
    expect(read()).toContain("حي العسكري بأي محافظة؟");
    await type("بغداد");
    await act(async () => {
      answer = await form.settle();
    });
    expect(answer).toEqual({ governorate: "BG", tellsMore: false });
  });

  it("takes an address this phone remembers with its governorate, asking nothing", async () => {
    await open();
    await fill("الكرادة، شارع 62", "BG");
    await pause();
    expect(asked).toEqual([]);
    expect(read()).toContain("بغداد");
    expect(read()).toContain("يوصلك باجر، السبت 26 كانون الأول");
    expect(await form.settle()).toEqual({ governorate: "BG", tellsMore: true });
    expect(asked).toEqual([]);
  });

  it("reads a remembered address once the shopper turns to it, and what stood there stays", async () => {
    await open();
    await fill("الكرادة، شارع 62", "BG");
    await act(async () => box().focus());
    expect(read()).toContain("بغداد");
    await act(async () => vi.dynamicImportSettled());
    expect(read()).toContain("بغداد");
    await pause();
    expect(asked).toHaveLength(1);
    expect(read()).toContain("بغداد، الكرادة");
    expect(form.governorate).toBe("BG");
  });

  it("holds a pick over a remembered address, whatever its text names", async () => {
    await open();
    await fill("شارع الموصل قرب الجامع", "BG");
    await pickFromList("BA");
    await act(async () => vi.dynamicImportSettled());
    await pause();
    expect(read()).toContain("البصرة");
    expect(form.governorate).toBe("BA");
    await type("شارع الموصل قرب الجامع القديم");
    await pause();
    expect(form.governorate).toBe("BA");
  });

  it("forgets the governorate with a form emptied for somebody else", async () => {
    await open("BG");
    await fill("الكرادة", "BG");
    await fill("", "");
    expect(form.governorate).toBe("");
    await type("يم بيت أبو علي");
    await pause();
    expect(read()).toBe("");
    expect(form.governorate).toBe("");
  });

  it("does not hold a pick over to another address", async () => {
    await open();
    await type("حي العسكري");
    await pause();
    await pickFromList("DH");
    expect(form.governorate).toBe("DH");
    await type("");
    await type("الكرادة");
    await pause();
    expect(read()).toContain("بغداد، الكرادة");
  });
});
