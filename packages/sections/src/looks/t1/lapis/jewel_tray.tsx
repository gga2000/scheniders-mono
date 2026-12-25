// =====================================================================
// Section — jewel_tray
// =====================================================================
// The jeweller's velvet tray: up to eight pieces, each in its own sunk
// place, with a loupe lying on top. Dragging the loupe (or moving the mouse
// over the tray) enlarges the photo beneath it; let go and it rests on the
// nearest piece, whose name and price show on the line under the tray.
//
// Every place is a plain link drawn on the server, so without JavaScript the
// tray is still a set of links. The pieces are the ones the merchant picked,
// else the shop's first pieces in stock that have a photo.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { formatPriceParts } from "../../../helpers/format";
import { pickedProducts, picksFrom } from "../../../helpers/picked-products";
import { cardName } from "../../../helpers/product-name";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import type { TrayPiece } from "./jewel_tray.client";
import { JewelTrayClient } from "./jewel_tray.lazy";
import { TRAY_CSS } from "./jewel_tray.css";
import { lapisString } from "./strings";
import { TRAY_MAX } from "./tray-layout";

const schema = z.object({
  title_i18n: i18nStringOptional,
  /** Small line by the title: what the loupe does. */
  hint_i18n: i18nStringOptional,
  /** The pieces on the tray, in order; empty = picked from the shop. */
  manual_product_ids: z.array(z.string()),
  max_pieces: z.number().int().min(1).max(TRAY_MAX),
  show_loupe: z.boolean(),
  cta_label_i18n: i18nStringOptional,
  /** The quiet line under the tray: how the shopper pays and receives. */
  note_i18n: i18nStringOptional,
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  title_i18n: { ar: "شوف القطعة عن قرب", en: "Look closer", ku: "لە نزیکەوە بیبینە" },
  hint_i18n: { ar: "حرّك العدسة فوق القطع", en: "Move the loupe over the pieces", ku: "زەڕەبینەکە بەسەر پارچەکاندا بجوڵێنە" },
  manual_product_ids: [],
  max_pieces: TRAY_MAX,
  show_loupe: true,
  cta_label_i18n: { ar: "شوف القطعة", en: "See the piece", ku: "پارچەکە ببینە" },
  note_i18n: {
    ar: "الدفع عند الاستلام، وتوصيل لكل المحافظات",
    en: "Cash on delivery, to every governorate",
    ku: "پارەدان لە کاتی وەرگرتن، گەیاندن بۆ هەموو پارێزگاکان",
  },
};

function trayProducts(props: Props, ctx: SectionRenderContext): Product[] {
  const picked = pickedProducts(props.manual_product_ids, ctx);
  const withPhoto = (picked.length > 0 ? picked : ctx.products).filter((p) => p.image_url);
  const inStock = picked.length > 0 ? withPhoto : withPhoto.filter((p) => editorialUnitsLeft(p) > 0);
  return (inStock.length > 0 ? inStock : withPhoto).slice(0, props.max_pieces);
}

function JewelTray({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const pieces: TrayPiece[] = trayProducts(props, ctx).map((p) => ({
    id: p.id,
    href: `/products/${encodeURIComponent(p.slug ?? p.id)}`,
    name: cardName(p),
    image: p.image_url ?? "",
    price: formatPriceParts(p.price, locale),
  }));
  if (pieces.length === 0) return null;
  const title = resolveI18n(props.title_i18n, locale).trim();
  const hint = resolveI18n(props.hint_i18n, locale).trim();
  const note = resolveI18n(props.note_i18n, locale).trim();

  return (
    <section data-jewel-tray={pieces.length} className="overflow-hidden px-3 pb-bk-lg pt-4 md:px-8 md:pb-bk-xl md:pt-6">
      <style href="bk-jewel-tray" precedence="bk-sections">
        {TRAY_CSS}
      </style>
      <div className={cn("lz-in mx-auto", pieces.length === 1 ? "max-w-3xl" : "lz-wide", readsRtl(locale) && "[direction:rtl]")}>
        {(title || hint) && (
          <div className="lz-head mb-4 flex flex-col gap-x-8 gap-y-1 px-2 md:mb-6 md:flex-row md:items-baseline md:justify-between md:px-0">
            {title && (
              <h1 data-i18n-field="title_i18n" className="text-balance font-bk-display text-[2.125rem] font-medium leading-[1.25] text-bk-ink md:text-[3.25rem] md:leading-[1.15]">
                {title}
              </h1>
            )}
            {hint && props.show_loupe && (
              <p data-i18n-field="hint_i18n" className="font-bk-body text-[0.9375rem] leading-relaxed text-bk-ink-soft md:text-base">
                {hint}
              </p>
            )}
          </div>
        )}
        <JewelTrayClient
          pieces={pieces}
          loupe={props.show_loupe}
          cta={resolveI18n(props.cta_label_i18n, locale).trim() || lapisString("see_piece", locale)}
          note={note}
        />
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "jewel_tray",
  category: "hero",
  name: { en: "Tray with a loupe", ar: "صينية المجوهرات والعدسة" },
  description: {
    en: "Your pieces on a velvet tray, with a loupe the shopper moves to see each one up close.",
    ar: "قطعك على صينية مخمل، وعدسة يحرّكها الزبون حتى يشوف كل قطعة عن قرب.",
  },
  thumbnail: "/sections/jewel_tray.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("manual_product_ids"),
  render: JewelTray,
};

registerSection(definition);
export default definition;
