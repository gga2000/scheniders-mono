// The looks (looks/): a `look_id` hands the header, the footer and the
// product grid to a store template's own drawing, and dresses the pages an
// order goes through. A store must never lose one of them because its look
// is unknown to this deploy.

import { describe, expect, it } from "vitest";
import { getSection } from "./index";
import { lookFooter, lookGrid, lookHeader, lookOrders } from "./looks";

describe("looks", () => {
  it("an unknown look, or none, leaves the section to draw itself", () => {
    for (const find of [lookGrid, lookHeader, lookFooter, lookOrders]) {
      expect(find(undefined)).toBeNull();
      expect(find("no_such_look")).toBeNull();
      expect(find("toString")).toBeNull();
    }
  });

  it("the sections keep a look id, and a broken one never drops the section", () => {
    const orders = ["cart_line_items", "cart_summary", "checkout_form", "checkout_order_summary", "order_confirmation"];
    for (const type of ["site_header", "site_footer", "product_grid", ...orders]) {
      const def = getSection(type)!;
      const base = def.defaultProps as Record<string, unknown>;
      expect(def.schema.parse({ ...base, look_id: "t1_x" }), type).toMatchObject({ look_id: "t1_x" });
      const broken = def.schema.safeParse({ ...base, look_id: 7 });
      expect(broken.success, type).toBe(true);
      expect((broken.data as Record<string, unknown>).look_id, type).toBeUndefined();
    }
  });
});
