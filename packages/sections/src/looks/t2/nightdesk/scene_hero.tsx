// =====================================================================
// Section — scene_hero
// =====================================================================
// A dark room, full screen, whose lights flicker on: one photo of the
// setup, one line set very large on the dark part of it, and one way in.
// It slides under the header. With no photo of its own it opens on the
// first product in stock. A product photo is rarely taken in the dark, so
// it stands beside the line, under a line of light, never behind the words.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { T2Icon } from "../icons";
import { NIGHTDESK_ID } from "../ids";
import { flow, longLine, markRoom, showable, starterPhoto } from "../kit";
import { isCutOut, Pic } from "../pic";
import { Paint } from "../paint";
import { NIGHT_PARTS } from "./css";

const schema = z.object({
  headline_i18n: i18nStringOptional,
  sub_i18n: i18nStringOptional,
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
  image_url: "",
  cta_label_i18n: { ar: "ركّب مكتبك", en: "Build your desk", ku: "مێزەکەت ڕێکبخە" },
  cta_href: "#setup",
  second_label_i18n: { ar: "كل القطع", en: "All gear", ku: "هەموو کەلوپەل" },
  second_href: "/products",
};

const CTA = "inline-flex min-h-14 items-center gap-3 px-7 font-bk-body text-[17px] font-bold bg-bk-primary text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none";

function SceneHero({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const { locale } = ctx.runtime;
  const scene = props.image_url.trim() || starterPhoto(ctx.products, NIGHTDESK_ID);
  const photo = scene || showable(ctx.products)[0]?.image_url;
  const beside = Boolean(photo) && !scene;
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  if (!photo && !headline) return null;
  const sub = resolveI18n(props.sub_i18n, locale).trim();
  const cta = resolveI18n(props.cta_label_i18n, locale).trim();
  const second = resolveI18n(props.second_label_i18n, locale).trim();
  const ctaIn = (
    <>
      {cta}
      <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
    </>
  );
  return (
    <section className={cn("nd-open relative min-h-[max(520px,min(100svh_-_var(--t2-over,0px),1000px))] overflow-hidden bg-bk-surface lg:min-h-[max(540px,min(100svh_-_var(--t2-over,0px),1000px))]", flow(locale))}>
      <Paint look="nightdesk" css={NIGHT_PARTS} />
      {!beside && (
        <>
          <div className="nd-on absolute inset-0">
            <Pic src={photo} alt="" mode="fill" priority sizes="100vw" className="object-[50%_100%] lg:object-[50%_82%]" />
          </div>
          {!isCutOut(photo) && <div className="nd-shade-top absolute inset-0" aria-hidden="true" />}
          <div className="nd-shade absolute inset-x-0 bottom-0 h-3/5" aria-hidden="true" />
        </>
      )}
      <div className={cn("relative mx-auto flex min-h-[inherit] max-w-[96rem] flex-col px-5 pb-8 pt-28 lg:px-10 lg:pb-14 lg:pt-32", beside ? "lg:pe-[min(52%,50rem)]" : "justify-between")}>
        <div className="nd-up">
          {headline && (
            <h1 data-i18n-field="headline_i18n" className={cn("max-w-[8ch] text-balance font-bk-display text-[length:max(40px,var(--k)*clamp(64px,min(23vw,11.5svh),240px))] font-bold leading-[1.02] text-bk-ink lg:text-[length:max(56px,var(--k-lg)*clamp(110px,min(15vw,24svh),230px))]", beside && "lg:text-[length:max(52px,var(--k-lg)*clamp(92px,min(11vw,17.5svh),176px))]", markRoom(locale))} style={longLine(headline, 18, 3.5, beside ? 3.55 : 4.8)}>
              {headline}
            </h1>
          )}
          {sub && (
            <p data-i18n-field="sub_i18n" className="mt-4 max-w-sm font-bk-body text-[17px] leading-relaxed text-bk-ink">
              {sub}
            </p>
          )}
        </div>
        {beside && (
          <div className="relative -mx-5 -mb-8 mt-7 min-h-[280px] flex-1 lg:absolute lg:bottom-0 lg:end-0 lg:top-20 lg:m-0 lg:w-[50%]">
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
        <div className={cn("nd-up flex flex-wrap items-center gap-x-7 gap-y-2", beside && "absolute inset-x-5 bottom-8 lg:static lg:mt-auto")}>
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
            <StoreLink href={props.second_href} data-i18n-field="second_label_i18n" className="inline-flex min-h-12 items-center font-bk-body text-[17px] font-medium text-bk-ink underline decoration-bk-ink/40 underline-offset-8">
              {second}
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "scene_hero",
  category: "hero",
  name: { en: "Dark room opening", ar: "افتتاحية الغرفة المظلمة" },
  description: {
    en: "One full-screen photo whose lights come on, with a very large line on it.",
    ar: "صورة وحدة بكامل الشاشة تشتغل أضويتها، وعليها جملة كبيرة.",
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
