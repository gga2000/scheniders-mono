// =====================================================================
// Section — pet_doors
// =====================================================================
// Who lives at home? Each animal stands in its own window on one violet
// wall and leads to its shelf. The windows are the merchant's own entries,
// or the shop's categories with their photos.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { doorSchema, resolveDoors } from "../../t2/doors";
import { wayOf } from "../hero";
import { Art, ownPhoto } from "../scene";
import { StageStyle } from "../stage";

/* Our animals stand on the look's own violet, so a name can lie over them. A
   merchant's photo keeps its colours and has its name above it. */
const CSS = `
.bk-pd{--ground:#4e2aa8;--ink:#fff;--size:clamp(36px,11.6cqw,50px);--size-wide:min(4.4cqw,9.5cqh);display:flex;flex-direction:column}
.bk-pd h2{padding:min(34px,5cqh) 20px 22px}
.bk-pd ul{flex:1;min-height:0;list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr}
.bk-pd li{position:relative;min-width:0;min-height:0;overflow:hidden}
.bk-pd li:first-child:nth-last-child(odd){grid-column:1/-1}
.bk-pd a{position:absolute;inset:0;display:flex;flex-direction:column;color:#fff}
.bk-pd strong{order:-1;padding:10px 16px;font-family:var(--bk-font-display);font-size:min(8.6cqw,34px);line-height:1.6;font-weight:800;overflow-wrap:anywhere}
.bk-pd-photo{position:relative;flex:1;min-height:0;overflow:hidden}
.bk-pd img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.bk-pd li:not([data-own]) .bk-pd-photo{position:absolute;inset:0}
.bk-pd li:not([data-own]) strong{position:relative;z-index:1;text-shadow:0 1px 14px rgb(44 15 102/.55)}
.bk-pd li:not([data-own]) img{object-position:50% 84%;transform-origin:50% 88%}
@supports (animation-timeline:view()){
@media (prefers-reduced-motion:no-preference){
.bk-pd li:not([data-own]) img{animation:bk-pd-peek linear backwards;animation-timeline:view();animation-range:cover 8% cover 34%}
.bk-pd li:not([data-own]):nth-child(2n) img{animation-range:cover 12% cover 40%}
@keyframes bk-pd-peek{from{translate:0 34%}}
}
}
@media (hover:hover){.bk-pd a:hover img{transform:scale(1.06)}}
@media (min-width:760px){
.bk-pd h2{padding:min(44px,6cqh) 5cqw min(30px,4cqh)}
.bk-pd ul{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:1fr}
.bk-pd li:first-child:nth-last-child(odd){grid-column:auto}
.bk-pd strong{padding:16px 24px;font-size:min(3cqw,42px)}
}
@media (prefers-reduced-motion:reduce){.bk-pd img{transition:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** Empty: the shop's own categories, with their photos. */
  items: z.array(doorSchema).max(4),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "منو عندك بالبيت؟", en: "Who lives with you?", ku: "کێ لە ماڵەوەتە؟" },
  items: [],
};

function PetDoorsRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const doors = resolveDoors(props.items, ctx, 4);
  if (doors.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);
  return (
    <section className={cn("bk-s5 bk-pd", wayOf(readsRtl(locale)))}>
      <StageStyle />
      <style href="bk-pet-doors" precedence="bk-sections">
        {CSS}
      </style>
      {heading && (
        <h2 className="bk-s5-title" data-i18n-field="heading_i18n">
          {heading}
        </h2>
      )}
      <ul>
        {doors.map((door) => (
          <li key={door.key} data-own={!door.image || ownPhoto(door.image) ? "" : undefined}>
            <StoreLink href={door.href}>
              <span className="bk-pd-photo">{door.image && <Art tall={door.image} vw={[50, 25]} />}</span>
              <strong>{door.label}</strong>
            </StoreLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "pet_doors",
  category: "content",
  name: { en: "Who lives at home", ar: "منو عندك بالبيت" },
  description: {
    en: "Up to four big windows, one for each animal. Leave the list empty to show your own categories with their photos.",
    ar: "لحد أربع شبابيك كبار، واحد لكل حيوان. إذا تخلي القائمة فارغة تطلع أقسامك بصورها.",
  },
  thumbnail: "/sections/pet_doors.svg",
  valid_on: ["home", "category", "about"],
  schema,
  defaultProps,
  render: PetDoorsRender,
};

registerSection(definition);
export default definition;
