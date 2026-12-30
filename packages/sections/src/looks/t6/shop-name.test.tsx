import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LookHeaderState } from "../t3/chrome.client";
import { ShopName } from "./shop-name";

const draw = (wordmark: string) => renderToStaticMarkup(<ShopName h={{ wordmark, logoUrl: null, isHome: true, rtl: true, locale: "ar" } as unknown as LookHeaderState} />);
/** How much of the bar's room one letter gets. */
const share = (html: string) => 1 / Number(html.match(/var\(--room, 50vw\) \/ ([\d.]+)\)/)?.[1]);

describe("the shop's name in the bar", () => {
  it("is set smaller the longer it is", () => {
    expect(share(draw("هوا"))).toBeGreaterThan(share(draw("متجر أبو علي")));
    expect(share(draw("متجر أبو علي"))).toBeGreaterThan(share(draw("بايسكلات الكرادة للدراجات الهوائية")));
  });

  it("an Arabic name is cut at its end, an English one as it was", () => {
    expect(draw("بايسكلات الكرادة")).toContain("[&amp;&gt;span]:[direction:rtl]");
    expect(draw("Karrada Bikes")).not.toContain("[direction:rtl]");
  });

  it("a name in both languages ends after a whole word, never with letters out of its middle", () => {
    expect(draw("عالم الموبايل Baghdad")).toContain("max-h-[1lh]");
    expect(draw("عالم الموبايل Baghdad")).not.toContain("truncate");
  });
});
