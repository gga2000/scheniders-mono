// @vitest-environment jsdom
// =====================================================================
// A description written with headings, lists and bold words
// =====================================================================
// Every product page draws it in its own type (helpers/rich-text). A plain
// description keeps the single paragraph it always was.
// =====================================================================

import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { readRichText, richTextToPlain } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import pdp_direct_order from "./pdp_direct_order";
import pdp_info_tabs from "./pdp_info_tabs";
import { EXPRESS_IRAQ_DRAFT_PDP_PROPS, plainProduct, productCtx } from "./_pdp-fixtures";

const WRITTEN = "<h2>شنو بيه</h2><ul><li><p><strong>عود</strong> طبيعي</p></li><li><p>عنبر</p></li></ul><p>سطر</p>";
const shaped = productCtx({ ...plainProduct, description: richTextToPlain(WRITTEN), description_rich: readRichText(WRITTEN) });
const plain = productCtx({ ...plainProduct, description: "عود طبيعي\nوعنبر" });

const draw = (section: ReactElement) => render(<StoreBaseProvider base="/s/fixture-store">{section}</StoreBaseProvider>).container;

const PAGES = {
  "the order form": (ctx: typeof shaped) => <pdp_direct_order.render props={{ ...pdp_direct_order.defaultProps, show_description: true }} ctx={ctx} />,
  "the express order form": (ctx: typeof shaped) => <pdp_direct_order.render props={{ ...EXPRESS_IRAQ_DRAFT_PDP_PROPS, show_description: true }} ctx={ctx} />,
  "the info tabs": (ctx: typeof shaped) => <pdp_info_tabs.render props={pdp_info_tabs.defaultProps} ctx={ctx} />,
};

afterEach(cleanup);

describe.each(Object.entries(PAGES))("%s", (_name, page) => {
  it("draws the heading, the list and the bold words", () => {
    const store = draw(page(shaped));
    const list = [...store.querySelectorAll("ul")].find((ul) => ul.textContent?.includes("عنبر"));
    expect([...(list?.querySelectorAll("li") ?? [])].map((li) => li.textContent)).toEqual(["عود طبيعي", "عنبر"]);
    expect(list?.querySelector("strong")?.textContent).toBe("عود");
    expect([...store.querySelectorAll("h3")].map((h) => h.textContent)).toContain("شنو بيه");
  });

  it("keeps a plain description as one paragraph", () => {
    const store = draw(page(plain));
    const paragraph = [...store.querySelectorAll("p")].find((p) => p.textContent?.includes("وعنبر"));
    expect(paragraph?.textContent).toContain("عود طبيعي");
  });
});
