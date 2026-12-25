// =====================================================================
// V2ProductPage — one product rendered through the store's product stack
// =====================================================================
// The body of `/products/[slug]` for a v2 store: the product as its page
// draws it (lib/page-data), the product page's sections, and the
// Product + Breadcrumb structured data. Shared with the home route, which
// renders it for a one-product store (`commerce.single_product_id`), so an
// ad that links to the bare domain lands on the same offer as the product
// URL, with no redirect.
// =====================================================================

import { summarizeDelivery, withRoadNow, type PageConfig, type StoreConfigV2 } from "@scheniders/shared";
import { listCategories } from "@/lib/queries";
import { loadProductPage } from "@/lib/page-data";
import { buildRuntimeContext } from "@/lib/storefront-runtime";
import type { Product, Tenant } from "@/lib/types";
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
}: {
  tenantParam: string;
  tenant: Tenant;
  product: Product;
  v2: StoreConfigV2;
  page: PageConfig;
}) {
  const locale = v2.default_locale ?? "ar";
  const now = new Date();
  const runtime = buildRuntimeContext({
    pageId: "product",
    locale,
    now,
    productId: product.id,
  });
  const [{ product: shown, related, categoryProductIds, publicStats }, categories] = await Promise.all([
    loadProductPage(tenant.id, product),
    listCategories(tenant.id),
  ]);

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
            image: shown.images.length > 0 ? shown.images : product.image_url,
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
          product: shown,
          category_product_ids: categoryProductIds,
          public_stats: publicStats,
        }}
      />
    </>
  );
}
