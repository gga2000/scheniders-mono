import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "../../_types";
import { t8Looks } from "./index";

const LOOKS = Object.keys(t8Looks.grids ?? {});

function shelfPage(look: string, category: object, locale = "ar"): string {
  const Head = t8Looks.grids?.[look]?.CategoryHead;
  if (!Head) throw new Error(`${look} draws no shelf title`);
  return renderToStaticMarkup(<Head ctx={{ category, runtime: { locale } } as unknown as SectionRenderContext} count={3} />);
}

/** The title's size on a phone 390 px wide, in px. */
function onPhone(html: string): number {
  const css = /--phone:([^;]*);/.exec(html)?.[1] ?? "";
  const sums = css.replace(/100vw/g, "390").replace(/([\d.]+)rem/g, (_, n) => String(Number(n) * 16)).replace(/calc/g, "").replace(/\b(min|max)\(/g, "Math.$1(");
  return Number(new Function(`return ${sums}`)());
}

describe("a shelf's own page", () => {
  it.each(LOOKS)("%s opens with the shelf's name in its big letters, and the shop's line about it", (look) => {
    const html = shelfPage(look, { id: "c", slug: "c", name: "كفرات", name_ar: "كفرات", name_en: "Covers", description: "لكل موبايل" });
    expect(html).toMatch(/<h1[^>]*font-bk-display[^>]*>كفرات<\/h1>/);
    expect(html).toContain("لكل موبايل");
    expect(shelfPage(look, { id: "c", slug: "c", name: "كفرات", name_ar: "كفرات", name_en: "Covers" }, "en")).toContain(">Covers</h1>");
  });

  it.each(LOOKS)("%s sets a long name smaller, so the products still start on the first screen", (look) => {
    const short = onPhone(shelfPage(look, { id: "c", slug: "c", name: "كفرات" }));
    const long = onPhone(shelfPage(look, { id: "c", slug: "c", name: "كفرات وإكسسوارات ايفون 15 برو ماكس الأصلية" }));
    expect(short).toBeGreaterThan(48);
    expect(long).toBeLessThan(44);
    expect(long).toBeGreaterThan(28);
  });
});
