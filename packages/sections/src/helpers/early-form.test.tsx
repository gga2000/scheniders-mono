// @vitest-environment jsdom
import { act, useEffect, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { earlyFormScript } from "./early-form";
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
    host.innerHTML = '<form><input name="left"></form><form action="/search"><input name="q"></form>';
    type('input[name="q"]', "musk");
    type('input[name="left"]', "Ali");
    expect(window.__earlyForm?.fields.map((field) => field.name)).toEqual(["left"]);

    host.innerHTML = '<form><input name="here"></form>';
    type('input[name="here"]', "Noor");
    expect(window.__earlyForm?.fields.map((field) => field.name)).toEqual(["here"]);
  });
});
