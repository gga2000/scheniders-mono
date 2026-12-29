// =====================================================================
// Section — scene_hero
// =====================================================================
// A dark room, full screen, whose lights come on one after the other, one
// line set very large on its wall, and one way in. The shop's own name stands on
// the screen, and a strip of light under the desk colours the whole room under
// the shopper's finger, and then the rest of the shop. It slides under the header.
// The desk is the look's own; a shop can put its own photo there, or open on its
// first product in stock. A product photo is rarely taken in the dark, so it
// stands beside the line, under a line of light, never behind it.
// =====================================================================

import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { Art, photosOf } from "../../t5/scene";
import { T2Icon } from "../icons";
import { NIGHTDESK_ID } from "../ids";
import { fillsBox, flow, longLine, markRoom, productHref, showable, shownName, t2String, WHOLE_NAME, wholeName } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { DESK, NIGHT_PARTS, WIDE_DESK } from "./css";
import { DeskLight } from "./desk_light.lazy";
import { firstOf } from "./kinds";
import { THING_KEYS, type Thing } from "./things";

const desk = photosOf(NIGHTDESK_ID);

const schema = z.object({
  headline_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
  /** The look's own desk with its lights. On unless turned off; the shop's own photo takes its place. */
  show_scene: z.boolean().optional().catch(undefined),
  /** The strip that colours the light of the desk. On unless turned off. */
  light_strip: z.boolean().optional().catch(undefined),
  /** The light the shopper picks goes on through the whole shop. On unless turned off. */
  light_shop: z.boolean().optional().catch(undefined),
  /** The shop's name on the screen of the desk. On unless turned off. */
  screen_name: z.boolean().optional().catch(undefined),
  /** The things on the desk that the shop sells: a tap says their price. On unless turned off. */
  desk_parts: z.boolean().optional().catch(undefined),
  image_url: z.string().describe("image"),
  cta_label_i18n: i18nStringOptional,
  cta_href: z.string(),
  second_label_i18n: i18nStringOptional,
  second_href: z.string().optional(),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  headline_i18n: { ar: "الليل إلك", en: "The night is yours", ku: "شەو هی تۆیە" },
  sub_i18n: undefined,
  show_scene: true,
  light_strip: true,
  light_shop: true,
  screen_name: true,
  desk_parts: true,
  image_url: "",
  cta_label_i18n: { ar: "ركّب مكتبك", en: "Build your desk", ku: "مێزەکەت ڕێکبخە" },
  cta_href: "#setup",
  second_label_i18n: { ar: "كل القطع", en: "All gear", ku: "هەموو کەلوپەل" },
  second_href: "/products",
};

const CTA = "nd-cta inline-flex min-h-14 items-center gap-3 px-[min(28px,6vw)] font-bk-body text-[length:clamp(15px,4.6vw,17px)] font-bold transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none";
const FULL = "nd-open relative overflow-hidden bg-bk-surface";

function SceneHero({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const own = props.image_url.trim();
  const ours = !own && props.show_scene !== false;
  const photo = own || (ours ? "" : showable(ctx.products)[0]?.image_url);
  const beside = !own && Boolean(photo);
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  if (!ours && !photo && !headline) return null;
  const sub = resolveI18n(props.sub_i18n, locale).trim();
  const cta = resolveI18n(props.cta_label_i18n, locale).trim();
  const second = resolveI18n(props.second_label_i18n, locale).trim();
  const ctaIn = (
    <>
      {cta}
      <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
    </>
  );
  /** `look` and `room` make the title's size. */
  const line = (look: string, room: CSSProperties) => (
    <>
      {headline && (
        <h1 data-i18n-field="headline_i18n" className={cn("text-balance font-bk-display font-bold text-bk-ink", look)} style={room}>
          {headline}
        </h1>
      )}
      {sub && (
        <p data-i18n-field="sub_i18n" className="mt-4 max-w-sm font-bk-body text-[17px] leading-relaxed text-bk-ink">
          {sub}
        </p>
      )}
    </>
  );
  const ways = (
    <>
      {cta &&
        (props.cta_href.startsWith("#") ? (
          <a href={props.cta_href} data-i18n-field="cta_label_i18n" className={CTA}>
            {ctaIn}
          </a>
        ) : (
          <StoreLink href={props.cta_href || "/products"} data-i18n-field="cta_label_i18n" className={CTA}>
            {ctaIn}
          </StoreLink>
        ))}
      {second && props.second_href && (
        <StoreLink href={props.second_href} data-i18n-field="second_label_i18n" className="inline-flex min-h-12 items-center font-bk-body text-[length:clamp(15px,4.6vw,17px)] font-medium text-bk-ink underline decoration-bk-ink/40 underline-offset-8">
          {second}
        </StoreLink>
      )}
    </>
  );

  if (ours) {
    const strip = props.light_strip !== false;
    const name = props.screen_name === false ? "" : ctx.tenant.business_name.trim();
    const sign = name && (
      <span className="nd-sign">
        <span className={WHOLE_NAME} style={wholeName(name)}>
          {name}
        </span>
      </span>
    );
    const things = props.desk_parts === false ? [] : firstOf(THING_KEYS, showable(ctx.products), ctx).map(({ key, product: p }): Thing => ({ key, name: shownName(p), href: productHref(p), src: p.image_url ?? "", price: p.price }));
    const art = (name: string, eager = false) => <Art tall={desk(name)} wide={desk(`${name}-wide`)} when={WIDE_DESK} vw={[100, 90]} eager={eager} />;
    return (
      <section data-plain={strip ? undefined : ""} className={cn(FULL, "nd-desk", flow(locale))} style={{ "--far": readsRtl(locale) ? "left" : "right", ...(sub && { "--sub": `${44 + 28 * Math.ceil(sub.length / 38)}px` }) } as CSSProperties}>
        <Paint look="nightdesk" css={NIGHT_PARTS} />
        <Paint look="nightdesk-desk" css={DESK} />
        <DeskLight dark={art("hero-off", true)} lit={art("hero-lit")} lamps={art("hero-core")} sign={sign} label={t2String("light_colour", locale)} strip={strip} carries={strip && props.light_shop !== false} things={things} locale={locale} ways={ways}>
          <div className="nd-line">{line("nd-title", fillsBox(headline, locale))}</div>
        </DeskLight>
      </section>
    );
  }

  return (
    <section className={cn(FULL, "min-h-[max(520px,min(100svh_-_var(--t2-over,0px),1000px))] lg:min-h-[max(540px,min(100svh_-_var(--t2-over,0px),1000px))]", flow(locale))}>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      {!beside && (
        <>
          <div className="nd-on absolute inset-0">
            <Pic src={photo} alt="" mode="fill" priority sizes="100vw" className="object-[50%_100%] lg:object-[50%_82%]" />
          </div>
          <div className="nd-shade-top absolute inset-0" aria-hidden="true" />
          <div className="nd-shade absolute inset-x-0 bottom-0 h-3/5" aria-hidden="true" />
        </>
      )}
      <div className={cn("relative mx-auto flex min-h-[inherit] max-w-[96rem] flex-col px-4 pb-8 pt-28 lg:px-10 lg:pb-14 lg:pt-32", beside ? "lg:pe-[min(52%,50rem)]" : "justify-between")}>
        <div className="nd-up">
          {line(
            cn(
              "max-w-[8ch] text-[length:max(40px,var(--k)*clamp(64px,min(23vw,11.5svh),240px))] leading-[max(1.02,var(--t2-lead,0))]",
              beside ? "lg:text-[length:max(52px,var(--k-lg)*clamp(92px,min(11vw,17.5svh),176px))]" : "lg:text-[length:max(56px,var(--k-lg)*clamp(110px,min(15vw,24svh),230px))]",
              markRoom(locale),
            ),
            longLine(headline, 18, 3.5, beside ? 3.55 : 4.8),
          )}
        </div>
        {beside && (
          <div className="relative -mx-4 -mb-8 mt-7 min-h-[280px] flex-1 lg:absolute lg:bottom-0 lg:end-0 lg:top-20 lg:m-0 lg:w-[50%]">
            <span aria-hidden="true" className="nd-beam absolute inset-x-0 top-0 z-[1] h-[3px] lg:inset-y-0 lg:end-auto lg:start-0 lg:h-auto lg:w-[3px]" />
            <div className="nd-on absolute inset-0 overflow-hidden">
              {photo && !isCutOut(photo) ? (
                <WholePhoto src={photo} alt="" priority sizes="(max-width:1024px) 100vw, 50vw" crop={0.2} />
              ) : (
                <Pic src={photo} alt="" mode="fill" priority sizes="(max-width:1024px) 100vw, 50vw" />
              )}
            </div>
            <div className="nd-shade absolute inset-0 lg:hidden" aria-hidden="true" />
          </div>
        )}
        <div className={cn("nd-up flex flex-wrap items-center gap-x-[min(28px,6vw)] gap-y-2", beside && "absolute inset-x-4 bottom-8 lg:static lg:mt-auto")}>{ways}</div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scene_hero",
  category: "hero",
  name: { en: "Dark room opening", ar: "افتتاحية الغرفة المظلمة" },
  description: {
    en: "A desk in a dark room whose lights come on, and a strip that colours them under a finger. Your own photo can take its place.",
    ar: "مكتب بغرفة مظلمة تشتغل أضويته، وشريط يغيّر لونها بالإصبع. وتكدر تحط صورتك بداله.",
  },
  showsWhen: { en: "Needs a photo or a headline.", ar: "يحتاج صورة أو جملة." },
  thumbnail: "/sections/scene_hero.svg",
  valid_on: ["home"],
  schema,
  defaultProps,
  render: SceneHero,
};

registerSection(definition);
export default definition;
