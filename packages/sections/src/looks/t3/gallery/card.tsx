// Gallery's product card: a tall picture and its caption, centred, the way
// a catalogue of an exhibition prints them.

import type { LookCardProps, LookGrid } from "../../types";
import { CardClip } from "../../../helpers/clip-mark";
import { cardName } from "../../../helpers/product-name";
import { StoreLink } from "../../../helpers/store-context";
import { CardBuy, LookPrice, LowStock, ProductPhoto, cardLine, productHref } from "../shared";

// An odd number of scents would leave a hole at the end of the wall, so
// then the first one hangs twice as wide.
const CSS = `
.hung:first-child:nth-last-child(odd){grid-column:span 2}
.hung:first-child:nth-last-child(odd) .hung-photo{aspect-ratio:1}
@media (min-width:768px){.hung:first-child:nth-last-child(odd) .hung-frame{flex:1}.hung:first-child:nth-last-child(odd) .hung-photo{aspect-ratio:auto;height:100%}}
`;

function GalleryCard({ product, locale, priority, lowStockThreshold }: LookCardProps) {
  const line = cardLine(product);
  return (
    <article className="hung flex flex-col text-center">
      <style href="bk-gallery-card" precedence="bk-sections">{CSS}</style>
      <div className="hung-frame relative">
        <StoreLink href={productHref(product)} aria-label={product.name} className="hung-photo group relative block aspect-[3/4] overflow-hidden bg-bk-surface-alt">
          <ProductPhoto
            product={product}
            priority={priority}
            sizes="(min-width:1024px) 640px, 100vw"
            className="object-[50%_62%] transition-transform duration-1000 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <CardClip product={product} locale={locale} />
        </StoreLink>
        <div className="absolute inset-x-0 bottom-3 flex justify-center">
          <CardBuy product={product} locale={locale} onPhoto />
        </div>
      </div>
      <StoreLink href={productHref(product)} className="mt-4 flex flex-col items-center px-1">
        <span className="font-bk-display text-[1.45rem] font-semibold leading-snug text-balance lg:text-[1.65rem]">{cardName(product)}</span>
        {line && <span className="mt-0.5 line-clamp-2 max-w-[18rem] text-sm leading-relaxed text-bk-ink-soft">{line}</span>}
        <LookPrice product={product} locale={locale} className="mt-auto justify-center pt-2 text-[0.95rem]" />
        <LowStock product={product} threshold={lowStockThreshold} locale={locale} />
      </StoreLink>
    </article>
  );
}

function GalleryHeading({ heading, subheading }: { heading: string; subheading: string; eyebrow: string; locale: LookCardProps["locale"] }) {
  return (
    <div className="mb-8 pt-8 text-center lg:mb-14 lg:pt-14">
      <h2 className="font-bk-display text-[2.2rem] font-semibold leading-[1.3] lg:text-[3.4rem]">{heading}</h2>
      {subheading && <p className="mt-1 text-bk-ink-soft">{subheading}</p>}
    </div>
  );
}

export const galleryGrid: LookGrid = {
  Card: GalleryCard,
  gridClassName: "grid grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-4 md:gap-x-5 md:gap-y-16",
  boxClassName: "mx-auto max-w-[80rem]",
  Heading: GalleryHeading,
};
