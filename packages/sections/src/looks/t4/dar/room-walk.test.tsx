import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { StoreBaseProvider } from "../../../helpers/store-context";
import { shopWith } from "../shell/test-shop";
import room_walk, { furnishRooms } from "./room-walk";

function sides(locale: LocaleCode): string[] {
  const ctx = { tenant: { id: "t1" }, runtime: { page_id: "home", locale }, products: [], categories: [] };
  const html = renderToStaticMarkup(
    <StoreBaseProvider base="">
      {createElement(room_walk.render, { props: room_walk.defaultProps, ctx: ctx as unknown as SectionRenderContext })}
    </StoreBaseProvider>,
  );
  return [...html.matchAll(/data-room="[^"]*"[^>]*data-side="(\w+)"/g)].map((m) => m[1] ?? "");
}

describe("the words in a room", () => {
  it("stand on the photo's empty side, which does not turn round with the language", () => {
    expect(sides("ar")).toEqual(["left", "right", "left"]);
    expect(sides("en")).toEqual(sides("ar"));
    expect(sides("ku")).toEqual(sides("ar"));
  });
});

describe("the pieces in a room", () => {
  const { rooms } = room_walk.defaultProps;
  const walk = (ctx: SectionRenderContext) => furnishRooms(rooms, ctx).map((room) => [room.href, ...room.pieces.map((p) => p.id)]);

  it("are those of its own category, and a room without any waits for them", () => {
    const shop = shopWith(["غرفة النوم", "مطبخ"], ["bedroom", "kitchen"]);
    expect(walk(shop)).toEqual([["/products"], ["/categories/bedroom", "p0"], ["/products"]]);
  });
  it("are the shop's first ones while it sorts nothing into the rooms", () => {
    const shop = shopWith(["تخفيضات", "جديد", "مطبخ"]);
    expect(walk(shop)).toEqual([["/products", "p0", "p1"], ["/products", "p2"], ["/products"]]);
  });
});
