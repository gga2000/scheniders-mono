// =====================================================================
// Section — keeper_dive
// =====================================================================
// The goalkeeper between the shelves and the end of the page: one photo and a
// few words about what is safe with this shop. The look's own photo is a
// keeper in full flight, who crosses the wall as the page is scrolled and
// catches the ball. A shop's own photo is one large board on the ground, with
// a ball beside it.
// =====================================================================

import Image from "next/image";
import type { CSSProperties } from "react";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { FitLines, posterLines } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isKeeper } from "../cutout";
import { TrackStyle } from "./skin";

/** Letters in one line of the title; more than two full lines take a third. */
const LINE = 12;
const LONG = 30;
/** Above his legs, where a computer leaves room for longer lines. */
const WIDE_LINE = 22;
/** Words that take more than two lines under his arm: he flies further along. */
const LONG_BODY = 84;

const schema = z.object({
  image_url: z.string().describe("image"),
  image_alt_i18n: i18nStringOptional,
  headline_i18n: i18nStringOptional,
  body_i18n: i18nStringOptional,
  link_label_i18n: i18nStringOptional,
  link_href: z.string().optional(),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  image_url: "",
  headline_i18n: { ar: "حارس فلوسك", en: "Your money's keeper", ku: "پاسەوانی پارەکەت" },
  body_i18n: {
    ar: "تدفع كاش لما توصلك القطعة بإيدك.",
    en: "You pay in cash when the piece is in your hands.",
    ku: "کە پارچەکە گەیشتە دەستت، ئەوجا بە کاش پارە دەدەیت.",
  },
  link_label_i18n: { ar: "أسئلة قبل ما تطلب", en: "Before you order", ku: "پێش داواکردن" },
  link_href: "/faq",
};

function KeeperDive({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const src = props.image_url.trim();
  if (!src) return null;
  const locale = ctx.runtime.locale;
  const alt = resolveI18n(props.image_alt_i18n, locale);
  const headline = resolveI18n(props.headline_i18n, locale).trim();
  const body = resolveI18n(props.body_i18n, locale).trim();
  const link = resolveI18n(props.link_label_i18n, locale).trim();
  const href = props.link_href?.trim();
  const keeper = isKeeper(src);
  const lines = posterLines(headline, LINE, headline.length > LONG ? 3 : 2);
  const wide = keeper ? posterLines(headline, WIDE_LINE, 2) : lines;
  const recut = wide.length !== lines.length;
  return (
    <section
      data-keeper={keeper || undefined}
      data-long={body.length > LONG_BODY || undefined}
      className={cn("t1k-dive font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
    >
      <TrackStyle />
      <div className="t1k-dive-words">
        {headline && (
          <h2 className="t1k-dive-title font-bk-display" data-recut={recut || undefined} style={{ "--lines": wide.length } as CSSProperties}>
            <FitLines lines={lines} field={lines.length === 1 ? "headline_i18n" : undefined} />
            {recut && <FitLines ghost lines={wide} className="t1k-dive-wide" />}
          </h2>
        )}
        {body && (
          <p data-i18n-field="body_i18n" className="t1k-dive-say">
            {body}
          </p>
        )}
        {link && href && (
          <StoreLink href={href} data-i18n-field="link_label_i18n" className="t1k-go">
            {link}
          </StoreLink>
        )}
      </div>
      {keeper ? (
        <div className="t1k-keeper">
          <i className="t1k-keeper-shade" aria-hidden="true" />
          <i className="t1k-keeper-ball" aria-hidden="true" />
          <Image src={src} alt={alt} fill sizes="(max-width:1023px) 186vw, 75vw" unoptimized={!isOptimizableImageHost(src)} />
        </div>
      ) : (
        <div className="t1k-stands">
          <span className="t1k-stands-board">
            <Image src={src} alt={alt} fill sizes="(max-width:1023px) 100vw, 40vw" unoptimized={!isOptimizableImageHost(src)} />
          </span>
          <i className="t1k-rolls" aria-hidden="true" />
        </div>
      )}
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "keeper_dive",
  category: "story",
  name: { en: "Goalkeeper with a line", ar: "حارس مرمى وسطر" },
  description: {
    en: "One large photo with a few big words and a link. Shows once you add a photo.",
    ar: "صورة وحدة كبيرة وياها كم كلمة كبيرة ورابط. تظهر بعد ما تضيف صورة.",
  },
  thumbnail: "/sections/keeper_dive.svg",
  valid_on: ["home", "about", "category"],
  schema,
  defaultProps,
  render: KeeperDive,
};

registerSection(definition);
export default definition;
