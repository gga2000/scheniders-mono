// =====================================================================
// Section — sunny_band
// =====================================================================
// The look's sunlight at the top of a page that brings its own title: the
// open bag over the cart, the parcel over the thank you and the tracking, a
// strip of the wall over the order form. The header lies on it, and the
// title of the section under it moves up onto the wall (./skin). A cart with
// nothing in it shows the empty bottle instead.
// =====================================================================

import { z } from "zod";
import { registerSection } from "../../../_registry";
import { urlString } from "../../../_schema";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { cn } from "../../../helpers/utils";
import { readsRtl } from "../../../helpers/reading";
import { wideOf } from "../shared";
import { SunTop } from "./sun_top";

const schema = z.object({
  /** The merchant's own photo, in place of the look's. */
  image_url: urlString.optional(),
  image_wide_url: urlString.optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {};

/** The cart says it is empty in the section under this one. */
const EITHER = "[data-store-root]:not(:has([data-cart-empty])) .sun-empty,[data-store-root]:has([data-cart-empty]) .sun-full{display:none}";

const PHOTO: Partial<Record<string, "bag" | "gift">> = { cart: "bag", checkout_success: "gift", track: "gift" };

function SunnyBandRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { page_id: page, locale } = ctx.runtime;
  const rtl = readsRtl(locale);
  const own = props.image_url || undefined;
  const canBeEmpty = page === "cart" || page === "checkout";
  return (
    <div data-sunny-band={rtl ? "rtl" : "ltr"}>
      <SunTop
        photo={PHOTO[page] ?? "shadow"}
        src={own}
        wide={own && wideOf(own, props.image_wide_url)}
        rtl={rtl}
        className={cn(canBeEmpty && "sun-full", page === "checkout" && "sun-low")}
      />
      {canBeEmpty && (
        <>
          <style href="bk-sunny-band" precedence="bk-sections">{EITHER}</style>
          <SunTop photo="empty" rtl={rtl} priority={false} className="sun-empty" />
        </>
      )}
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "sunny_band",
  category: "content",
  name: { en: "Sunny photo", ar: "صورة بالشمس" },
  description: {
    en: "A photo from edge to edge at the top of the page, with the page's title on it.",
    ar: "صورة من الطرف للطرف بأعلى الصفحة، وعنوان الصفحة عليها.",
  },
  thumbnail: "/sections/sunny_band.svg",
  valid_on: ["cart", "checkout", "checkout_success", "track", "about"],
  schema,
  defaultProps,
  render: SunnyBandRender,
};

registerSection(definition);
export default definition;
