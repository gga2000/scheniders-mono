// @vitest-environment jsdom
// =====================================================================
// The express order form before and after its scripts run
// =====================================================================
// The head script (early-steps.ts) repeats the form's own rules in plain
// JavaScript, so the first half plays the same shopper on both and compares
// what each has open. The second half hands an early form over to React.
// =====================================================================
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GovernorateCode } from "@scheniders/shared";
import { EXPRESS_IRAQ_PDP_PROPS, plainProduct, productCtx, productRuntime } from "../_pdp-fixtures";
import pdp_direct_order from "../pdp_direct_order";
import { formatPhoneGroups, phoneDigits, phoneIssue } from "../pdp_express/phone";
import { useCart } from "./cart-store";
import { earlyFormScript } from "./early-form";
import { earlyStepsScript, NAME_SETTLE_MS } from "./early-steps";
import { StoreBaseProvider } from "./store-context";

const PROPS = { ...EXPRESS_IRAQ_PDP_PROPS, add_to_cart: true, collapsible_fields: true };

function Page({ governorate }: { governorate?: GovernorateCode }) {
  const Section = pdp_direct_order.render;
  const ctx = productCtx(plainProduct, governorate ? { runtime: { ...productRuntime, governorate } } : {});
  return (
    <StoreBaseProvider base="/s/fixture-store">
      <Section props={PROPS} ctx={ctx} />
    </StoreBaseProvider>
  );
}

let host: HTMLDivElement;
let root: Root | undefined;
let record: typeof window.__earlyForm;
const broken = vi.fn();

const find = <T extends Element>(selector: string): T => {
  const el = host.querySelector<T>(selector);
  if (!el) throw new Error(`missing ${selector}`);
  return el;
};
const field = (name: string) => find<HTMLInputElement | HTMLSelectElement>(`form [name="${name}"]`);

/** The server's page; the scripts of the head run on it as in a browser. */
function open(governorate?: GovernorateCode): void {
  host.innerHTML = renderToString(<Page governorate={governorate} />);
}
async function wake(governorate?: GovernorateCode): Promise<void> {
  await act(async () => {
    root = hydrateRoot(host, <Page governorate={governorate} />, { onRecoverableError: broken });
  });
}

/** What a browser does when `text` ends up in a field, caret at the end. */
function write(name: string, text: string): void {
  const el = field(name);
  act(() => {
    el.focus();
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, text);
    if (el instanceof HTMLInputElement) el.setSelectionRange(text.length, text.length);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (el instanceof HTMLSelectElement) el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
const leave = () => act(() => (document.activeElement as HTMLElement).blur());
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** Which steps can be used, as a shopper finds them. */
function steps(): string {
  return ["name", "address", "extras"]
    .filter((step) => {
      const stage = find(`[data-stage="${step}"]`);
      const drawn = stage.getAttribute("data-open") === "true" || stage.hasAttribute("data-early-open");
      expect(stage.firstElementChild?.hasAttribute("inert"), `${step} inert`).toBe(!drawn);
      return drawn;
    })
    .join(" ");
}

beforeAll(() => {
  // Exactly what the page runs, once: nothing else is in scope.
  new Function(earlyFormScript() + earlyStepsScript())();
  record = window.__earlyForm;
});
beforeEach(() => {
  window.__earlyForm = record;
  if (record) record.taps = {};
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  sessionStorage.clear();
  localStorage.clear();
  useCart.setState({ items: [] });
  broken.mockClear();
  document.body.innerHTML = "";
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Move = () => unknown;
const SHOPPERS: Record<string, { governorate?: GovernorateCode; moves: Move[] }> = {
  "fills it in from top to bottom": {
    moves: [
      () => write("phone", "0770 12"),
      () => write("phone", "0770 123 4567"),
      () => write("name", "ع"),
      () => wait(NAME_SETTLE_MS),
      () => write("name", "علي"),
      () => wait(NAME_SETTLE_MS - 100),
      () => wait(200),
      () => write("governorate", "BG"),
      () => write("address", "المنصور"),
      () => write("landmark", "قرب الجسر"),
      () => leave(),
    ],
  },
  "leaves the name instead of resting on it": {
    moves: [() => write("phone", "07801234567"), () => write("name", "نور"), () => leave()],
  },
  "takes things back": {
    moves: [
      () => write("phone", "07801234567"),
      () => write("phone", "0780 123 45"),
      () => write("phone", "07801234567"),
      () => write("name", "نور"),
      () => leave(),
      () => write("name", ""),
      () => leave(),
      () => write("phone", ""),
      () => leave(),
    ],
  },
  "types a number no operator has": { moves: [() => write("phone", "0760 123 4567"), () => leave()] },
  "types one digit too many": { moves: [() => write("phone", "07701234567"), () => write("phone", "0770 123 45678")] },
  "came back, so the governorate is filled in": {
    governorate: "BG",
    moves: [
      () => write("phone", "07701234567"),
      () => write("name", "علي"),
      () => leave(),
      () => write("address", "الكرادة"),
      () => write("address", ""),
      () => write("governorate", "BA"),
      () => leave(),
    ],
  },
};

describe("the same steps before and after the scripts", () => {
  for (const [name, { governorate, moves }] of Object.entries(SHOPPERS)) {
    it(`a shopper who ${name}`, async () => {
      const play = () => moves.map((move) => (move(), steps()));
      open(governorate);
      const early = play();
      expect(early.some((s) => s !== "") || name.includes("no operator")).toBe(true);

      window.__earlyForm = undefined;
      (document.activeElement as HTMLElement).blur();
      open(governorate);
      await wake(governorate);
      expect(play()).toEqual(early);
    });
  }

  it.each(["07701234567", "7701234567", "+9647701234567", "009640770 1234567", "9647", "٠٧٧٠١٢٣٤٥٦٧", "۰۷۸۰۱۲۳", "0750-123-4567", "077012345678", "abc", "0660"])(
    "groups and checks %s as phone.ts does",
    (typed) => {
      open();
      write("phone", typed);
      const digits = phoneDigits(typed);
      expect(field("phone").value).toBe(formatPhoneGroups(digits));
      expect(field("phone").closest("[data-floated]")?.hasAttribute("data-early-complete")).toBe(
        digits.length === 11 && phoneIssue(digits, true) === null,
      );
    },
  );

  it("does not move the caret of a shopper correcting the middle", () => {
    open();
    const phone = field("phone") as HTMLInputElement;
    phone.focus();
    phone.value = "0770123";
    phone.setSelectionRange(3, 3);
    phone.dispatchEvent(new Event("input", { bubbles: true }));
    expect([phone.value, phone.selectionStart]).toEqual(["0770123", 3]);
  });
});

const marks = () => [...host.querySelectorAll("*")].flatMap((el) => el.getAttributeNames().filter((a) => /^data-early-(open|floated|complete|tapped|submit)$/.test(a)));

describe("handing an early form over", () => {
  it("keeps the steps, the text and the shopper's place, and the page the server sent", async () => {
    open();
    write("phone", "07701234567");
    write("name", "علي");
    wait(NAME_SETTLE_MS);
    expect(steps()).toBe("name address");
    expect(marks()).toContain("data-early-open");
    const input = field("name");
    await wake();
    expect(broken).not.toHaveBeenCalled();
    expect(steps()).toBe("name address");
    expect(marks()).toEqual([]);
    expect(field("name")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect([field("phone").value, input.value]).toEqual(["0770 123 4567", "علي"]);
    expect(input.closest("[data-floated]")?.getAttribute("data-floated")).toBe("true");
    // The form's own state has it: the next edit goes on from there.
    write("phone", "0770 123 456");
    write("name", "");
    leave();
    expect(steps()).toBe("");
  });

  it("keeps a step open that only the shopper's place in it holds", async () => {
    open("BG");
    write("phone", "07701234567");
    write("address", "x");
    write("address", "");
    expect(steps()).toBe("name address");
    await wake("BG");
    expect(document.activeElement).toBe(field("address"));
    expect(steps()).toBe("name address");
  });

  it("opens the quantity at once, and the cart gets what was chosen there", async () => {
    open();
    const tag = find<HTMLButtonElement>('button[aria-controls$="-qty-panel"]');
    const room = find("[data-layer='qty'] > [data-early-room]");
    const more = find<HTMLButtonElement>('button[aria-label="زيادة الكمية"]');
    expect(room.firstElementChild?.hasAttribute("inert")).toBe(true);
    tag.click();
    expect(room.hasAttribute("data-early-open")).toBe(true);
    expect(room.firstElementChild?.hasAttribute("inert")).toBe(false);
    more.click();
    more.click();
    find<HTMLButtonElement>("[data-cart-add]").click();
    await wake();
    expect(broken).not.toHaveBeenCalled();
    expect(marks()).toEqual([]);
    expect(room.getAttribute("data-open")).toBe("true");
    expect(room.firstElementChild?.hasAttribute("inert")).toBe(false);
    expect(tag.getAttribute("aria-expanded")).toBe("true");
    expect(find("[data-layer='qty'] output").textContent).toBe("3");
    expect(useCart.getState().items.map((item) => item.quantity)).toEqual([3]);
  });

  it("closes the quantity again when it was tapped twice", async () => {
    open();
    const tag = find<HTMLButtonElement>('button[aria-controls$="-qty-panel"]');
    const room = find("[data-layer='qty'] > [data-early-room]");
    tag.click();
    tag.click();
    expect(room.hasAttribute("data-early-open")).toBe(false);
    await wake();
    expect(room.getAttribute("data-open")).toBe("false");
    expect(room.firstElementChild?.hasAttribute("inert")).toBe(true);
  });

  it("opens the quantity once when the tap itself wakes the form", async () => {
    open();
    await act(async () => {
      root = hydrateRoot(host, <Page />, { onRecoverableError: broken });
      find<HTMLButtonElement>('button[aria-controls$="-qty-panel"]').click();
    });
    expect(find("[data-layer='qty'] > [data-early-room]").getAttribute("data-open")).toBe("true");
    expect(marks()).toEqual([]);
  });

  it("does nothing for a shopper who waited, and nothing more once the form is alive", async () => {
    open();
    const before = host.innerHTML;
    await wake();
    expect(marks()).toEqual([]);
    expect(steps()).toBe("");
    write("phone", "07701234567");
    find<HTMLButtonElement>('button[aria-controls$="-qty-panel"]').click();
    expect(marks()).toEqual([]);
    expect(before).toContain("data-early-form");
  });
});
