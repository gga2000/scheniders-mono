// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { earlyFormScript } from "../../../helpers/early-form";
import { BasketListClient } from "./basket-list.client";
import type { ListItem } from "./match-list";

const milk: ListItem = {
  id: "milk",
  name: "حليب 1 لتر",
  words: "حليب 1 لتر",
  price: 1750,
  compareAt: null,
  image: null,
  href: "/",
  left: 9,
  byVariant: false,
};
const list = (
  <BasketListClient heading="قائمتك" placeholder="اكتب شتحتاج" photo="" widePhoto="" items={[milk]} tries={[]} locale="ar" />
);

let root: Root | undefined;
beforeAll(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // What the store's page runs in <head>.
  new Function(earlyFormScript())();
});
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = "";
});

describe("the shopping list on the opening photo", () => {
  it("keeps what was written before the page's scripts were ready", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    host.innerHTML = renderToString(list);
    const field = host.querySelector("input");
    if (!field) throw new Error("no field");
    field.value = "حليب";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    host.querySelector<HTMLButtonElement>("form button")?.click();
    expect(host.querySelectorAll("li")).toHaveLength(0);

    await act(async () => {
      root = hydrateRoot(host, list);
    });
    expect([...host.querySelectorAll("li")].map((line) => line.textContent)).toEqual([expect.stringContaining(milk.name)]);
    expect(field.value).toBe("");
  });
});
