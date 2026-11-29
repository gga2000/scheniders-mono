// =====================================================================
// image_gallery — opt-in `align: "reading"`
// =====================================================================
// The document is LTR in every locale, so a gallery only reads from the
// right in Arabic when it says so by class. With the field set, the
// heading, the first picture and the carousel arrows sit on the reader's
// side; without it the historical markup stays (the frozen baselines in
// _image-gallery-baseline-snapshot guard that half).
// =====================================================================

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { LocaleCode } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import image_gallery from "./image_gallery";
import { productCtx, productRuntime } from "./_pdp-fixtures";

const Gallery = image_gallery.render;

const IMAGES = ["a", "b", "c"].map((n) => ({ url: `https://cdn.example.com/${n}.jpg` }));

function render(input: Record<string, unknown>, locale: LocaleCode): string {
  return renderToStaticMarkup(
    <StoreBaseProvider base="/s/fixture-store">
      <Gallery
        props={image_gallery.schema.parse({ heading_i18n: { ar: "شوفه عن قرب", en: "See it up close" }, images: IMAGES, ...input })}
        ctx={productCtx(undefined, { runtime: { ...productRuntime, locale } })}
      />
    </StoreBaseProvider>,
  );
}

function trackOf(html: string): string {
  const match = /<div id="[^"]+" class="([^"]+)"/.exec(html);
  return match?.[1] ?? "";
}

describe("image_gallery align: reading", () => {
  it.each([{ display: undefined }, { display: "whole" }])("an Arabic carousel runs from the right (%o)", (extra) => {
    const html = render({ layout: "carousel", align: "reading", ...extra }, "ar");
    expect(trackOf(html)).toContain("[direction:rtl]");
    // The heading sits on the right edge.
    expect(html).toContain("items-end text-right");
    // The left arrow goes on to the next pictures; the arrows end the row on the left.
    expect(html.indexOf('aria-label="الصور التالية"')).toBeLessThan(html.indexOf('aria-label="الصور السابقة"'));
    expect(html).toContain("mt-bk-sm justify-start");
  });

  it.each(["grid", "masonry"])("an Arabic %s starts at the right", (layout) => {
    const html = render({ layout, align: "reading" }, "ar");
    expect(html).toContain("[direction:rtl]");
  });

  it("English keeps the left-to-right row", () => {
    const html = render({ layout: "carousel", align: "reading" }, "en");
    expect(html).not.toContain("[direction:rtl]");
    expect(html.indexOf('aria-label="Previous images"')).toBeLessThan(html.indexOf('aria-label="Next images"'));
    expect(html).toContain("mt-bk-sm justify-end");
  });

  it("without the field an Arabic carousel keeps its historical markup", () => {
    const html = render({ layout: "carousel" }, "ar");
    expect(html).not.toContain("[direction:rtl]");
    expect(html).not.toContain("items-end text-right");
    expect(html.indexOf('aria-label="الصور السابقة"')).toBeLessThan(html.indexOf('aria-label="الصور التالية"'));
  });

  it("an unknown stored value is dropped, not the section", () => {
    expect(image_gallery.schema.parse({ layout: "grid", images: IMAGES, align: "sideways" }).align).toBeUndefined();
  });
});
