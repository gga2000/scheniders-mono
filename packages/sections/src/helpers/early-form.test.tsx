// @vitest-environment jsdom
import { Activity, act, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
        <option value="KRB">Karbala</option>
      </select>
      <button type="submit">order</button>
    </form>
  );
}

function field(selector: string) {
  const found = document.querySelector<HTMLInputElement | HTMLSelectElement>(selector);
  if (!found) throw new Error(selector);
  return found;
}
function type(selector: string, value: string) {
  field(selector).value = value;
  field(selector).dispatchEvent(new Event("input", { bubbles: true }));
}
const tapOrder = () => document.querySelector<HTMLButtonElement>("button")?.click();

/** `touch` runs as the browser's next step after the page wakes, before React's own next one. */
function Waking({ touch, children }: { touch: () => void; children: ReactNode }) {
  useLayoutEffect(() => queueMicrotask(touch), [touch]);
  return children;
}

let host: HTMLDivElement;
async function wake(node: ReactNode) {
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

  describe("in the moment the form wakes", () => {
    // act() would run React's next steps itself and leave no moment between them.
    beforeEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false));
    afterEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));

    async function wakeAnd(touch: () => void) {
      await new Promise<void>((done) => {
        hydrateRoot(
          host,
          <Waking
            touch={() => {
              touch();
              done();
            }}
          >
            <Form />
          </Waking>,
        );
      });
    }

    it("keeps a second pick", async () => {
      host.innerHTML = renderToString(<Form />);
      type("select", "BGD");
      await wakeAnd(() => fireEvent.change(field("select"), { target: { value: "KRB" } }));
      await vi.waitFor(() => expect(onStart).toHaveBeenCalled());
      tapOrder();
      expect(onOrder.mock.calls).toEqual([[{ name: "", city: "KRB" }]]);
    });

    it("keeps the letters typed on", async () => {
      host.innerHTML = renderToString(<Form />);
      type("input", "Al");
      await wakeAnd(() => fireEvent.change(field("input"), { target: { value: "Ali" } }));
      await vi.waitFor(() => expect(onStart).toHaveBeenCalled());
      tapOrder();
      expect(onOrder.mock.calls).toEqual([[{ name: "Ali", city: "" }]]);
    });

    it("sends an order with what was typed before", async () => {
      host.innerHTML = renderToString(<Form />);
      type("input", "Ali");
      await wakeAnd(tapOrder);
      expect(onOrder.mock.calls).toEqual([[{ name: "Ali", city: "" }]]);
    });
  });

  it("hands over once, also when the page is put aside and shown again", async () => {
    const Page = ({ shown }: { shown: boolean }) => (
      <Activity mode={shown ? "visible" : "hidden"}>
        <Form />
      </Activity>
    );
    host.innerHTML = renderToString(<Page shown />);
    type("input", "Ali");
    tapOrder();
    let root: Root | undefined;
    await act(async () => {
      root = hydrateRoot(host, <Page shown />);
    });
    expect(onOrder.mock.calls).toEqual([[{ name: "Ali", city: "" }]]);

    await act(async () => fireEvent.change(field("input"), { target: { value: "Noor" } }));
    await act(async () => root?.render(<Page shown={false} />));
    await act(async () => root?.render(<Page shown />));
    expect(onOrder).toHaveBeenCalledTimes(1);
    await act(async () => tapOrder());
    expect(onOrder.mock.calls[1]).toEqual([{ name: "Noor", city: "" }]);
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
    const typing = document.querySelector<HTMLInputElement>("input");
    typing?.focus();
    typing?.setSelectionRange(3, 3);
    // Any write ends the word a phone keyboard is composing, and the next letter doubles it.
    const writes = vi.spyOn(HTMLInputElement.prototype, "value", "set");
    await wake(<Form />);
    expect(writes.mock.contexts).not.toContain(typing);
    writes.mockRestore();
    expect(typing?.selectionStart).toBe(3);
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
