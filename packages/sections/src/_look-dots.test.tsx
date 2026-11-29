// @vitest-environment jsdom
// =====================================================================
// The look photo's dots sit on their pieces when the photo is cut
// =====================================================================
// A merchant places each dot by the photo's own left and top. The look
// card is 4:5; a photo of another shape is cut to fill it, so the dot
// waits (hidden) until the photo's size is known and then takes the place
// its point lands on after the cut.
// =====================================================================
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { ShopTheLookClient, type LookSpot } from "./shop_the_look.client";

afterEach(cleanup);

const spot = (id: string, x: number, y: number): LookSpot => ({ id, x, y, name: id, price: "10,000 د.ع", image: null, href: `/products/${id}` });

/** Lays every element out as a 400 × 500 box (jsdom has no layout). */
function withBox(run: () => Promise<void>) {
  const proto = HTMLElement.prototype;
  const saved = ["clientWidth", "clientHeight"].map((k) => [k, Object.getOwnPropertyDescriptor(proto, k)] as const);
  Object.defineProperty(proto, "clientWidth", { configurable: true, get: () => 400 });
  Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 500 });
  return run().finally(() => {
    for (const [k, d] of saved) if (d) Object.defineProperty(proto, k, d);
  });
}

describe("the look card's dots", () => {
  it("wait hidden, then sit where the cut photo puts their piece", () =>
    withBox(async () => {
      const { container } = render(
        <ShopTheLookClient image="/look.jpg" spots={[spot("a", 30, 50)]} heading="" hint="" total={null} locale="ar" />,
      );
      const dot = container.querySelector<HTMLElement>("[data-look-spot]");
      expect(dot?.className).toContain("opacity-0");
      expect(dot?.getAttribute("aria-hidden")).toBe("true");

      // A square photo in the 4:5 card: 50 px of its 500 cut from each side.
      const img = container.querySelector("img");
      if (!img) throw new Error("no photo");
      Object.defineProperty(img, "naturalWidth", { value: 1000 });
      Object.defineProperty(img, "naturalHeight", { value: 1000 });
      fireEvent.load(img);

      await waitFor(() => expect(dot?.className).not.toContain("opacity-0"));
      expect(dot?.style.left).toBe("25%");
      expect(dot?.style.top).toBe("50%");
      expect(dot?.hasAttribute("aria-hidden")).toBe(false);
    }));

  it("drops a dot the cut leaves out of the photo", () =>
    withBox(async () => {
      const { container } = render(
        <ShopTheLookClient
          image="/look.jpg"
          spots={[spot("a", 4, 50), spot("b", 30, 50), spot("c", 96, 50)]}
          heading=""
          hint=""
          total={null}
          locale="ar"
        />,
      );
      const img = container.querySelector("img");
      if (!img) throw new Error("no photo");
      // A wide photo: 1,000 px drawn, 400 shown.
      Object.defineProperty(img, "naturalWidth", { value: 2000 });
      Object.defineProperty(img, "naturalHeight", { value: 1000 });
      fireEvent.load(img);
      await waitFor(() => expect(container.querySelectorAll("[data-look-spot]")).toHaveLength(2));
    }));
});
