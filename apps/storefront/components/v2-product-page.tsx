// =====================================================================
// V2ProductPage — one product rendered through the store's product stack
// =====================================================================
// The body of `/products/[slug]` for a v2 store: the product hydrated with
// its gallery, priced variants and approved reviews, the product page's
// sections, and the Product + Breadcrumb structured data. Shared with the
// home route, which renders it for a one-product store
// (`commerce.single_product_id`), so an ad that links to the bare domain
// lands on the same offer as the product URL, with no redirect.
// =====================================================================

import { summarizeDelivery, withRoadNow, withOfferPrice, type PageConfig, type StoreConfigV2 } from "@scheniders/shared";
import { getTenantPublicStats, listApprovedReviews, listProducts } from "@/lib/queries";
import { optionalPart } from "@/lib/catalog-lookup";
import { shopperOffers } from "@/lib/store-offers";
import { buildRuntimeContext } from "@/lib/storefront-runtime";
import type { Category, Product, ProductVariant, Tenant } from "@/lib/types";
import { V2Page } from "@/components/v2-page";
import { JsonLd } from "@/components/json-ld";
import {
  getStorefrontBase,
  productJsonLd,
  breadcrumbJsonLd,
  shippingDetailsJsonLd,
  returnPolicyJsonLd,
  storeDisplayName,
} from "@/lib/seo";

export async function V2ProductPage({
  tenantParam,
  tenant,
  product,
  v2,
  page,
  images,
  variants,
  categories,
}: {
  tenantParam: string;
  tenant: Tenant;
  product: Product;
  v2: StoreConfigV2;
  page: PageConfig;
  images: string[];
  variants: ProductVariant[];
  categories: Category[];
}) {
  const locale = v2.default_locale ?? "ar";
  const runtime = buildRuntimeContext({
    pageId: "product",
    locale,
    now: new Date(),
    productId: product.id,
  });
  // P1-13: approved reviews ride in on the product so product_reviews
  // renders its list in the SSR HTML (the client fetch is revalidation only).
  const [related, reviews, publicStats, offers] = await Promise.all([
    optionalPart(listProducts(tenant.id, { limit: 24, withAttributes: true }), []),
    listApprovedReviews(tenant.id, product.id),
    getTenantPublicStats(tenant.id),
    shopperOffers(tenant.id),
  ]);
  // A variant row without its own price sells at the product's price (its
  // offer price already). A variant with its own price takes the shop's
  // plain price offers here, as the checkout prices it.
  const now = new Date();
  const pricedVariants = variants.map((v) => {
    if (v.price == null) return { ...v, price: product.price };
    const offered = withOfferPrice({ id: product.id, price: v.price }, offers, now);
    return offered.price < v.price ? { ...v, price: offered.price, compare_at_price: v.price } : v;
  });
  const hydratedProduct = { ...product, images, variants: pricedVariants, reviews };

  const { baseUrl } = await getStorefrontBase(tenantParam);
  const ar = locale === "ar";
  const productUrl = `${baseUrl}/products/${encodeURIComponent(product.slug ?? product.id)}`;
  const inStock = (product.stock_quantity ?? 0) - (product.reserved_quantity ?? 0) > 0;
  // Delivery and returns in the rich result come from the SAME config the
  // checkout charges and the product page shows — never a default. Both are
  // omitted when the merchant has not configured them.
  const commerce = withRoadNow(v2.commerce, now);
  // The offer is one unit at the offer price, so the fee is the one that
  // basket pays — a free-delivery threshold the price already clears is
  // honoured here exactly as the checkout honours it.
  const delivery = summarizeDelivery(commerce, {
    subtotalIqd: product.price,
    itemCount: 1,
  });
  const shippingDetails = shippingDetailsJsonLd({
    minFeeIqd: delivery.fee.min,
    maxFeeIqd: delivery.fee.max,
    etaHours: delivery.eta_hours,
  });
  const returnPolicy = returnPolicyJsonLd(commerce);
  return (
    <>
      <JsonLd
        data={[
          productJsonLd({
            name: product.name,
            url: productUrl,
            image: images.length > 0 ? images : product.image_url,
            description: product.description ?? null,
            price: product.price,
            listPrice: product.compare_at_price ?? null,
            inStock,
            brand: product.brand?.trim() || storeDisplayName(tenant),
            seller: storeDisplayName(tenant),
            ratingAverage: product.avg_rating ?? null,
            ratingCount: product.review_count ?? null,
            sku: product.sku ?? null,
            ...(shippingDetails ? { shippingDetails } : {}),
            ...(returnPolicy ? { returnPolicy } : {}),
          }),
          breadcrumbJsonLd([
            { name: ar ? "الرئيسية" : "Home", url: baseUrl || "/" },
            { name: ar ? "المنتجات" : "Products", url: `${baseUrl}/products` },
            { name: product.name, url: productUrl },
          ]),
        ]}
      />
      <V2Page
        v2={v2}
        page={page}
        runtime={runtime}
        renderCtx={{
          tenant,
          products: related,
          categories,
          product: hydratedProduct,
          public_stats: publicStats ?? undefined,
        }}
      />
    </>
  );
}
