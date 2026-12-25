// =====================================================================
// Section — stitch_name
// =====================================================================
// A handmade shop's opening: linen in a hoop on a turquoise table. The
// shop's own word is sewn on it as the page opens; the shopper types a
// name and it is sewn in its place, in any of five yarns, and the ball and
// the thread in the photo take the colour too. With WhatsApp set, one
// button sends the shop the name and the colour.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { resolveTenantWhatsapp, whatsappDigits } from "../../../helpers/whatsapp";
import { StitchNameClient } from "./stitch_name.lazy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Sewn on the linen before anyone types. */
  first_word_i18n: i18nStringSchema,
  /** Off: the hoop only shows the shop's own word. */
  shoppers_type: z.boolean(),
  placeholder_i18n: i18nStringSchema,
  button_label_i18n: i18nStringOptional,
  /** `{name}` and `{colour}` become what the shopper typed and picked. */
  whatsapp_message_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شوف اسمك بالخيط", en: "See your name in thread", ku: "ناوت بە داو ببینە" },
  first_word_i18n: { ar: "شغل إيد", en: "Handmade", ku: "کاری دەست" },
  shoppers_type: true,
  placeholder_i18n: { ar: "اكتب اسم", en: "Type a name", ku: "ناوێک بنووسە" },
  button_label_i18n: { ar: "اسألنا", en: "Ask us", ku: "بپرسە" },
  whatsapp_message_i18n: {
    ar: "مرحبا، أريد أسأل عن تطريز اسم {name} بخيط {colour}",
    en: "Hi, I want to ask about embroidering the name {name} in {colour} thread",
    ku: "سڵاو، دەربارەی چنینی ناوی {name} بە داوی {colour}",
  },
};

function StitchNameRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const digits = whatsappDigits(resolveTenantWhatsapp(ctx.tenant) ?? "");
  const label = resolveI18n(props.button_label_i18n, locale);
  return (
    <StitchNameClient
      heading={resolveI18n(props.heading_i18n, locale)}
      firstWord={resolveI18n(props.first_word_i18n, locale)}
      placeholder={props.shoppers_type ? resolveI18n(props.placeholder_i18n, locale) : ""}
      ask={digits && label ? { digits, label, message: resolveI18n(props.whatsapp_message_i18n, locale) } : null}
      locale={locale}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "stitch_name",
  category: "hero",
  name: { en: "Name in thread", ar: "الاسم بالخيط" },
  description: {
    en: "A hoop with your word sewn on the linen. The shopper types a name, picks the yarn and sees it sewn, then asks you for it on WhatsApp.",
    ar: "طارة عليها كلمتك مطرّزة. الزبون يكتب اسم ويختار لون الخيط ويشوفه مطرّز، وبعدها يسألك عنه بالواتساب.",
  },
  thumbnail: "/sections/stitch_name.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: StitchNameRender,
};

registerSection(definition);
export default definition;
