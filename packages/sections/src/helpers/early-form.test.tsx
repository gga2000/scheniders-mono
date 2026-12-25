// @vitest-environment jsdom
import { act, useEffect, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EARLY_FORM, EARLY_TAP_ATTR, earlyFormScript } from "./early-form";
import { useEarlyFormInput } from "./use-early-form-input";

const onOrder = vi.fn();
const onStart = vi.fn();

function Form({ draftName }: { draftName?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  useEffect(() => {
    if (draftName) setName(draftName);
  }, [draftName]);
  useEarlyFormInput(ref);
  return (
    <form
      ref={ref}
      {...EARLY_FORM}
      onFocus={onStart}
      onSubmit={(e) => {
        e.preventDefault();
        onOrder({ name, city });
      }}
    >
      <input name="name" value={name} onChange={(e) => setName(e.target.value)} />
      <select name="city" value={city} onChange={(e) => setCity(e.target.value)}>
        <option value="" />
        <option value="BGD">Baghdad</option>
      </select>
      <button type="submit">order</button>
    </form>
  );
}

function type(selector: string, value: string) {
  const field = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector);
  if (!field) throw new Error(selector);
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
}
const tapOrder = () => document.querySelector<HTMLButtonElement>("button")?.click();

let host: HTMLDivElement;
async function wake(node: React.ReactNode) {
  await act(async () => {
    hydrateRoot(host, node);
  });
}

beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Exactly what the page runs: nothing else is in scope.
  new Function(earlyFormScript())();
});
beforeEach(() => {
  onOrder.mockClear();
  onStart.mockClear();
  document.body.innerHTML = "";
  host = document.body.appendChild(document.createElement("div"));
});

describe("input before the page's scripts run", () => {
  it("keeps the typed fields and sends the waiting order once, with them", async () => {
    host.innerHTML = renderToString(<Form />);
    type("input", "Ali");
    type("select", "BGD");
    tapOrder();
    tapOrder();
    expect(document.querySelector("form")?.hasAttribute("data-early-submit")).toBe(true);
    await wake(<Form />);
    expect(onOrder.mock.calls).toEqual([[{ name: "Ali", city: "BGD" }]]);
    expect(onStart).toHaveBeenCalled();
    expect(document.querySelector("form")?.hasAttribute("data-early-submit")).toBe(false);
  });

  it("orders once when the tap itself wakes the form and React handles it", async () => {
    host.innerHTML = renderToString(<Form />);
    await act(async () => {
      hydrateRoot(host, <Form />);
      tapOrder();
    });
    expect(onOrder).toHaveBeenCalledTimes(1);
  });

  it("does not order when the shopper only typed", async () => {
    host.innerHTML = renderToString(<Form />);
    type("input", "Ali");
    await wake(<Form />);
    expect(onOrder).not.toHaveBeenCalled();
    await act(async () => tapOrder());
    expect(onOrder.mock.calls).toEqual([[{ name: "Ali", city: "" }]]);
  });

  it("lets fresh typing win over a restored draft", async () => {
    host.innerHTML = renderToString(<Form />);
    type("input", "Ali");
    await wake(<Form draftName="Old" />);
    await act(async () => tapOrder());
    expect(onOrder.mock.calls[0]?.[0].name).toBe("Ali");
  });

  it("does not touch the field a shopper is typing in", async () => {
    host.innerHTML = renderToString(<Form />);
    type("input", "Ali Hasan");
    const field = document.querySelector<HTMLInputElement>("input");
    field?.focus();
    field?.setSelectionRange(3, 3);
    // Any write ends the word a phone keyboard is composing, and the next letter doubles it.
    const writes = vi.spyOn(HTMLInputElement.prototype, "value", "set");
    await wake(<Form />);
    expect(writes.mock.contexts).not.toContain(field);
    writes.mockRestore();
    expect(field?.selectionStart).toBe(3);
    await act(async () => tapOrder());
    expect(onOrder.mock.calls[0]?.[0].name).toBe("Ali Hasan");
  });

  it("does nothing for a shopper who waited", async () => {
    host.innerHTML = renderToString(<Form />);
    await wake(<Form />);
    expect(onStart).not.toHaveBeenCalled();
    await act(async () => tapOrder());
    expect(onOrder).toHaveBeenCalledTimes(1);
  });

  it("stops the reload, but leaves a form with its own action alone", () => {
    host.innerHTML = '<form id="a"></form><form id="b" action="/search"></form>';
    const submit = (id: string) => {
      const event = new Event("submit", { bubbles: true, cancelable: true });
      document.getElementById(id)?.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(submit("a")).toBe(true);
    expect(submit("b")).toBe(false);
  });

  it("lets go of what was typed on a page the shopper has left", () => {
    host.innerHTML = '<form data-early-form><input name="left"></form><form action="/search"><input name="q"></form>';
    type('input[name="q"]', "musk");
    type('input[name="left"]', "Ali");
    expect(window.__earlyForm?.fields.map((field) => field.name)).toEqual(["left"]);

    host.innerHTML = '<form data-early-form><input name="here"></form>';
    type('input[name="here"]', "Noor");
    expect(window.__earlyForm?.fields.map((field) => field.name)).toEqual(["here"]);
  });

  it("does not dim a form that will never hear of it", () => {
    host.innerHTML = '<form><button type="button">open</button><button type="submit">send</button></form>';
    document.querySelectorAll("button").forEach((button) => button.click());
    expect(host.innerHTML).toBe('<form><button type="button">open</button><button type="submit">send</button></form>');
  });
});

const onCart = vi.fn();
const onLeave = vi.fn();

/** A form with a stepper, a fold, two offers and an "add to cart". */
function Buttons() {
  const ref = useRef<HTMLFormElement>(null);
  const [qty, setQty] = useState(1);
  const [open, setOpen] = useState(false);
  useEarlyFormInput(ref);
  return (
    <form
      ref={ref}
      {...EARLY_FORM}
      onSubmit={(e) => {
        e.preventDefault();
        onOrder({ qty, open });
      }}
    >
      <input name="phone" onFocus={() => onStart("phone")} onBlur={() => onLeave("phone")} />
      <input name="name" onFocus={() => onStart("name")} onBlur={() => onLeave("name")} />
      {[1, 5].map((n) => (
        <input key={n} type="radio" name="offer" value={n} checked={qty === n} onChange={() => setQty(n)} />
      ))}
      <button type="button" id="more" onClick={() => setQty(qty + 1)}>+</button>
      <button type="button" id="fold" onClick={() => setOpen((o) => !o)}>fold</button>
      <button type="button" id="cart" {...{ [EARLY_TAP_ATTR]: "cart" }} onClick={() => onCart(qty)}>cart</button>
      <button type="submit" id="order">order</button>
      <output>{`${qty} ${open ? "open" : "closed"}`}</output>
    </form>
  );
}
const press = (id: string) => document.getElementById(id)?.click();
const shown = () => document.querySelector("output")?.textContent;

describe("buttons tapped before the page's scripts run", () => {
  beforeEach(() => {
    onCart.mockClear();
    onLeave.mockClear();
    host.innerHTML = renderToString(<Buttons />);
  });

  it("makes every missed tap, each on what the one before left, and the order last", async () => {
    press("more");
    press("order");
    press("more");
    press("fold");
    expect(document.getElementById("more")?.hasAttribute("data-early-tapped")).toBe(true);
    await wake(<Buttons />);
    expect(shown()).toBe("3 open");
    expect(onOrder.mock.calls).toEqual([[{ qty: 3, open: true }]]);
    expect(document.querySelector("[data-early-tapped]")).toBeNull();
  });

  it("puts one tap in the cart, at the quantity chosen before it", async () => {
    press("cart");
    press("more");
    press("cart");
    press("cart");
    await wake(<Buttons />);
    expect(onCart.mock.calls).toEqual([[2]]);
  });

  it("leaves the tap that wakes the form to React", async () => {
    await act(async () => {
      hydrateRoot(host, <Buttons />);
      press("more");
    });
    expect(shown()).toBe("2 closed");
    await act(async () => press("more"));
    expect(shown()).toBe("3 closed");
  });

  it("keeps the offer that was picked", async () => {
    document.querySelector<HTMLInputElement>('input[value="5"]')?.click();
    await wake(<Buttons />);
    expect(shown()).toBe("5 closed");
    expect(document.querySelector<HTMLInputElement>('input[value="5"]')?.checked).toBe(true);
  });

  it("tells the fields which one was left and which one the shopper is in", async () => {
    type('input[name="phone"]', "0770");
    document.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    await wake(<Buttons />);
    expect(onLeave.mock.calls).toEqual([["phone"]]);
    expect(onStart).toHaveBeenLastCalledWith("name");
    expect(document.activeElement?.getAttribute("name")).toBe("name");
  });
});
