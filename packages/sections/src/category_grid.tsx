// =====================================================================
// Section — category_grid
// =====================================================================
// Grid of category cards (image + name). Reads ctx.categories. Supports
// "auto" mode (all visible categories, sorted by display_order) or
// "manual" (pinned category ids in display order).
// =====================================================================

import Image from "next/image";
import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import {
  BentoCard,
  MaterialIcon,
  Section,
  SectionHeader,
} from "./helpers/primitives";
import { StoreLink } from "./helpers/store-context";
import { SHOWROOM_WARM_PANEL } from "./helpers/showroom-card";
import { isOptimizableImageHost } from "./helpers/image";
import { readsRtl } from "./helpers/reading";
import { cn, PRESSABLE } from "./helpers/utils";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Category } from "./types";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  mode: z.enum(["auto", "manual"]),
  manual_category_ids: z.array(z.string()),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  limit: z.number().int().positive().max(24),
  /** "bento" (default): big photo cards. "tiles": one row of small tiles,
   *  the photo on a soft tint with the name under it, that scrolls
   *  sideways on a phone (the Souq category row). "rooms": tall photo
   *  cards that swipe sideways, the name and the category's description
   *  over the foot of the photo (the Showroom's rooms). */
  layout: z.enum(["bento", "tiles", "rooms"]).optional().catch(undefined),
  /** rooms only: a small brand-coloured line over the heading. */
  kicker_i18n: i18nStringOptional.catch(undefined),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "Shop by category", ar: "تسوّق حسب الفئة" },
  mode: "auto",
  manual_category_ids: [],
  columns: 3,
  limit: 12,
};

function selectCategories(
  props: Props,
  ctx: SectionRenderContext,
): Category[] {
  const all = ctx.categories ?? [];
  if (props.mode === "manual") {
    const byId = new Map(all.map((c) => [c.id, c]));
    return props.manual_category_ids
      .map((id) => byId.get(id))
      .filter((c): c is Category => !!c)
      .slice(0, props.limit);
  }
  const visible = all
    .filter((c) => c.is_visible !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  return visible.slice(0, props.limit);
}

function pickName(c: Category, locale: "ar" | "en" | "ku"): string {
  if (locale !== "en" && c.name_ar) return c.name_ar;
  if (locale === "en" && c.name_en) return c.name_en;
  return c.name;
}

function CategoryGridRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  const categories = ctx.categories;

  if (!categories) {
    if (process.env.NODE_ENV !== "production") {
      return (
        <div
          data-section-placeholder="category_grid"
          style={{
            padding: 12,
            border: "1px dashed #999",
            color: "#666",
            fontSize: 12,
          }}
        >
          category_grid — no categories in runtime context
        </div>
      );
    }
    return null;
  }

  const items = selectCategories(props, ctx);
  if (items.length === 0) return null;
  const heading = resolveI18n(props.heading_i18n, locale);

  if (props.layout === "rooms") {
    const kicker = resolveI18n(props.kicker_i18n, locale);
    // A room's own photo fills the card; without one, its first piece
    // stands whole on the warm panel (a cut-out would crop badly).
    const byId = new Map(ctx.products.map((p) => [p.id, p]));
    const pieceOf = (c: Category): string | null =>
      (ctx.category_product_ids?.[c.id] ?? []).map((id) => byId.get(id)?.image_url).find((u): u is string => !!u) ?? null;
    // Desktop: every room at once in the content box, three across (four
    // on a wide screen when there are four or more), starting on the
    // reading side; a phone swipes through them.
    const columns = items.length >= 4 ? "md:grid-cols-3 lg:grid-cols-4" : "md:grid-cols-3";
    return (
      <section data-category-rooms className="py-bk-md">
        <div className="px-5 md:px-4">
          <div className="mx-auto max-w-6xl">
            {kicker && <p className="font-bk-body text-[12.5px] font-semibold text-bk-primary">{kicker}</p>}
            {heading && <h2 className="font-bk-display text-[31px] font-semibold leading-[1.4] text-bk-ink">{heading}</h2>}
          </div>
        </div>
        <div className="md:px-4">
          <div
            data-rooms-row
            className={cn(
              "mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]",
              "md:mx-auto md:grid md:max-w-6xl md:snap-none md:overflow-visible md:px-0 md:pb-0",
              columns,
              // LTR document: the row takes the reading direction, so the
              // first room sits on the right in Arabic and the rest scroll
              // in from the left (a reversed row would hide its overflow).
              readsRtl(locale) && "[direction:rtl]",
            )}
          >
          {items.map((c, i) => {
            const name = pickName(c, locale);
            const photo = c.image_url ?? null;
            const piece = photo ? null : pieceOf(c);
            return (
              <StoreLink
                key={c.id}
                href={`/categories/${c.slug}`}
                data-room={c.slug}
                data-room-photo={photo ? "room" : piece ? "piece" : "none"}
                className={cn(
                  "group relative block aspect-[3/4] w-[74%] max-w-[300px] shrink-0 snap-center overflow-hidden rounded-[2rem] bg-bk-surface-alt md:w-auto md:max-w-none",
                  PRESSABLE,
                )}
                style={photo ? undefined : { background: SHOWROOM_WARM_PANEL }}
              >
                {photo && (
                  <Image
                    src={photo}
                    alt=""
                    fill
                    priority={i === 0}
                    sizes="(max-width: 767px) 74vw, (max-width: 1279px) 34vw, 380px"
                    unoptimized={!isOptimizableImageHost(photo)}
                    className="object-cover transition-transform duration-1000 motion-reduce:transition-none group-hover:scale-[1.06] group-active:scale-[1.06]"
                  />
                )}
                {photo && (
                  <span
                    aria-hidden
                    className="absolute inset-0"
                    style={{ background: "linear-gradient(180deg, transparent 50%, color-mix(in srgb, var(--bk-ink) 60%, transparent))" }}
                  />
                )}
                {piece && (
                  <span className="absolute inset-x-4 bottom-[34%] top-6">
                    <Image
                      src={piece}
                      alt=""
                      fill
                      sizes="(max-width: 767px) 66vw, (max-width: 1279px) 30vw, 340px"
                      unoptimized={!isOptimizableImageHost(piece)}
                      className="object-contain drop-shadow-[0_14px_16px_color-mix(in_srgb,var(--bk-ink)_22%,transparent)] transition-transform duration-1000 motion-reduce:transition-none group-hover:scale-[1.04] group-active:scale-[1.04]"
                    />
                  </span>
                )}
                <span data-i18n-field className={cn("absolute inset-x-[18px] bottom-4 font-bk-display text-2xl font-semibold leading-[1.4]", photo ? "text-bk-surface" : "text-bk-ink")}>
                  {name}
                  {c.description && (
                    <small data-i18n-field className="block font-bk-body text-[12.5px] font-medium opacity-90">{c.description}</small>
                  )}
                </span>
              </StoreLink>
            );
          })}
          </div>
        </div>
      </section>
    );
  }

  if (props.layout === "tiles") {
    return (
      <div data-category-tiles className="px-bk-md py-bk-xs">
        {/* The page's content box: the search bar above and the catalogue
            below keep to the same one. */}
        <div className="mx-auto max-w-6xl">
          {heading && (
            <h2 className="mb-bk-xs font-bk-display text-lg font-black text-bk-ink">{heading}</h2>
          )}
          <div
            className={cn(
              "-mx-bk-md flex gap-bk-xs overflow-x-auto px-bk-md pb-1 sm:mx-0 sm:px-0",
              // The document is LTR in every locale: in Arabic the row takes
              // its own right-to-left direction, so it starts on the right and
              // scrolls from there in every browser.
              readsRtl(locale) && "[direction:rtl]",
            )}
          >
            {items.map((c, i) => {
              const name = pickName(c, locale);
              return (
                <StoreLink
                  key={c.id}
                  href={`/categories/${c.slug}`}
                  className={cn("flex w-[5.25rem] shrink-0 flex-col items-center gap-1.5", PRESSABLE)}
                >
                  <span
                    className="relative block aspect-square w-full overflow-hidden"
                    style={{
                      // One accent across the page: every tile is the same
                      // faint wash of the brand colour.
                      backgroundColor:
                        "color-mix(in srgb, var(--bk-primary, #1f5bff) 9%, var(--bk-surface-alt, #ffffff))",
                      borderRadius: "calc(var(--bk-radius-card, 1.375rem) - 0.25rem)",
                    }}
                  >
                    {c.image_url ? (
                      <Image
                        src={c.image_url}
                        alt=""
                        fill
                        priority={i < 4}
                        sizes="84px"
                        unoptimized={!isOptimizableImageHost(c.image_url)}
                        className="object-contain p-2"
                      />
                    ) : (
                      <MaterialIcon
                        name="category"
                        className="absolute inset-0 m-auto flex h-fit w-fit text-3xl text-bk-primary"
                      />
                    )}
                  </span>
                  <span data-i18n-field className="line-clamp-1 max-w-full text-center font-bk-body text-xs font-bold text-bk-ink">
                    {name}
                  </span>
                </StoreLink>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const colsClass =
    props.columns === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : props.columns === 4
        ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
        : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-3";

  const tints = ["mint", "butter", "lilac", "sky", "cream"] as const;

  return (
    <Section>
      {heading && <SectionHeader title={heading} color="mint" />}
      <div className={`grid ${colsClass} gap-bk-sm sm:gap-bk-md`}>
        {items.map((c, i) => {
          const tint = tints[i % tints.length];
          const name = pickName(c, locale);
          return (
            <StoreLink
              key={c.id}
              href={`/categories/${c.slug}`}
              className="block group"
            >
              <BentoCard
                bg={tint}
                size="sm"
                rotate={i % 2 === 0 ? -0.5 : 0.5}
                className="p-0 overflow-hidden aspect-square relative"
                style={{ borderRadius: "var(--bk-radius-card, 1.25rem)" }}
              >
                {c.image_url ? (
                  <>
                    <Image
                      src={c.image_url}
                      alt=""
                      fill
                      priority={i < props.columns}
                      sizes={
                        props.columns === 4
                          ? "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          : props.columns === 2
                            ? "(max-width: 1024px) 50vw, 33vw"
                            : "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                      }
                      className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-bk-ink/65 via-bk-ink/10 to-transparent" />
                    {/* The scrim is ink, so the name takes ink's partner, the
                        surface; on a dark kit ink is light and white vanishes. */}
                    <div className="absolute inset-x-0 bottom-0 p-3">
                      <p className="font-display font-black text-base sm:text-lg uppercase leading-tight text-bk-surface drop-shadow">
                        {name}
                      </p>
                    </div>
                  </>
                ) : (
                  /* No category image: a designed placeholder (bordered icon
                     chip + ink name + shop hint) rather than an empty pastel
                     block. Ink text reads with strong contrast on the pastel. */
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                    <span
                      className="flex h-12 w-12 items-center justify-center transition-transform group-hover:-translate-y-0.5 sm:h-14 sm:w-14"
                      style={{
                        backgroundColor: "var(--bk-surface, #ffffff)",
                        color: "var(--bk-ink, #1a1a1a)",
                        border:
                          "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)",
                        borderRadius: "var(--bk-radius-pill, 9999px)",
                        boxShadow: "var(--bk-shadow-button, 2px 2px 0px 0px #1a1a1a)",
                      }}
                    >
                      <MaterialIcon name="storefront" className="text-2xl" />
                    </span>
                    <p
                      className="font-display font-black text-base uppercase leading-tight sm:text-lg"
                      style={{ color: "var(--bk-ink, #1a1a1a)" }}
                    >
                      {name}
                    </p>
                    <span
                      className="font-label font-bold text-[10px] uppercase tracking-[0.2em]"
                      style={{ color: "var(--bk-ink-soft, rgba(26,26,26,0.55))" }}
                    >
                      {locale !== "en" ? "تسوّق الفئة" : "Shop"}
                    </span>
                  </div>
                )}
              </BentoCard>
            </StoreLink>
          );
        })}
      </div>
    </Section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "category_grid",
  category: "content",
  name: { en: "Category grid", ar: "شبكة الفئات" },
  description: {
    en: "Grid of category cards with image and name, auto or manual.",
    ar: "شبكة بطاقات الفئات بالصور والأسماء، آلية أو يدوية.",
  },
  thumbnail: "/sections/category_grid.svg",
  valid_on: ["home", "category"],
  schema,
  defaultProps,
  render: CategoryGridRender,
};

registerSection(definition);
export default definition;
