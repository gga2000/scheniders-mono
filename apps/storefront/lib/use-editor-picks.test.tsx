// @vitest-environment jsdom
// The editor's canvas opened with what the store's own page loads; a product
// the merchant picks after that is asked for once and joins it.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SectionInstance } from "@scheniders/shared";
import type { Product } from "@scheniders/sections";
import { useEditorPicks } from "./use-editor-picks";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const product = (id: string) => ({ id, slug: `s-${id}`, name: id, price: 1 }) as Product;
const loaded = [product("p1")];
const board = (...product_ids: string[]): SectionInstance[] => [{ id: "b", type: "pegboard_hero", enabled: true, base: { product_ids } }];
const keysOf = (url: string) => new URL(url, "http://x").searchParams.getAll("key");

const fetched = vi.fn();
let host: HTMLElement;
let root: Root;

function Canvas({ sections }: { sections: SectionInstance[] }) {
  return useEditorPicks({ url: "/api/preview-products?tenant=shop&token=t", loaded, sections }).map((p) => <p key={p.id}>{p.id}</p>);
}
const picks = () => [...host.children].map((p) => p.textContent);
/** The page as the editor sends it, and what it asks for answered. */
const show = (sections: SectionInstance[]) => act(async () => root.render(<Canvas sections={sections} />));

beforeEach(() => {
  fetched.mockReset();
  fetched.mockImplementation(async (url: string) => Response.json({ products: keysOf(url).filter((key) => key !== "gone").map(product) }));
  vi.stubGlobal("fetch", fetched);
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("asks for nothing while every pick is on the page", async () => {
  await show(board("p1"));
  expect(picks()).toEqual([]);
  expect(fetched).not.toHaveBeenCalled();
});

it("brings a new pick, and asks for each product once", async () => {
  await show(board("p1"));
  await show(board("p1", "p30"));
  expect(picks()).toEqual(["p30"]);
  await show(board("p30", "gone", "p1"));
  await show(board("p30", "gone", "p31"));
  expect(picks()).toEqual(["p30", "p31"]);
  expect(fetched.mock.calls.map(([url]) => keysOf(url))).toEqual([["p30"], ["gone"], ["p31"]]);
});

it("asks again after a read that failed", async () => {
  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  fetched.mockResolvedValueOnce(new Response("", { status: 500 }));
  await show(board("p30"));
  expect(picks()).toEqual([]);
  expect(said).toHaveBeenCalledOnce();
  await show(board("p30", "p31"));
  expect(picks()).toEqual(["p30", "p31"]);
  said.mockRestore();
});
