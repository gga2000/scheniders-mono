// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useCart } from "./helpers/cart-store";
import { earlyFormScript } from "./helpers/early-form";
import { SeenLatelyClient } from "./seen_lately.client";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

it("clears the shelf when the button was tapped before the page's scripts ran", async () => {
  new Function(earlyFormScript())();
  document.cookie = "fm_seen=p1; path=/";
  const shelf = (
    <SeenLatelyClient title="شفتها قبل شوية" clear="امسح" clearLabel="امسح المنتجات اللي شفتها" cookie="fm_seen" locale="ar">
      <p>عطر الورد</p>
    </SeenLatelyClient>
  );
  const page = document.body.appendChild(document.createElement("div"));
  page.innerHTML = renderToString(shelf);

  page.querySelector("button")?.click();
  expect(page.textContent).toContain("عطر الورد");
  await act(async () => {
    hydrateRoot(page, shelf);
  });
  await act(async () => {
    await useCart.persist.rehydrate();
  });

  expect(page.textContent).toBe("");
  expect(document.cookie).not.toContain("fm_seen=p1");
});
