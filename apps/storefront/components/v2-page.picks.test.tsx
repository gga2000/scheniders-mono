// Every page of the store hands its sections the products picked on it by
// hand, also a page that loads no products of its own.

import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type { PageConfig, RuntimeContext, StoreConfigV2 } from "@scheniders/shared";

const loadPickedProducts = vi.fn(async (..._args: unknown[]) => [{ id: "p30" }]);
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/lib/finding", () => ({ findingFor: async () => undefined }));
vi.mock("@/lib/page-data", () => ({ menuCovers: async () => undefined, loadPickedProducts: (...args: unknown[]) => loadPickedProducts(...args) }));

const { RenderPage } = await import("@scheniders/sections");
const { ClipPlayerLoader } = await import("@scheniders/sections/helpers/clip-player-loader");
const { V2Page } = await import("./v2-page");

type Drawn = ReactElement<{ children?: ReactNode; renderCtx: { picked_products: { id: string }[] } }>;
function find(node: ReactNode, type: unknown): Drawn | undefined {
  if (Array.isArray(node)) return node.map((child) => find(child, type)).find(Boolean);
  if (!isValidElement<Drawn["props"]>(node)) return undefined;
  return node.type === type ? node : find(node.props.children, type);
}

const sections = [{ id: "b", type: "pegboard_hero", enabled: true, base: { product_ids: ["p30"] } }];
const about = (over: object = {}) =>
  V2Page({
    v2: {} as StoreConfigV2,
    page: { page_id: "about", sections } as PageConfig,
    runtime: { page_id: "about", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date() } as RuntimeContext,
    renderCtx: { tenant: { id: "t1" }, products: [], categories: [], ...over } as never,
  });

beforeEach(() => {
  loadPickedProducts.mockClear();
});

it("reads what the page picks and draws it", async () => {
  expect(find(await about(), RenderPage)?.props.renderCtx.picked_products).toEqual([{ id: "p30" }]);
  expect(loadPickedProducts).toHaveBeenCalledWith("t1", sections, [], undefined, expect.objectContaining({ categories: [] }));
});

it("does not read twice for a page that already has them", async () => {
  expect(find(await about({ picked_products: [{ id: "p31" }] }), RenderPage)?.props.renderCtx.picked_products).toEqual([{ id: "p31" }]);
  expect(loadPickedProducts).not.toHaveBeenCalled();
});

it("brings the clip player for a picked product with a clip", async () => {
  expect(find(await about(), ClipPlayerLoader)).toBeUndefined();
  expect(find(await about({ picked_products: [{ id: "p31", clip: { url: "/c.mp4" } }] }), ClipPlayerLoader)).toBeDefined();
});
