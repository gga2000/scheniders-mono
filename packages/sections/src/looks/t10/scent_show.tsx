// =====================================================================
// Section — scent_show
// =====================================================================
// The opening of the home page: the shop's perfumes, one after the other,
// each standing in its own room of one colour under the shop's headline.
// A row under the bottle names the one in front and lets the shopper pick
// another; the buy bar at the foot of the screen sells the one in front.
// Under the show, the shop's promises run by in one line.
//
// Only perfumes with a room take part (the look's rooms, by the product's
// address). The most ordered come first unless the shop picks its own.
// With no room at all the headline stands on a plain wall.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { pickedProducts, picksFrom } from "../../helpers/picked-products";
import { readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { ORDER_FORM_HREF } from "../../faq_contact_split.product";
import type { Product } from "../../types";
import { GoIcon, ICONS } from "./icons";
import { SHOW_CSS } from "./home.styles";
import { RihlaMotion } from "./journey.lazy";
import { byRank, perfumeOf } from "./perfume";
import { LatePhoto, Photo, Wings } from "./photo";
import { PLAIN_WALL, cardRoomsSchema, roomColours, roomOf, type CardRoom } from "./room";
import { ICON_NAMES } from "./settings";
import { COLUMN, COLUMN_CSS } from "./unit";
import { word } from "./words";

/** As many perfumes as the picker row holds beside the name of the one in front. */
const MOST = 5;

const schema = z.object({
  /** Each perfume's room, by its address in the shop. The look sets them; the editor shows no control. */
  rooms: cardRoomsSchema.describe("system"),
  heading_i18n: i18nStringSchema,
  sub_i18n: i18nStringOptional,
  /** The perfumes of the show, in their order; the most ordered when empty. */
  product_ids: z.array(z.string()).max(MOST),
  button_label_i18n: i18nStringSchema,
  /** What the shop promises, running by under the show. */
  promises: z.array(z.object({ icon: z.enum(ICON_NAMES), text_i18n: i18nStringSchema })).max(6),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  rooms: {},
  heading_i18n: { ar: "اختار عطرك", en: "Pick your scent" },
  sub_i18n: { ar: "", en: "" },
  product_ids: [],
  button_label_i18n: { ar: "اطلبه هسه", en: "Order it now" },
  promises: [],
};

function ScentShowRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const ar = rtl ? "rh-ar" : undefined;
  const t = (text: Parameters<typeof resolveI18n>[0]) => resolveI18n(text, locale);

  const from: Product[] = props.product_ids.length > 0 ? pickedProducts(props.product_ids, ctx) : byRank(ctx.products);
  const cast = from.flatMap((product) => {
    const room = roomOf<CardRoom>(props.rooms, product);
    return room ? [{ product, room, perfume: perfumeOf(product, locale) }] : [];
  });
  const shown = cast.slice(0, MOST);
  const first = shown[0];
  const sub = t(props.sub_i18n);
  const button = t(props.button_label_i18n);
  const promises = props.promises.flatMap((p) => (t(p.text_i18n) ? [{ Icon: ICONS[p.icon], text: t(p.text_i18n) }] : []));

  const head = (
    <div className={`rh-shead${rtl ? " rh-ar" : ""}`}>
      <h1 className="rh-hl">{t(props.heading_i18n)}</h1>
      {sub && <p className="rh-hs">{sub}</p>}
    </div>
  );

  return (
    <div className="rh" data-rh-page="" data-reads={rtl ? "rtl" : "ltr"}>
      <style href="bk-rh-column" precedence="bk-sections">
        {COLUMN_CSS}
      </style>
      <style href="bk-rh-show" precedence="bk-sections">
        {SHOW_CSS}
      </style>
      {first ? (
        <section className="rh-show" data-rh-zone="" data-rh-stage="" data-rh-show="" data-light={first.room.light ? "" : undefined} style={roomColours(first.room) as CSSProperties}>
          {shown.map(({ product, room, perfume }, i) => (
            <div
              key={product.id}
              className="rh-act"
              data-rh-act=""
              data-light={room.light ? "" : undefined}
              style={{ ...roomColours(room), "--span": Number((room.ends - room.cap).toFixed(4)), "--cap": room.cap, "--ends": room.ends } as CSSProperties}
            >
              <div className="rh-sroom">
                <div className="rh-wallbk" />
                <div className="rh-floorbk" />
                <div className="rh-cam">
                  <Wings src={room.photo} />
                  <div className="rh-pic">{i === 0 ? <Photo src={room.photo} alt={perfume.name} eager /> : <LatePhoto src={room.photo} sizes={COLUMN} />}</div>
                </div>
              </div>
              {(perfume.percent !== null || perfume.isNew) && (
                <div className="rh-sticker" data-new={perfume.percent === null ? "" : undefined}>
                  {perfume.percent !== null ? (
                    <>
                      <i>{word("off", locale)}</i>
                      <b>{perfume.percent}%</b>
                    </>
                  ) : (
                    <b>{word("isNew", locale)}</b>
                  )}
                </div>
              )}
            </div>
          ))}
          <i className="rh-sun" data-rh-sun="" />
          {head}
          <div className={`rh-sel${rtl ? " rh-ar" : ""}`}>
            {shown.map(({ product, room, perfume }, i) => (
              <StoreLink
                key={product.id}
                href={perfume.href}
                className={i === 0 ? "rh-so rh-on" : "rh-so"}
                data-rh-pick=""
                aria-label={perfume.name}
                aria-current={i === 0 ? "true" : undefined}
                style={{ "--wm": room.wall[1] } as CSSProperties}
              >
                <Photo src={room.photo} sizes="48px" />
                {perfume.rank === 1 ? <small>{word("mostOrdered", locale)}</small> : perfume.isNew ? <small>{word("isNew", locale)}</small> : null}
                <span>{perfume.name}</span>
                <i>
                  <GoIcon />
                </i>
              </StoreLink>
            ))}
          </div>
          {shown.map(({ product, perfume }, i) => (
            <StoreLink key={product.id} href={`${perfume.href}${ORDER_FORM_HREF}`} className={`rh-dk${rtl ? " rh-ar" : ""}`} data-rh-dk="" hidden={i > 0}>
              <span className="rh-pr">
                <span className="rh-nm">
                  <b>{perfume.name}</b>
                  {perfume.was ? <s className="rh-num">{perfume.was}</s> : perfume.isNew ? <i>{word("isNew", locale)}</i> : null}
                </span>
                <span className="rh-nowp">
                  <span className="rh-num">{perfume.price}</span>
                  <small>{perfume.currency}</small>
                </span>
              </span>
              <span className="rh-buy">
                {button}
                <GoIcon />
              </span>
            </StoreLink>
          ))}
        </section>
      ) : (
        <section className="rh-show rh-plain" data-rh-zone="" data-rh-stage="" style={{ ...roomColours({ wall: PLAIN_WALL, floor: PLAIN_WALL }), background: PLAIN_WALL[1] } as CSSProperties}>
          {head}
          <StoreLink href="/products" className={`rh-buy${rtl ? " rh-ar" : ""}`}>
            {button}
            <GoIcon />
          </StoreLink>
        </section>
      )}
      {promises.length > 0 && (
        <div className="rh-mq" style={{ "--n": promises.length } as CSSProperties}>
          {[0, 1].map((copy) => (
            <div key={copy} aria-hidden={copy === 1 ? true : undefined}>
              {promises.map(({ Icon, text }, i) => (
                <span key={i} className={ar}>
                  <Icon />
                  {text}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
      <RihlaMotion />
    </div>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scent_show",
  category: "hero",
  name: { en: "Scent show", ar: "عرض العطور" },
  description: {
    en: "The opening of the home page: your perfumes take turns standing in a room of their own colour, with a row to pick one and a bar that sells the one in front. Your promises run by under it. Needs perfumes that have a room photo.",
    ar: "بداية الصفحة الرئيسية: عطورك تتبادل الوقفة، كل واحد بغرفة بلونه، وتحتها صف يختار منه الزبون وشريط يبيع العطر اللي قدامه، ووعودك تمر تحت العرض. يحتاج عطور إلها صورة غرفة.",
  },
  thumbnail: "/sections/scent_show.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  picks: picksFrom("product_ids"),
  render: ScentShowRender,
};

registerSection(definition);
export default definition;
