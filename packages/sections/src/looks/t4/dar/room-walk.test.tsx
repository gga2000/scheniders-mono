import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LocaleCode } from "@scheniders/shared";
import type { SectionRenderContext } from "../../../_types";
import { StoreBaseProvider } from "../../../helpers/store-context";
import room_walk from "./room-walk";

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
