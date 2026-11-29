// @vitest-environment jsdom
// =====================================================================
// Client section context: the catalogue never crosses to the browser
// =====================================================================
// A server component's props to a client component are written into the
// page's HTML. Section renders that are client components get the client
// context (no product, category or article lists); the overlay header's
// drawer rows are worked out on the server instead.
// =====================================================================

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { ClientSectionContext, SectionRenderContext } from "./_types";
import { toClientContext, withClientContext } from "./helpers/client-context";
import { StoreBaseProvider } from "./helpers/store-context";
import site_header, { type Props as HeaderProps } from "./site_header";
import { SIGNATURE_HEADER_PROPS, productCtx, saleProduct } from "./_pdp-fixtures";
import type { Category, Product } from "./types";

afterEach(cleanup);

const men = {
  id: "men",
  name: "رجالي",
  slug: "men",
  display_order: 0,
  image_url: null,
  show_in_mobile_drawer: true,
} as Category;
const perfume = { ...saleProduct, id: "p-men", images: ["/men.jpg"], stock_quantity: 4 } as Product;

function fullCtx(): SectionRenderContext {
  return productCtx(saleProduct, {
    products: [perfume, saleProduct],
    categories: [men],
    category_product_ids: { men: [perfume.id] },
    articles: [],
    max_discount_percent: 36,
    public_stats: { completed_orders: 10, customers: 8, governorates_served: 5 },
  });
}

describe("toClientContext", () => {
  it("drops the catalogue lists and keeps what client sections read", () => {
    const ctx = fullCtx();
    const client = toClientContext(ctx);
    expect(Object.keys(client).sort()).toEqual(
      ["max_discount_percent", "product", "public_stats", "runtime", "tenant"].sort(),
    );
    expect(client.tenant).toBe(ctx.tenant);
    expect(client.product).toBe(saleProduct);
  });

  it("leaves unset optional fields absent", () => {
    const client = toClientContext(productCtx(undefined));
    expect(Object.keys(client).sort()).toEqual(["runtime", "tenant"]);
  });
});

describe("withClientContext", () => {
  it("hands the wrapped component the client context only", () => {
    let seen: ClientSectionContext | null = null;
    function Probe({ ctx }: { props: { n: number }; ctx: ClientSectionContext }) {
      seen = ctx;
      return null;
    }
    const Section = withClientContext(Probe);
    render(<Section props={{ n: 1 }} ctx={fullCtx()} />);
    expect(seen).not.toBeNull();
    expect(seen).not.toHaveProperty("products");
    expect(seen).not.toHaveProperty("categories");
    expect(seen).not.toHaveProperty("category_product_ids");
    expect(seen).not.toHaveProperty("articles");
  });
});

describe("site_header overlay drawer", () => {
  const OVERLAY: HeaderProps = { ...SIGNATURE_HEADER_PROPS, sticky: false, surface: "overlay" };

  it("still lists the catalogue's categories, read on the server", () => {
    const { container } = render(
      <StoreBaseProvider base="/s/fixture-store">
        <site_header.render props={OVERLAY} ctx={fullCtx()} />
      </StoreBaseProvider>,
    );
    const toggle = container.querySelector("button[aria-expanded]");
    if (!(toggle instanceof HTMLElement)) throw new Error("menu toggle not rendered");
    fireEvent.click(toggle);
    const row = container.querySelector("[data-drawer-category]");
    expect(row?.getAttribute("href")).toBe("/s/fixture-store/categories/men");
    expect(row?.textContent).toContain("رجالي");
  });
});

// ---------------------------------------------------------------------
// Guard: a section whose render is its client component must reach it
// through withClientContext. The three listed read the catalogue in the
// browser (live search, the finder quiz, bundle lines) and still take the
// full context.
// ---------------------------------------------------------------------
const READS_CATALOGUE_IN_BROWSER = new Set(["product_bundles", "product_finder", "search_results_grid"]);

describe("section definitions", () => {
  it("never pass the full context straight to a client component", () => {
    const dir = __dirname;
    const offenders: string[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".tsx") || file.includes(".test.") || file.includes(".client.")) continue;
      const src = readFileSync(join(dir, file), "utf8");
      if (!src.includes("registerSection(")) continue;
      const render = /\brender: ([A-Za-z]+),/.exec(src)?.[1];
      if (!render) continue;
      const fromClient = new RegExp(
        `import \\{[^}]*\\b${render}\\b[^}]*\\} from "\\./[a-z_]+\\.(client|lazy)"`,
      ).test(src);
      const type = file.replace(/\.tsx$/, "");
      if (fromClient && !READS_CATALOGUE_IN_BROWSER.has(type)) offenders.push(type);
    }
    expect(offenders).toEqual([]);
  });
});

// ---------------------------------------------------------------------
// Guard: server-side section files reach browser code through the
// `.lazy` module (next/dynamic), so a page downloads only the sections it
// shows. Header and footer are on every page and load with it.
// ---------------------------------------------------------------------
const ON_EVERY_PAGE = new Set(["site_header", "site_footer"]);

describe("section browser code", () => {
  it("is imported through its .lazy module", () => {
    const dir = __dirname;
    const offenders: string[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith(".tsx") || /\.(test|client|lazy)\./.test(file)) continue;
      const src = readFileSync(join(dir, file), "utf8");
      for (const m of src.matchAll(/^import \{[^}]*\} from "\.\/([a-z_]+)\.client";$/gm)) {
        if (!ON_EVERY_PAGE.has(m[1] ?? "")) offenders.push(`${file} -> ${m[1]}.client`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
