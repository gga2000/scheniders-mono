// =====================================================================
// Section — brand_story
// =====================================================================
// Editorial-style brand origin story. Wider type column, an optional
// accent image, and an optional read-more link. Paragraphs are split on
// a double newline so the merchant can paste a multi-paragraph story
// straight into the editor.
//
// The defaults are placeholder words for the store's own story, not a
// sample brand's: no founding place or year the merchant never wrote, and
// the read-more link is not drawn on the page it points to.
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { StoreLink } from "./helpers/store-context";
import {
  BentoCard,
  ChunkyButton,
  MaterialIcon,
  ScribbleHeading,
  Section,
  Sticker,
} from "./helpers/primitives";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { isOptimizableImageHost } from "./helpers/image";
import { readingAlignClass, readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { withPromiseCopy } from "./helpers/promise-copy";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const schema = z.object({
  eyebrow_i18n: i18nStringOptional,
  title_i18n: i18nStringSchema,
  paragraphs_i18n: i18nStringSchema,
  accent_image_url: z.string().describe("image").optional(),
  link_label_i18n: i18nStringOptional,
  link_href: z.string().optional(),
  /** "plain": the calm About block of the catalogue templates. The title
   *  and the paragraphs in one column on the reader's side, the photo
   *  beside them on a wide screen only when there is one, the link as one
   *  quiet button; no sticker, no tilt, no stand-in panel. Absent:
   *  unchanged. */
  look: z.enum(["plain"]).optional().catch(undefined),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  eyebrow_i18n: undefined,
  title_i18n: { en: "Who we are", ar: "منو احنا؟" },
  paragraphs_i18n: {
    en: "An Iraqi store that picks its own products and checks every order before it leaves.\n\nCash on delivery, to every governorate.",
    ar: "متجر عراقي نختار منتجاتنا بأنفسنا ونفحص كل طلب قبل ما يطلع.\n\nالدفع عند الاستلام، والتوصيل لكل المحافظات.",
  },
  accent_image_url: undefined,
  link_label_i18n: { en: "Read the full story", ar: "اقرأ القصة كاملةً" },
  link_href: "/about",
};

/** Where a link would lead back to the page it sits on. */
const PAGE_PATH: Partial<Record<SectionRenderContext["runtime"]["page_id"], string>> = {
  home: "/",
  about: "/about",
};

function BrandStory({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const eyebrow = resolveI18n(props.eyebrow_i18n, locale);
  const title = resolveI18n(props.title_i18n, locale);
  const paragraphsRaw = resolveI18n(props.paragraphs_i18n, locale);
  const linkHref =
    props.link_href && props.link_href !== PAGE_PATH[ctx.runtime.page_id]
      ? props.link_href
      : undefined;
  const linkLabel = linkHref ? resolveI18n(props.link_label_i18n, locale) : "";
  const name = ctx.tenant.business_name;

  const paragraphs = paragraphsRaw
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return null;

  if (props.look === "plain") {
    return (
      <PlainStory
        title={title}
        eyebrow={eyebrow}
        paragraphs={paragraphs}
        image={props.accent_image_url}
        link={linkHref && linkLabel ? { href: linkHref, label: linkLabel } : null}
        locale={locale}
        // On /about the story leads the page and owns its h1.
        headingAs={ctx.runtime.page_id === "about" ? "h1" : "h2"}
      />
    );
  }

  return (
    <Section>
      <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-bk-md items-start">
        <div className="max-w-2xl">
          {eyebrow && (
            <div className="mb-bk-sm">
              <Sticker bg="mint" rotate={-2} size="sm">
                {eyebrow}
              </Sticker>
            </div>
          )}
          <ScribbleHeading color="butter" className="mb-bk-md">
            {title}
          </ScribbleHeading>
          <div className="space-y-bk-sm">
            {paragraphs.map((p, i) => (
              <p
                key={i}
                className="font-body text-base sm:text-lg leading-relaxed text-bk-ink-soft"
              >
                {p}
              </p>
            ))}
          </div>
          {linkLabel && linkHref && (
            <div className="mt-bk-md">
              <StoreLink href={linkHref} aria-label={linkLabel}>
                <ChunkyButton bg="pink" size="md">
                  {linkLabel}
                </ChunkyButton>
              </StoreLink>
            </div>
          )}
        </div>
        <BentoCard
          bg="lilac"
          size="md"
          rotate={-1.5}
          className="relative overflow-hidden p-0 min-h-[280px]"
        >
          {props.accent_image_url ? (
            <Image
              src={props.accent_image_url}
              alt=""
              fill
              unoptimized={!isOptimizableImageHost(props.accent_image_url)}
              sizes="(max-width: 1024px) 100vw, 40vw"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            /* No accent image: a designed editorial panel (brand mark +
               business name + eyebrow) instead of an empty gradient block. */
            <>
              <div className="absolute inset-0 bg-gradient-to-br from-bk-decor-b via-bk-decor-c/50 to-bk-secondary/50" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <span
                  className="flex h-14 w-14 items-center justify-center"
                  style={{
                    backgroundColor: "var(--bk-surface, #ffffff)",
                    color: "var(--bk-ink, #1a1a1a)",
                    border:
                      "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
                    borderRadius: "var(--bk-radius-pill, 9999px)",
                    boxShadow: "var(--bk-shadow-button, 2px 2px 0px 0px #1a1a1a)",
                  }}
                >
                  <MaterialIcon name="auto_awesome" className="text-2xl" />
                </span>
                <p
                  className="font-display font-black text-2xl uppercase leading-tight sm:text-3xl"
                  style={{ color: "var(--bk-ink, #1a1a1a)" }}
                >
                  {name}
                </p>
                {eyebrow && (
                  <span
                    className="font-label font-bold text-[11px] uppercase tracking-[0.25em]"
                    style={{ color: "var(--bk-ink-soft, rgba(26,26,26,0.7))" }}
                  >
                    {eyebrow}
                  </span>
                )}
              </div>
            </>
          )}
        </BentoCard>
      </div>
    </Section>
  );
}

function PlainStory({
  title,
  eyebrow,
  paragraphs,
  image,
  link,
  locale,
  headingAs: Heading,
}: {
  title: string;
  eyebrow: string;
  paragraphs: readonly string[];
  image: string | undefined;
  link: { href: string; label: string } | null;
  locale: SectionRenderContext["runtime"]["locale"];
  headingAs: "h1" | "h2";
}) {
  // The document is LTR in every locale, so the block flips by class: in
  // Arabic the words sit on the right, the photo on their left, and the
  // button's arrow points left.
  const rtl = readsRtl(locale);
  return (
    <Section>
      <div
        data-brand-story="plain"
        className={cn(
          "mx-auto grid items-center gap-bk-lg",
          image ? "max-w-5xl md:grid-cols-2" : "max-w-2xl",
        )}
      >
        <div className={cn("flex flex-col gap-bk-sm", readingAlignClass(locale))}>
          {eyebrow && (
            <p data-i18n-field="eyebrow_i18n" className="font-bk-body text-sm font-bold text-bk-ink-soft">
              {eyebrow}
            </p>
          )}
          <Heading
            data-i18n-field="title_i18n"
            className="font-bk-display text-bk-h2 font-black leading-tight text-bk-ink text-balance"
          >
            {title}
          </Heading>
          <div data-i18n-field="paragraphs_i18n" className="space-y-bk-xs">
            {paragraphs.map((p, i) => (
              <p
                key={i}
                className="font-bk-body text-base leading-relaxed text-bk-ink-soft text-pretty sm:text-lg"
              >
                {p}
              </p>
            ))}
          </div>
          {link && (
            <StoreLink
              href={link.href}
              data-i18n-field="link_label_i18n"
              className={cn(
                "mt-bk-xs inline-flex min-h-12 items-center gap-1 rounded-bk-pill bg-bk-primary px-6 font-bk-display text-base font-bold text-bk-on-primary",
                rtl && "flex-row-reverse",
                PRESSABLE,
              )}
            >
              <span>{link.label}</span>
              <MaterialIcon name={rtl ? "chevron_left" : "chevron_right"} className="text-xl" />
            </StoreLink>
          )}
        </div>
        {image && (
          <div
            className={cn("relative aspect-[4/3] overflow-hidden bg-bk-surface-alt", rtl && "md:order-first")}
            style={{ borderRadius: "var(--bk-radius-card, 1.375rem)" }}
          >
            <Image
              src={image}
              alt=""
              fill
              unoptimized={!isOptimizableImageHost(image)}
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        )}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "brand_story",
  category: "story",
  name: { en: "Brand story", ar: "قصة العلامة" },
  description: {
    en: "Editorial-style brand origin story with paragraph body and optional accent image.",
    ar: "قصة علامة بأسلوب تحريري مع نص فقرات وصورة مساندة اختيارية.",
  },
  thumbnail: "/sections/brand_story.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: BrandStory,
  withCurrentCopy: withPromiseCopy<Props>("brand_story"),
};

registerSection(definition);
export default definition;
