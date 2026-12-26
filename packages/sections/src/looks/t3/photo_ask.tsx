// =====================================================================
// Section — photo_ask
// =====================================================================
// One photo and one open question that a shop answers itself, on WhatsApp.
// The words rest on the empty part of the photo: the top of a tall one on
// a phone, the right half of a wide one on a computer. The button opens
// the store's own WhatsApp with the question typed in; without a number it
// leads to a link instead, and with neither there is no button.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema, urlString } from "../../_schema";
import { registerSection } from "../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../_types";
import { MaterialIcon, WhatsAppIcon } from "../../helpers/primitives";
import { readsRtl } from "../../helpers/reading";
import { StoreLink } from "../../helpers/store-context";
import { cn, PRESSABLE } from "../../helpers/utils";
import { resolveTenantWhatsapp, whatsappDigits } from "../../helpers/whatsapp";
import { titleProps } from "../t4/shell/title";
import { ScenePhoto, wideOf } from "./shared";

const schema = z.object({
  /** A tall photo, calm at the top. */
  image_url: urlString,
  /** The same scene in landscape, calm on the right; the tall one when empty. */
  image_wide_url: urlString.optional(),
  /** The photo is dark: light words over it. */
  dark: z.boolean(),
  /** On a computer too, keep the words at the top: for a landscape photo
   *  whose subject fills the whole lower half. */
  words_top: z.boolean().optional(),
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  button_label_i18n: i18nStringSchema,
  /** Typed into the shopper's WhatsApp for them. */
  whatsapp_message_i18n: i18nStringOptional,
  /** Used instead of WhatsApp when filled. */
  href: z.string().optional(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "",
  image_wide_url: "",
  dark: false,
  heading_i18n: { ar: "محتار شنو تختار؟", en: "Not sure what to pick?", ku: "نازانیت چی هەڵبژێریت؟" },
  body_i18n: { ar: "دزلنا رسالة ونساعدك تختار.", en: "Message us and we will help you choose.", ku: "نامەمان بۆ بنێرە." },
  button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ بپرسە" },
  whatsapp_message_i18n: { ar: "مرحبا، أحتاج مساعدة أختار منتج", en: "Hi, I need help choosing a product", ku: "سڵاو" },
};

function PhotoAskRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  if (!props.image_url) return null;
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const heading = resolveI18n(props.heading_i18n, locale);
  const body = resolveI18n(props.body_i18n, locale);
  const label = resolveI18n(props.button_label_i18n, locale);
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const message = resolveI18n(props.whatsapp_message_i18n, locale);
  const wide = wideOf(props.image_url, props.image_wide_url);
  const button = cn(
    "mt-6 inline-flex min-h-14 items-center gap-2.5 rounded-[var(--look-r,999px)] px-7 py-3 font-semibold lg:mt-8",
    rtl && "flex-row-reverse",
    props.dark ? "bg-[#fffaf4] text-[#1d1210]" : "bg-bk-ink text-bk-surface",
    PRESSABLE,
  );
  return (
    <section
      data-photo-ask=""
      className={cn("relative isolate flex aspect-[3/4] min-h-[34rem] w-full overflow-hidden lg:aspect-auto lg:h-[min(80svh,46rem)]", !props.words_top && "lg:items-center", props.dark ? "text-[#fffaf4]" : "text-bk-ink")}
    >
      <ScenePhoto src={props.image_url} wide={wide} className={cn("-z-10 object-bottom", wide ? "lg:object-[0%_60%]" : "lg:object-[50%_70%]")} />
      <div className={cn("mx-auto flex w-full max-w-[86rem] flex-col items-end px-6 pt-12 lg:px-14", props.words_top ? "lg:pt-20" : "lg:pt-0", rtl ? "text-right" : "text-left")}>
        <div className="w-full lg:w-[44%]">
          <h2 className="font-bk-display text-[2.3rem] font-semibold leading-[1.25] text-balance lg:text-[4rem] lg:leading-[1.2]" {...titleProps(heading)}>
            {heading}
          </h2>
          {body && <p className={cn("mt-2 max-w-sm text-pretty leading-relaxed lg:mt-4 lg:text-xl", rtl && "ml-auto")}>{body}</p>}
          {props.href ? (
            <StoreLink href={props.href} className={button}>
              {label}
              <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
            </StoreLink>
          ) : digits ? (
            <a href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={button}>
              <WhatsAppIcon className="h-5 w-5" />
              {label}
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "photo_ask",
  category: "content",
  name: { en: "Photo with a question", ar: "صورة وسؤال" },
  description: {
    en: "One big photo and one line that invites the shopper to message you. The button opens your WhatsApp with the question typed in.",
    ar: "صورة كبيرة وجملة تشجّع الزبون يراسلك. الزر يفتح واتساب متجرك والسؤال مكتوب جاهز.",
  },
  thumbnail: "/sections/photo_ask.svg",
  valid_on: ["home", "about", "category", "contact", "faq"],
  schema,
  defaultProps,
  render: PhotoAskRender,
};

registerSection(definition);
export default definition;
