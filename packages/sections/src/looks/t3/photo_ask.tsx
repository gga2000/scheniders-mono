// =====================================================================
// Section — photo_ask
// =====================================================================
// One photo and one open question that a shop answers itself, on WhatsApp.
// Four compositions: words on the photo, photo beside a colour panel, a
// stitched patch, a toy block. The button opens the store's own WhatsApp
// with the question typed in; without a number it leads to a link instead,
// and with neither there is no button.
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
import { FillPhoto } from "./shared";

const schema = z.object({
  photo_layout: z.enum(["words_on_photo", "photo_and_panel", "stitched_patch", "toy_block"]),
  image_url: urlString,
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
  photo_layout: "words_on_photo",
  image_url: "",
  heading_i18n: { ar: "محتار شنو تختار؟", en: "Not sure what to pick?", ku: "نازانیت چی هەڵبژێریت؟" },
  body_i18n: { ar: "دزلنا رسالة ونساعدك تختار.", en: "Message us and we will help you choose.", ku: "نامەمان بۆ بنێرە." },
  button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ بپرسە" },
  whatsapp_message_i18n: { ar: "مرحبا، أحتاج مساعدة أختار منتج", en: "Hi, I need help choosing a product", ku: "سڵاو" },
};

function PhotoAskRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const heading = resolveI18n(props.heading_i18n, locale);
  const body = resolveI18n(props.body_i18n, locale);
  const label = resolveI18n(props.button_label_i18n, locale);
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const message = resolveI18n(props.whatsapp_message_i18n, locale);
  const align = rtl ? "items-end text-right" : "items-start text-left";
  const button = (cls: string) => {
    const c = cn("inline-flex min-h-13 items-center gap-2.5 rounded-bk-pill px-6 py-3 text-base font-bold", rtl && "flex-row-reverse", PRESSABLE, cls);
    if (props.href) {
      return (
        <StoreLink href={props.href} className={c}>
          {label}
          <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} className="text-xl" />
        </StoreLink>
      );
    }
    if (!digits) return null;
    return (
      <a href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={c}>
        <WhatsAppIcon className="h-5 w-5" />
        {label}
      </a>
    );
  };
  if (!props.image_url) return null;

  if (props.photo_layout === "words_on_photo") {
    return (
      <section className="relative isolate flex min-h-[40rem] items-end overflow-hidden bg-bk-secondary lg:min-h-[46rem]">
        {/* A tall photo stays whole on a wide screen, beside the words. */}
        <FillPhoto src={props.image_url} sizes="(min-width:1024px) 20vw, 100vw" className="-z-10 object-[50%_30%] lg:scale-125 lg:blur-3xl" />
        <div aria-hidden="true" className={cn("absolute inset-y-0 -z-10 hidden aspect-[4/5] [mask-image:linear-gradient(to_right,transparent,#000_20%,#000_80%,transparent)] lg:block", rtl ? "left-[6%]" : "right-[6%]")}>
          <FillPhoto src={props.image_url} sizes="(min-width:1024px) 50vw, 1px" />
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(20_6_12/0.82),rgb(20_6_12/0.35)_38%,transparent_62%)]" />
        <div className={cn("mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 pb-12 text-[#fdf1ea] lg:px-8 lg:pb-32", align)}>
          <h2 className="max-w-lg font-bk-display text-[clamp(2.4rem,11vw,4.5rem)] font-medium leading-[1.15] text-balance">{heading}</h2>
          {body && <p className="max-w-sm text-pretty text-base leading-relaxed opacity-90 lg:text-lg">{body}</p>}
          <div className="mt-2">{button("bg-[#fdf1ea] text-[#2a1024]")}</div>
        </div>
      </section>
    );
  }

  if (props.photo_layout === "photo_and_panel") {
    return (
      <section className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-12">
        <div className={cn("grid overflow-hidden rounded-bk-card bg-bk-primary text-bk-on-primary lg:grid-cols-2", rtl && "[direction:rtl]")}>
          <div className="relative aspect-[5/4] bg-bk-surface-alt lg:aspect-auto lg:min-h-[28rem]">
            <FillPhoto src={props.image_url} sizes="(min-width:1024px) 560px, 100vw" className="object-[50%_70%]" />
          </div>
          <div className={cn("flex flex-col justify-center gap-4 p-7 [direction:ltr] lg:p-14", align)}>
            <h2 className="font-bk-display text-[2rem] font-bold leading-tight text-balance lg:text-5xl">{heading}</h2>
            {body && <p className="max-w-md text-pretty leading-relaxed opacity-90 lg:text-lg">{body}</p>}
            <div className="mt-2">{button("bg-bk-surface-alt text-bk-ink")}</div>
          </div>
        </div>
      </section>
    );
  }

  if (props.photo_layout === "stitched_patch") {
    return (
      <section className={cn("grid lg:grid-cols-2", rtl && "[direction:rtl]")}>
        <div className="relative aspect-square lg:aspect-auto lg:min-h-[36rem]">
          <FillPhoto src={props.image_url} sizes="(min-width:1024px) 50vw, 100vw" />
          <span aria-hidden="true" className="absolute inset-2.5 border-2 border-dashed border-[#fffaf0]/80" />
        </div>
        <div className={cn("relative flex flex-col justify-center gap-4 bg-bk-primary px-8 py-14 text-bk-on-primary [direction:ltr] lg:px-16", align)}>
          <span aria-hidden="true" className="absolute inset-2.5 border-2 border-dashed border-current/60" />
          <h2 className="font-bk-display text-[2.3rem] font-bold leading-[1.3] text-balance lg:text-5xl lg:leading-[1.3]">{heading}</h2>
          {body && <p className="max-w-md text-pretty leading-relaxed opacity-90 lg:text-lg">{body}</p>}
          <div className="mt-2">{button("bg-bk-surface-alt text-bk-ink")}</div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative isolate overflow-hidden bg-[#e8382b] text-[#fffaf0]">
      <div className={cn("relative z-10 mx-auto flex max-w-6xl flex-col gap-3 px-6 pt-12 lg:px-8 lg:pt-16", align)}>
        <h2 className="max-w-2xl font-bk-display text-[clamp(2.8rem,13vw,6rem)] font-extrabold leading-[1.05] text-balance">{heading}</h2>
        {body && <p className="max-w-sm text-pretty text-lg font-medium leading-relaxed">{body}</p>}
        <div className="mt-2">{button("bg-bk-accent text-bk-on-accent shadow-[0_6px_0_#0f1e4a]")}</div>
      </div>
      <div className="relative -mt-6 aspect-[4/3] w-full lg:-mt-40 lg:aspect-[16/8]">
        <FillPhoto src={props.image_url} sizes="100vw" className="[mask-image:linear-gradient(to_bottom,transparent,#000_26%)]" />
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
