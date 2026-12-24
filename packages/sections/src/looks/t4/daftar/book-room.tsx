// =====================================================================
// Section — book_room
// =====================================================================
// The room at the end of the shop: a wall of shelves with the last words on
// its bare wall. It says how an order goes, or tells the shop's story.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { ORDER_STEPS, resolveSteps } from "../shell/order-steps";
import { Photo } from "../shell/photo";
import { ROOM_CSS } from "./book-room.styles";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
  /** Lines under the words, e.g. how an order goes. Empty = none. */
  steps: z.array(z.object({ title_i18n: i18nStringSchema, body_i18n: i18nStringOptional })).max(3),
  image_url: z.string().describe("image"),
  wide_image_url: z.string().describe("image"),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "شلون تطلب؟", en: "How to order", ku: "چۆن داوا بکەم؟" },
  body_i18n: undefined,
  steps: ORDER_STEPS,
  image_url: "/example-products/looks/t4_daftar/bookcase.webp",
  wide_image_url: "/example-products/looks/t4_daftar/bookcase-wide.webp",
};

function BookRoomRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const heading = resolveI18n(props.heading_i18n, locale);
  const body = resolveI18n(props.body_i18n, locale);
  const steps = resolveSteps(props.steps, locale);
  const wide = props.wide_image_url || props.image_url;
  return (
    <section className={cn("t4br", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="book-room" css={ROOM_CSS} />
      <div className="t4br-words">
        {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
        {body && (
          <p className="t4br-say" data-i18n-field="body_i18n">
            {body}
          </p>
        )}
        {steps.length > 0 && (
          <ol>
            {steps.map((step) => (
              <li key={step.title}>
                <b data-i18n-field="title_i18n">{step.title}</b>
                {step.body && <p data-i18n-field="body_i18n">{step.body}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
      {props.image_url && (
        <div className="t4br-photo t4br-tall">
          <Photo src={props.image_url} alt="" sizes="(max-width: 759px) 100vw, 1px" />
        </div>
      )}
      {wide && (
        <div className="t4br-photo t4br-wide">
          <Photo src={wide} alt="" sizes="(max-width: 759px) 1px, 100vw" />
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "book_room",
  category: "story",
  name: { en: "Reading room", ar: "غرفة القراءة" },
  description: {
    en: "A wall of shelves with your words on it: how an order goes, or the story of the shop.",
    ar: "حايط رفوف وكلامك عليه: شلون يصير الطلب، أو قصة المتجر.",
  },
  thumbnail: "/sections/book_room.svg",
  valid_on: ["home", "about", "faq"],
  schema,
  defaultProps,
  render: BookRoomRender,
};

registerSection(definition);
export default definition;
