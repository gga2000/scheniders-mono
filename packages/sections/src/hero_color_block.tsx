// =====================================================================
// Section — hero_color_block
// =====================================================================
// The loud opening of a one-product page: a full-screen block in the
// brand's primary colour, a headline of up to two lines, one sub line, the
// product's cut-out photo large at the bottom, its real price on a chip,
// and one button that takes the shopper to the order form on the page.
//
// Everything defaults to the product itself: no headline = the product's
// name, no photo = the product's main photo, and the price chip always
// reads the live price (compare-at struck through when on sale). Nothing
// here is a claim the merchant did not make. The headline is an h2: the
// order form's identity label below already owns the page's h1.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { cn, resolveI18n } from "@scheniders/shared";
import { formatPrice } from "./helpers/format";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl } from "./helpers/reading";
import { MaterialIcon, WhatsAppIcon } from "./helpers/primitives";
import { resolveTenantWhatsapp, whatsappDigits } from "./helpers/whatsapp";
import { STICKY_TWIN_ATTR } from "./helpers/sticky-twin";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

/** The id `pdp_direct_order` gives its form; kept literal so this server
 *  section does not pull the order form's client bundle in. */
const ORDER_FORM_ANCHOR = "#direct-order";

const schema = z.object({
  /** Empty = the product's name. */
  headline_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  cta_label_i18n: i18nStringSchema,
  /** Where the button goes. Default: the order form on this page. A home
   *  page without a product of its own points it at the catalogue. */
  cta_href: z.string().describe("url").optional(),
  /** "whatsapp" adds a small «order on WhatsApp» link under the button, to
   *  the store's own number (or `secondary_cta_value`). "none" = no link. */
  secondary_cta_kind: z.enum(["whatsapp", "none"]).optional().catch(undefined),
  secondary_cta_value: z.string().optional(),
  secondary_cta_label_i18n: i18nStringOptional,
  /** Empty = the product's main photo. A cut-out (transparent PNG/WebP)
   *  sits best on the colour block. */
  image_url: z.string().describe("image").optional(),
  /** The live price on a chip beside the button. */
  show_price: z.boolean(),
  /** Up to three small floating pictures (fruit, petals, sparkles). */
  decor_images: z.array(z.string().describe("image")).max(3).optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  cta_label_i18n: { ar: "اطلب هسه", en: "Order now", ku: "ئێستا داوا بکە" },
  show_price: true,
  decor_images: [],
};

/** Where each floating picture sits. The document is LTR in every locale,
 *  so start/end would never flip: right-to-left readers get the mirror by
 *  class. */
const DECOR_SPOTS = ["left-[6%] bottom-[38%] w-20", "right-[5%] bottom-[46%] w-24", "right-[9%] bottom-[18%] w-16"];
const DECOR_SPOTS_RTL = ["right-[6%] bottom-[38%] w-20", "left-[5%] bottom-[46%] w-24", "left-[9%] bottom-[18%] w-16"];

function HeroColorBlockRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const product = ctx.product;
  const headline = resolveI18n(props.headline_i18n, locale).trim() || product?.name || "";
  if (!headline) return null;
  const sub = resolveI18n(props.sub_i18n, locale).trim();
  const image = props.image_url || product?.image_url || "";
  const cta = resolveI18n(props.cta_label_i18n, locale);
  // The document is LTR in every locale: the price and the button label sit
  // on the reading side by class, never by `dir`.
  const rtl = readsRtl(locale);
  const onSale =
    product?.compare_at_price != null && product.compare_at_price > product.price;
  const decor = (props.decor_images ?? []).filter(Boolean).slice(0, DECOR_SPOTS.length);
  // Without a photo (a home page before the product is chosen) the block
  // fits its words and button instead of holding an empty full screen.
  const stage = image !== "" || decor.length > 0;
  const ctaHref = props.cta_href || ORDER_FORM_ANCHOR;
  const waNumber =
    props.secondary_cta_kind === "whatsapp"
      ? resolveTenantWhatsapp(ctx.tenant, props.secondary_cta_value)
      : null;
  const waLabel = resolveI18n(props.secondary_cta_label_i18n, locale);

  // Desktop with a photo: the words and the button on the reading side,
  // the photo beside them, the group centred on the photo's height.
  const textCol = rtl ? "lg:col-start-2" : "lg:col-start-1";
  const photoCol = rtl ? "lg:col-start-1" : "lg:col-start-2";
  // An in-page target goes down the page; another page is forwards.
  const ctaIcon = ctaHref.startsWith("#") ? "south" : rtl ? "arrow_back" : "arrow_forward";

  return (
    <section
      className={cn(
        "relative isolate flex flex-col overflow-hidden rounded-b-[2.5rem]",
        stage && "min-h-[max(600px,calc(100svh-4.5rem))]",
      )}
      style={{
        backgroundColor: "var(--bk-primary, #ffd83a)",
        color: "var(--bk-on-primary, var(--bk-ink, #17150f))",
      }}
    >
      <div
        className={cn(
          "mx-auto flex w-full flex-1 flex-col",
          stage &&
            "lg:grid lg:max-w-6xl lg:grid-cols-2 lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-x-bk-xl lg:px-bk-xl lg:py-bk-xl",
        )}
      >
        <div
          className={cn(
            "relative z-10 mx-auto w-full max-w-2xl px-bk-lg pt-bk-xl",
            stage && cn("lg:row-start-2 lg:mx-0 lg:px-0 lg:pt-0", textCol),
          )}
        >
          <h2
            className={cn(
              "max-w-[14ch] text-balance font-bk-display text-[2.75rem] font-black leading-[1.25] tracking-tight motion-safe:animate-[bk-stage-enter_700ms_cubic-bezier(0.16,1,0.3,1)_both] sm:text-6xl",
              stage && "lg:text-7xl",
              // The box is narrower than the column: keep it on the reading side.
              rtl && "ml-auto",
            )}
            style={{ fontFamily: "var(--bk-font-display, inherit)" }}
          >
            {headline}
          </h2>
          {sub && (
            <p
              className={cn(
                "mt-bk-sm max-w-xs font-bk-body text-base font-medium leading-relaxed opacity-85 motion-safe:animate-[bk-stage-enter_700ms_cubic-bezier(0.16,1,0.3,1)_200ms_both]",
                stage && "lg:max-w-sm lg:text-lg",
                rtl && "ml-auto",
              )}
            >
              {sub}
            </p>
          )}
        </div>

        {stage && (
          <div className={cn("relative min-h-[300px] flex-1 lg:row-span-5 lg:row-start-1 lg:min-h-[480px]", photoCol)}>
            {image && (
              <Image
                src={image}
                alt={product?.name ?? headline}
                fill
                priority
                sizes="(max-width: 640px) 100vw, 640px"
                unoptimized={!isOptimizableImageHost(image)}
                className="object-contain object-bottom px-bk-md drop-shadow-[0_30px_30px_rgb(0_0_0_/_0.22)] motion-safe:animate-[bk-stage-enter_900ms_cubic-bezier(0.16,1,0.3,1)_300ms_both] lg:object-center lg:px-0"
              />
            )}
            {decor.map((src, i) => (
              <Image
                key={`${i}-${src}`}
                src={src}
                alt=""
                width={96}
                height={96}
                unoptimized={!isOptimizableImageHost(src)}
                className={cn("absolute h-auto", (rtl ? DECOR_SPOTS_RTL : DECOR_SPOTS)[i])}
              />
            ))}
          </div>
        )}

        <div
          className={cn(
            "relative z-10 mx-auto flex w-full max-w-2xl items-center gap-bk-sm px-bk-md pb-bk-lg",
            !stage && "pt-bk-lg",
            stage && cn("lg:row-start-3 lg:mx-0 lg:max-w-md lg:px-0 lg:pb-0 lg:pt-bk-lg", textCol, rtl && "lg:justify-self-end"),
            rtl && "flex-row-reverse",
          )}
        >
          {props.show_price && product && (
            <span
              className={cn("flex flex-col rounded-bk-pill px-bk-md py-bk-xs leading-tight backdrop-blur-md", rtl ? "items-end" : "items-start")}
              style={{ backgroundColor: "color-mix(in srgb, var(--bk-surface, #ffffff) 78%, transparent)" }}
            >
              <bdi className="font-bk-display text-lg font-black tabular-nums" style={{ color: "var(--bk-ink, #17150f)" }}>
                {formatPrice(product.price, locale)}
              </bdi>
              {onSale && product.compare_at_price != null && (
                <s className="font-bk-body text-xs tabular-nums" style={{ color: "var(--bk-ink-soft, #5c574b)" }}>
                  <bdi>{formatPrice(product.compare_at_price, locale)}</bdi>
                </s>
              )}
            </span>
          )}
          <a
            href={ctaHref}
            // When it points at the order form, the sticky bar hides while
            // it is on screen: the shopper never sees two copies of one button.
            {...(ctaHref === ORDER_FORM_ANCHOR ? { [STICKY_TWIN_ATTR]: "" } : {})}
            className={cn(
              "inline-flex min-h-14 flex-1 items-center justify-between gap-bk-sm rounded-bk-pill font-bk-display text-lg font-black transition-transform duration-bk-fast active:scale-[0.97] motion-reduce:transition-none",
              rtl ? "flex-row-reverse pl-2 pr-bk-lg" : "pl-bk-lg pr-2",
            )}
            style={{
              backgroundColor: "var(--bk-ink, #17150f)",
              color: "var(--bk-surface, #ffffff)",
            }}
          >
            <span data-i18n-field="cta_label_i18n">{cta}</span>
            <span
              className="inline-flex h-11 w-11 items-center justify-center rounded-full"
              style={{ backgroundColor: "var(--bk-primary, #ffd83a)", color: "var(--bk-on-primary, #17150f)" }}
            >
              <MaterialIcon name={ctaIcon} className="text-xl" />
            </span>
          </a>
        </div>
        {waNumber && waLabel && (
          <a
            href={`https://wa.me/${whatsappDigits(waNumber)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "relative z-10 mx-auto -mt-bk-sm mb-bk-md inline-flex min-h-11 items-center gap-1.5 font-bk-body text-sm font-bold underline underline-offset-4",
              stage && cn("lg:row-start-4 lg:mx-0 lg:mb-0 lg:mt-bk-xs", textCol, rtl ? "lg:justify-self-end" : "lg:justify-self-start"),
            )}
          >
            <WhatsAppIcon className="h-4 w-4" shadow={false} />
            {waLabel}
          </a>
        )}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "hero_color_block",
  category: "hero",
  name: { en: "Colour block hero", ar: "واجهة بلون كامل" },
  description: {
    en: "Full-screen colour opening for one product: headline, big cut-out photo, live price and a button to the order form.",
    ar: "افتتاحية بلون كامل لمنتج واحد: عنوان، صورة كبيرة، السعر الحقيقي، وزر ينزل للطلب.",
  },
  thumbnail: "/sections/hero_color_block.svg",
  valid_on: ["home", "product", "about"],
  schema,
  defaultProps,
  render: HeroColorBlockRender,
};

registerSection(definition);
export default definition;
