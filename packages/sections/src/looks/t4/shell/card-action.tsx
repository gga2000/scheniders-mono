import type { LocaleCode } from "@scheniders/shared";
import type { Product } from "../../../types";
import { CatalogCardAdd } from "../../../helpers/catalog-card-add";
import { chromeString } from "../../../helpers/chrome-strings";
import { StoreLink } from "../../../helpers/store-context";
import type { ProductTile } from "./product-tile";
import { t4String } from "./strings";

/** What a card offers: add it, choose its option on its page, or «نفد». */
export function CardAction({ product, tile, locale, className }: { product: Product; tile: ProductTile; locale: LocaleCode; className: string }) {
  if (tile.left === 0) return <span className={`${className} ${className}-out`}>{chromeString("sold_out", locale)}</span>;
  return (
    <div className={className}>
      {tile.byVariant || product.box_slots ? (
        <StoreLink href={tile.href}>{t4String("choose", locale)}</StoreLink>
      ) : (
        <CatalogCardAdd product={product} maxQty={tile.left} locale={locale} />
      )}
    </div>
  );
}
