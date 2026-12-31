// =====================================================================
// Section — scent_journey
// =====================================================================
// A perfume's own page. The bottle stands in a room of one colour with its
// notes at its foot. Scrolling moves the camera in on them and lets the scent
// change hour by hour; then the page tells, sheet over sheet, how long it
// stays, a day with it, what people say, what arrives in the box, how the
// order reaches the door, what buyers wrote, and the price. The order form
// (pdp_direct_order) follows under its last sheet.
//
// One section draws all of it: the sheets lie over each other with rounded
// corners, which separate page blocks would cut off.
//
// A perfume with a room and three photos of its hours gets the journey. One
// with a room only stands still in it. One without a room shows its own
// photo on a dark wall. What is said about one perfume lives in `rooms`.
// =====================================================================

import type { CSSProperties, ReactNode } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { ORDER_FORM_HREF } from "../../faq_contact_split.product";
import { discountPercent, displayRating, formatPriceParts } from "../../helpers/format";
import { letterOf } from "../../helpers/letter-of";
import { readsRtl } from "../../helpers/reading";
import { STICKY_TWIN_ATTR } from "../../helpers/sticky-twin";
import { displayNameOf, reviewCountLabel } from "../../pdp_express/identity-label";
import { CHAPTERS_CSS } from "./chapters.styles";
import { CheckIcon, DownIcon, GoIcon, ICONS, PlayIcon, QuoteIcon, Stars } from "./icons";
import { RihlaMotion } from "./journey.lazy";
import { JOURNEY_CSS } from "./journey.styles";
import { cameLately } from "./perfume";
import { LatePhoto, Photo, Wings } from "./photo";
import { QuoteCard, Who } from "./quote-card";
import { quoteOf, realQuote, realQuotes } from "./quotes";
import { Road } from "./road";
import { PLAIN_WALL, roomColours, roomOf, roomsSchema, type Room } from "./room";
import { ICON_NAMES, roadSchema } from "./settings";
import { COLUMN, COLUMN_CSS } from "./unit";
import { clockText, partOfDay, word } from "./words";

const schema = z.object({
  /** Each perfume's room, by its address in the shop. The look sets them; the editor shows no control. */
  rooms: roomsSchema.describe("system"),
  hint_i18n: i18nStringSchema,
  /** The names of the scent's three hours. */
  hours_i18n: z.array(i18nStringSchema).length(3),
  trail_kicker_i18n: i18nStringOptional,
  trail_heading_i18n: i18nStringSchema,
  day_label_i18n: i18nStringSchema,
  /** What people ask the wearer: the shop's own words, drawn as speech bubbles. */
  asks_i18n: z.array(i18nStringSchema).max(3),
  praise_heading_i18n: i18nStringSchema,
  praise_body_i18n: i18nStringOptional,
  praise_closing_i18n: i18nStringOptional,
  box_kicker_i18n: i18nStringOptional,
  box_heading_i18n: i18nStringSchema,
  box_rows: z.array(z.object({ icon: z.enum(ICON_NAMES), title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).max(3),
  road: roadSchema.optional(),
  reviews_heading_i18n: i18nStringSchema,
  price_chips_i18n: z.array(i18nStringSchema).max(3),
  button_label_i18n: i18nStringSchema,
  order_heading_i18n: i18nStringSchema,
  order_note_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  rooms: {},
  hint_i18n: { ar: "انزل وشمّه", en: "Scroll to smell it" },
  hours_i18n: [
    { ar: "أول ما ترشه", en: "The first spray" },
    { ar: "بعد ما يهدى", en: "Once it settles" },
    { ar: "اللي يبقى عليك", en: "What stays on you" },
  ],
  trail_kicker_i18n: { ar: "الثبات والفوحان", en: "How long, how far" },
  trail_heading_i18n: { ar: "يدخل قبلك،\nويظل وراك", en: "It walks in first,\nand stays behind" },
  day_label_i18n: { ar: "يومك وياه", en: "Your day with it" },
  asks_i18n: [
    { ar: "شنو عطرك؟", en: "What are you wearing?" },
    { ar: "ريحتك تخبّل", en: "You smell amazing" },
    { ar: "منين جايبه؟", en: "Where did you get it?" },
  ],
  praise_heading_i18n: { ar: "أكثر عطر راح\nتنسأل عليه", en: "The one they\nask you about" },
  praise_body_i18n: { ar: "وأكثر عطر راح يجيبلك مديح.", en: "And the one that gets you the compliments." },
  praise_closing_i18n: { ar: "أنت تستاهل تكون مميز.\nلا ترضى بالعادي.", en: "You deserve to stand out.\nDo not settle for ordinary." },
  box_kicker_i18n: { ar: "العلبة", en: "The box" },
  box_heading_i18n: { ar: "هذا اللي يوصلك", en: "This is what arrives" },
  box_rows: [],
  reviews_heading_i18n: { ar: "آراء\nالزباين", en: "What buyers\nsay" },
  price_chips_i18n: [{ ar: "كاش عند الاستلام", en: "Cash on delivery" }],
  button_label_i18n: { ar: "اطلبه هسه", en: "Order it now" },
  order_heading_i18n: { ar: "ثبّت طلبك", en: "Place your order" },
  order_note_i18n: { ar: "الدفع كاش عند الاستلام", en: "You pay cash when it arrives" },
};

/** A length on the 390 wide page, in an inline style. */
const u = (n: number) => `calc(${n}*var(--u))`;

/** The size of the name's letters on the 390 wide page, where the room does not say. */
function titleSize(lines: readonly string[]): number {
  const longest = Math.max(...lines.map((l) => l.length));
  return longest <= 6 ? 62 : longest <= 8 ? 58 : longest <= 11 ? 48 : longest <= 15 ? 40 : longest <= 24 ? 32 : 26;
}

/** The three bars over a caption: which hour of three this is. */
const StepBars = () => (
  <div className="rh-steps" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <i key={i}>
        <b />
      </i>
    ))}
  </div>
);

function ScentJourneyRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const product = ctx.product;
  if (!product) return null;
  const locale: LocaleCode = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const ar = rtl ? "rh-ar" : undefined;
  const t = (text: Parameters<typeof resolveI18n>[0]) => resolveI18n(text, locale);

  const given = roomOf(props.rooms, product);
  const own = !given;
  const room: Room = given ?? { photo: product.image_url ?? "", wall: PLAIN_WALL, floor: PLAIN_WALL, cap: 0, ends: 1 };
  const acts = room.acts;
  const reviews = product.reviews ?? [];
  const name = displayNameOf(product);

  const lines = (t(room.title_i18n) || name).split("\n").filter(Boolean);
  const size = t(room.size_i18n) || (product.size_ml ? `${product.size_ml} ${locale === "en" ? "ml" : "مل"}` : "");
  const eyebrow = room.eyebrow ?? product.brand ?? "";
  const percent = discountPercent(product.price, product.compare_at_price);
  const isNew = percent === null && cameLately(product);
  const [sx, sy] = room.sticker ?? (own ? [0.9, 0.08] : [0.85, room.cap + 0.07]);
  const summary = t(room.summary_i18n);
  const price = formatPriceParts(product.price, locale);
  const was = percent !== null && product.compare_at_price ? product.compare_at_price : null;
  const button = t(props.button_label_i18n);

  const trail = room.trail;
  const trailQuote = realQuote(trail?.quote, reviews);
  const shortQuote = realQuote(trail?.short_quote, reviews);
  const praise = realQuotes(room.praise, reviews);
  const boxQuotes = realQuotes(room.box_quotes, reviews);
  const priceQuote = realQuote(room.price_quote, reviews);
  const day = room.day;
  /** The hour the day's first scene opens on, in minutes after midnight. */
  const dayOpens = day?.[0]?.from ?? 0;
  const asks = props.asks_i18n.map(t).filter(Boolean);
  const onThis = word("onThisPerfume", locale);
  const showPraise = !own && (praise.length > 0 || Boolean(room.alone_photo) || Boolean(day));
  const rating = product.avg_rating && product.review_count ? displayRating(product.avg_rating) : null;

  const vars = {
    ...roomColours(room),
    "--ts": room.title_size ?? titleSize(lines),
    "--ss": summary.length > 10 ? 46 : 58,
    "--span": Number((room.ends - room.cap).toFixed(4)),
    "--cap": room.cap,
    "--ends": room.ends,
    "--sx": sx,
    "--sy": sy,
  } as CSSProperties;

  const sticker: ReactNode =
    percent !== null ? (
      <>
        <i>{word("off", locale)}</i>
        <b>{percent}%</b>
      </>
    ) : isNew ? (
      <b>{word("isNew", locale)}</b>
    ) : null;

  return (
    <div className={own ? "rh rh-own" : "rh"} data-rh-page="" data-reads={rtl ? "rtl" : "ltr"} style={vars}>
      <style href="bk-rh-column" precedence="bk-sections">
        {COLUMN_CSS}
      </style>
      <style href="bk-rh-journey" precedence="bk-sections">
        {JOURNEY_CSS}
      </style>
      <style href="bk-rh-chapters" precedence="bk-sections">
        {CHAPTERS_CSS}
      </style>
      {/* The buy bar names the perfume it sells (the look dresses that bar in ./chrome). */}
      <style>{`[data-sticky-style=soft] [data-product-price]::before{content:"${name.replace(/[<>"\\\n\r]/g, "")}"}`}</style>

      <div className="rh-journey" data-rh-zone="" data-rh-journey={acts ? "" : undefined} data-rh-still={acts ? undefined : ""}>
        <div className="rh-stage" data-rh-stage="" data-light={room.light ? "" : undefined}>
          <div className="rh-view">
            <div className="rh-top">
              <div className="rh-head rh-lnd">
                {(eyebrow || size) && (
                  <p className="rh-eyebrow">
                    <bdi>{[eyebrow, own ? size : ""].filter(Boolean).join(" · ")}</bdi>
                  </p>
                )}
                <h1 className={`rh-title${rtl ? " rh-ar" : ""}`}>
                  {lines.map((line, i) => (
                    <span key={i}>{line}</span>
                  ))}
                </h1>
              </div>
              {acts && summary && (
                <div className={`rh-sum${rtl ? " rh-ar" : ""}`} data-rh-sum="">
                  <div className="rh-sum-k">{word("inShort", locale)}</div>
                  <div className="rh-sum-b">{summary}</div>
                  {t(room.summary_line_i18n) && <div className="rh-sum-l">{t(room.summary_line_i18n)}</div>}
                  {room.inspired_by && (
                    <span className="rh-like">
                      {word("inspiredBy", locale)} <b>{room.inspired_by}</b>
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="rh-win">
              <div className="rh-room">
                {!own && (
                  <>
                    <div className="rh-wallbk" />
                    <div className="rh-floorbk" />
                  </>
                )}
                <div className="rh-cam" data-rh-cam="" data-cap={room.cap} data-ends={room.ends}>
                  {!own && room.photo && <Wings src={room.photo} />}
                  <div className="rh-pic">
                    {room.photo ? <Photo src={room.photo} alt={name} eager /> : <span className="rh-letter">{letterOf(name)}</span>}
                    {acts && (
                      <>
                        {acts.map((act, i) => (
                          <LatePhoto key={i} src={act.photo} className="rh-l" />
                        ))}
                        <LatePhoto src={room.photo} sizes={COLUMN} className="rh-l" />
                        <i className="rh-sun" data-rh-sun="" />
                      </>
                    )}
                  </div>
                  {acts?.map((act, i) =>
                    act.tags.map((tag, n) => (
                      <span key={`${i}-${n}`} className={`rh-tg${rtl ? " rh-ar" : ""}`} data-act={i} data-n={n} style={{ left: `${tag.x}%`, top: `${tag.y}%` }}>
                        {t(tag.label_i18n)}
                      </span>
                    )),
                  )}
                </div>
                {sticker && (
                  <div className="rh-sticker rh-lnd" data-new={percent === null ? "" : undefined}>
                    {sticker}
                  </div>
                )}
                {acts && (
                  <>
                    <button type="button" className={`rh-hint rh-lnd rh-first${rtl ? " rh-ar" : ""}`} data-rh-go="first">
                      <DownIcon />
                      <span>{t(props.hint_i18n)}</span>
                    </button>
                    <button type="button" className={`rh-hint rh-more${rtl ? " rh-ar" : ""}`} data-rh-go="on" tabIndex={-1}>
                      <DownIcon />
                      <span>{t(room.next_i18n) || t(props.hint_i18n)}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
          {acts && (
            <div className={`rh-capz${rtl ? " rh-ar" : ""}`}>
              {acts.map((act, i) => (
                <div key={i} className="rh-c" data-act={i}>
                  <StepBars />
                  <h3>{t(props.hours_i18n[i])}</h3>
                  <p>{t(act.line_i18n)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {trail && (
        <section className="rh-ch rh-trail rh-floorbg" style={roomColours({ wall: trail.wall, floor: trail.floor, light: room.light }) as CSSProperties}>
          <div className="rh-tph rh-wallbg">
            <Photo src={trail.photo} drifts />
            <div className={`rh-chd rh-rv${rtl ? " rh-ar" : ""}`}>
              {t(props.trail_kicker_i18n) && <span className="rh-kick">{t(props.trail_kicker_i18n)}</span>}
              <h2>{t(props.trail_heading_i18n)}</h2>
            </div>
          </div>
          <div className={`rh-inks${rtl ? " rh-ar" : ""}`}>
            {trail.meters.length > 0 && (
              <div className="rh-mt" data-rh-meters="">
                {trail.meters.map((meter, m) => (
                  <MeterRow key={m} label={t(meter.label_i18n)} score={meter.score} row={m} source={m === 0 ? word("ourScore", locale) : null} />
                ))}
              </div>
            )}
            {trailQuote && (
              <div className="rh-bq rh-rv">
                <div className="rh-qm">
                  <QuoteIcon />
                </div>
                <p>{trailQuote.text}</p>
                <Who name={trailQuote.author} sub={onThis} rating={trailQuote.rating} />
              </div>
            )}
            {shortQuote && (
              <div className="rh-mini rh-rv">
                <p>«{shortQuote.text}»</p>
                <b>
                  <bdi>{shortQuote.author}</bdi>
                </b>
              </div>
            )}
          </div>
        </section>
      )}

      {day && (
        <section className="rh-day" data-rh-day="" style={roomColours(room) as CSSProperties}>
          <div className="rh-dst" data-rh-dst="">
            <div className="rh-dfilm">
              {day.map((scene, i) => (
                <div key={i} className="rh-dl" data-clip={scene.clip ? "" : undefined} data-from={scene.from} data-to={scene.to}>
                  <Photo src={scene.photo} />
                  {scene.clip && (
                    <video muted playsInline loop preload="none" disableRemotePlayback aria-hidden="true" tabIndex={-1}>
                      <source src={scene.clip} type="video/mp4" />
                    </video>
                  )}
                </div>
              ))}
              <i className="rh-sun" data-rh-daysun="" />
              <div className="rh-dsh" />
            </div>
            <div className={`rh-dtop${rtl ? " rh-ar" : ""}`}>
              <span className="rh-dpill">
                <PlayIcon />
                {t(props.day_label_i18n)}
              </span>
              <span className="rh-dpill" aria-hidden="true">
                <b data-rh-when="">{word(partOfDay(Math.floor(dayOpens / 60)), locale)}</b>
                <span className="rh-num" data-rh-clock="">
                  {clockText(dayOpens)}
                </span>
              </span>
            </div>
            {asks.map((ask, n) => (
              <span key={n} className={`rh-bub${rtl ? " rh-ar" : ""}`} data-n={n} style={{ "--r": `${[-5, 4, -3][n]}deg` } as CSSProperties}>
                {ask}
              </span>
            ))}
            <div className={`rh-dcap${rtl ? " rh-ar" : ""}`}>
              {day.map((scene, i) => (
                <div key={i} className="rh-c" data-act={i}>
                  <StepBars />
                  <h3>{t(scene.heading_i18n)}</h3>
                  <p>
                    {word("nowYouSmellOf", locale)} {t(scene.notes_i18n)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {showPraise && (
        <section className="rh-ch rh-ego rh-wallbg">
          <div className={`rh-hd rh-rv${rtl ? " rh-ar" : ""}`}>
            <h2>{t(props.praise_heading_i18n)}</h2>
            {t(props.praise_body_i18n) && <p>{t(props.praise_body_i18n)}</p>}
          </div>
          {day || !room.alone_photo ? (
            <div className="rh-gap" />
          ) : (
            <div className="rh-eph" data-rh-asks="">
              <Photo src={room.alone_photo} drifts />
              {asks.map((ask, n) => (
                <span key={n} className={`rh-bub rh-pop${rtl ? " rh-ar" : ""}`} data-rh-ask="" data-n={n} style={{ "--r": `${[-5, 4, -3][n]}deg` } as CSSProperties}>
                  {ask}
                </span>
              ))}
            </div>
          )}
          <div className={`rh-floorbg rh-under${rtl ? " rh-ar" : ""}`}>
            {praise.length > 0 && (
              <div className="rh-real">
                <div className="rh-rlab rh-rv">{word("theirWords", locale)}</div>
                {praise.map((quote, i) => (
                  <QuoteCard key={i} quote={quote} sub={onThis} />
                ))}
              </div>
            )}
            {t(props.praise_closing_i18n) && <div className="rh-closing rh-rv">{t(props.praise_closing_i18n)}</div>}
          </div>
        </section>
      )}

      {!own && room.box_photo && (
        <section className="rh-ch rh-boxc rh-wallbg">
          <div className={`rh-hd rh-rv${rtl ? " rh-ar" : ""}`}>
            {t(props.box_kicker_i18n) && <span className="rh-kick">{t(props.box_kicker_i18n)}</span>}
            <h2>{t(props.box_heading_i18n)}</h2>
          </div>
          <div className="rh-bph">
            <Photo src={room.box_photo} />
            {room.box_pins?.map((pin, i) => (
              <span key={i} className={`rh-pin rh-rv${rtl ? " rh-ar" : ""}`} style={{ left: `${pin.x}%`, top: u(pin.top), "--h": u(pin.stem) } as CSSProperties}>
                <b>{t(pin.label_i18n)}</b>
                <i />
                <u />
              </span>
            ))}
            <div className={`rh-rows${rtl ? " rh-ar" : ""}`}>
              {props.box_rows.map((row, i) => {
                const Icon = ICONS[row.icon];
                return (
                  <div key={i} className="rh-rw rh-rv">
                    <i>
                      <Icon />
                    </i>
                    <div>
                      <b>{t(row.title_i18n)}</b>
                      {t(row.body_i18n) && <span>{t(row.body_i18n)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className={`rh-floorbg rh-boxq rh-under${rtl ? " rh-ar" : ""}`}>
            {boxQuotes.map((quote, i) => (
              <QuoteCard key={i} quote={quote} sub={onThis} />
            ))}
          </div>
        </section>
      )}

      {props.road && <Road road={props.road} locale={locale} rtl={rtl} className="rh-ch" />}

      {reviews.length > 0 && (
        <section className="rh-ch rh-revs rh-wallbg" id="reviews-summary">
          <div className={`rh-hd rh-rv${rtl ? " rh-ar" : ""}`}>
            <h2>{t(props.reviews_heading_i18n)}</h2>
            {rating !== null && (
              <div className="rh-rate">
                <b className="rh-num">{rating.toFixed(1)}</b>
                <Stars count={Math.round(rating)} />
                <small>
                  <bdi>{reviewCountLabel(product.review_count ?? reviews.length, locale)}</bdi>
                </small>
              </div>
            )}
          </div>
          <div className={`rh-scroller${rtl ? " rh-ar" : ""}`}>
            {reviews.flatMap((r) => {
              const quote = quoteOf(r);
              return quote ? [<QuoteCard key={r.id} quote={quote} reveal={false} />] : [];
            })}
          </div>
        </section>
      )}

      <section className="rh-ch rh-pricec rh-floorbg" data-rh-price="">
        <div className="rh-pwall rh-wallbg" />
        {!own && (
          <div className="rh-shotp">
            <Photo src={room.alone_photo ?? room.photo} />
          </div>
        )}
        <div className={`rh-phd${rtl ? " rh-ar" : ""}`}>
          <span className="rh-kick">
            <bdi>{[name, size].filter(Boolean).join(" · ")}</bdi>
          </span>
          {was !== null && <span className="rh-was rh-num">{formatPriceParts(was, locale).amount}</span>}
          <div className="rh-now">
            <b data-rh-roll="" data-was={was ?? product.price} data-now={product.price}>
              {price.amount}
            </b>
            <span>{price.currency}</span>
          </div>
        </div>
        {was !== null && (
          <div className="rh-sticker" data-rh-save="">
            <i>{word("youSave", locale)}</i>
            <b>{formatPriceParts(was - product.price, locale).amount}</b>
          </div>
        )}
        <div className={`rh-pchips${rtl ? " rh-ar" : ""}`}>
          {props.price_chips_i18n.map((chip, i) => (
            <span key={i}>
              <CheckIcon />
              {t(chip)}
            </span>
          ))}
        </div>
        {priceQuote && (
          <div className={`rh-pq rh-rv${rtl ? " rh-ar" : ""}`}>
            <p>«{priceQuote.text}»</p>
            <b>
              <bdi>{priceQuote.author}</bdi> · {onThis}
            </b>
          </div>
        )}
        <a className={`rh-pcta${rtl ? " rh-ar" : ""}`} href={ORDER_FORM_HREF} data-rh-order="" {...{ [STICKY_TWIN_ATTR]: "" }}>
          {button}
          <GoIcon />
        </a>
      </section>

      <div className={`rh-order${rtl ? " rh-ar" : ""}`} data-rh-order-head="">
        <div>
          <h2>{t(props.order_heading_i18n)}</h2>
          {t(props.order_note_i18n) && <p>{t(props.order_note_i18n)}</p>}
        </div>
        {room.photo && (
          <span className="rh-thumb" aria-hidden="true">
            <Photo src={room.photo} sizes="96px" style={{ objectPosition: own ? "50% 50%" : `50% ${thumbHold(room)}%` }} />
          </span>
        )}
      </div>

      <RihlaMotion hours={[word("morning", locale), word("noon", locale), word("afternoon", locale), word("night", locale)].join("|")} />
    </div>
  );
}

/** Where the small photo beside the order heading is held, so the bottle stands in its middle. */
function thumbHold(room: Pick<Room, "cap" | "ends" | "hold">): number {
  if (room.hold) return room.hold[1];
  // A 9:16 photo in the 66 by 74 thumb shows 63% of its height.
  const shown = 74 / ((66 * 16) / 9);
  const top = (room.cap + room.ends) / 2 - shown / 2;
  return Math.round(Math.min(1, Math.max(0, top / (1 - shown))) * 100);
}

function MeterRow({ label, score, row, source }: { label: string; score: number; row: number; source: string | null }) {
  return (
    <>
      <b>{label}</b>
      <span className="rh-discs" role="img" aria-label={`${score}/5`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} data-on={i < score ? "" : undefined} style={{ "--k": row * 5 + i } as CSSProperties} />
        ))}
      </span>
      {source && <span className="rh-src">{source}</span>}
    </>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scent_journey",
  category: "page",
  name: { en: "Scent journey", ar: "رحلة العطر" },
  description: {
    en: "A perfume's whole page: the bottle in a room of one colour, a camera that moves in on its notes as the shopper scrolls, then how long it stays, what people say, the box, the delivery, the reviews and the price.",
    ar: "صفحة العطر كلها: القنينة بغرفة بلون واحد، والكاميرا تقرّب على مكوناته من ينزل الزبون، وبعدها الثبات، كلام الناس، العلبة، التوصيل، التقييمات والسعر.",
  },
  thumbnail: "/sections/scent_journey.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  // The stage stays on the screen while the page scrolls under it.
  pinnedPart: true,
  render: ScentJourneyRender,
};

registerSection(definition);
export default definition;
