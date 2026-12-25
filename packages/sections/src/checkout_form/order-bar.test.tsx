// @vitest-environment jsdom
import { act, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderPress } from "../helpers/order-press";
import { OrderBar } from "./order-bar.client";

let see: (...visible: boolean[]) => void;
let margin: string | undefined;
const onSubmit = vi.fn();

function Page({
  delivery = "unknown",
  deliveryTime = "none",
  press = null,
}: {
  delivery?: "free" | "included" | "unknown";
  deliveryTime?: "none" | "missing" | "picked";
  press?: OrderPress | null;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const own = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  return (
    <>
      <form
        id="f"
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        <input name="name" required value={name} onChange={(e) => setName(e.target.value)} />
        <input name="phone" required defaultValue="" />
        <input name="note" defaultValue="" />
        <div ref={own} />
      </form>
      <OrderBar
        formId="f"
        formRef={formRef}
        ownButtonRef={own}
        items={[{ product_id: "p", name: "خير فيوجن", price: 36_750, base_price: 36_750, quantity: 2, image_url: null } as never]}
        total={73_500}
        delivery={delivery}
        deliveryTime={deliveryTime}
        label="ثبّت طلبي"
        press={press}
        soft
        locale="ar"
      />
    </>
  );
}

const bar = () => document.querySelector<HTMLElement>("[data-order-bar]")!;
async function type(name: string, value: string) {
  const field = document.querySelector<HTMLInputElement>(`[name=${name}]`)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  onSubmit.mockClear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void, options?: { rootMargin?: string }) {
        see = (...seen) => cb(seen.map((isIntersecting) => ({ isIntersecting })));
        margin = options?.rootMargin;
      }
      observe() {}
      disconnect() {}
    },
  );
  document.body.innerHTML = "<main></main>";
  await act(async () => createRoot(document.querySelector("main")!).render(<Page />));
});

describe("OrderBar", () => {
  it("shows only while the form's own button is off screen", async () => {
    expect(bar().dataset.orderBar).toBe("hidden");
    await act(async () => see(false));
    expect(bar().dataset.orderBar).toBe("shown");
    await act(async () => see(true));
    expect(bar().dataset.orderBar).toBe("hidden");
  });

  it("goes by the last report when a slow phone hands over several at once", async () => {
    await act(async () => see(false, true));
    expect(bar().dataset.orderBar).toBe("hidden");
    await act(async () => see(true, false));
    expect(bar().dataset.orderBar).toBe("shown");
  });

  it("does not call the form's button seen while it is under the header", async () => {
    const header = document.body.appendChild(document.createElement("header"));
    header.dataset.sectionType = "site_header";
    Object.defineProperty(header, "offsetHeight", { value: 64 });
    const root = createRoot(document.querySelector("main")!.appendChild(document.createElement("div")));
    await act(async () => root.render(<Page />));
    expect(margin).toBe("-64px 0px 0px 0px");
    await act(async () => root.unmount());
  });

  it("counts the needed fields as they are filled", async () => {
    expect(bar().textContent).toContain("باقي خانتين");
    await type("name", "زينب");
    expect(bar().textContent).toContain("باقي خانة وحدة");
    expect(document.querySelector<HTMLElement>("[data-order-bar-progress]")!.style.transform).toBe("scaleX(0.5)");
  });

  it("counts a delivery time that still has to be picked", async () => {
    const root = createRoot(document.querySelector("main")!.appendChild(document.createElement("div")));
    await act(async () => root.render(<Page deliveryTime="missing" />));
    const last = () => [...document.querySelectorAll<HTMLElement>("[data-order-bar]")].at(-1)!;
    expect(last().textContent).toContain("باقي 3 خانات");
    await act(async () => root.render(<Page deliveryTime="picked" />));
    expect(last().textContent).toContain("باقي خانتين");
    await act(async () => root.unmount());
  });

  it("never lets the total pass for the whole price before delivery is known", () => {
    expect(bar().textContent).toContain("73,500");
    expect(bar().textContent).toContain("بدون التوصيل");
  });

  it("sends the page's own form", () => {
    expect(bar().querySelector("button")!.form?.id).toBe("f");
  });

  it("answers like the form's own button, from the tap to the order's number", async () => {
    const root = createRoot(document.querySelector("main")!.appendChild(document.createElement("div")));
    const button = () => [...document.querySelectorAll<HTMLElement>("[data-order-bar] button")].at(-1)!;
    const heard = () => button().querySelector(".bk-press-line:not([aria-hidden])")!.textContent;
    await act(async () => root.render(<Page press={{ stage: "sending", says: "دا نأكد طلبك…" }} />));
    expect(heard()).toBe("دا نأكد طلبك…");
    expect(button().getAttribute("aria-busy")).toBe("true");
    await act(async () =>
      root.render(<Page press={{ stage: "placed", says: "طلبك وصلنا!", number: { label: "رقم الطلب", value: "4261225012" } }} />),
    );
    expect(heard()).toContain("طلبك وصلنا!4261225012");
    expect(button().getAttribute("aria-busy")).toBeNull();
    expect(button().getAttribute("aria-disabled")).toBe("true");
    await act(async () => root.unmount());
  });
});
