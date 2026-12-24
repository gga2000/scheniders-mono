// @vitest-environment jsdom
import { act, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrderBar } from "./order-bar.client";

let see: (visible: boolean) => void;
const onSubmit = vi.fn();

function Page({ delivery = "unknown" }: { delivery?: "free" | "included" | "unknown" }) {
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
        label="ثبّت طلبي"
        busyLabel="..."
        busy={false}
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
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        see = (isIntersecting) => cb([{ isIntersecting }]);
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

  it("counts the needed fields as they are filled", async () => {
    expect(bar().textContent).toContain("باقي خانتين");
    await type("name", "زينب");
    expect(bar().textContent).toContain("باقي خانة وحدة");
    expect(document.querySelector<HTMLElement>("[data-order-bar-progress]")!.style.transform).toBe("scaleX(0.5)");
  });

  it("never lets the total pass for the whole price before delivery is known", () => {
    expect(bar().textContent).toContain("73,500");
    expect(bar().textContent).toContain("وفوكاه التوصيل");
  });

  it("sends the page's own form", () => {
    expect(bar().querySelector("button")!.form?.id).toBe("f");
  });
});
