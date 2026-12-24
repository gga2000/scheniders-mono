import type { Metadata } from "next";
import { resolveStoreTenant, requireProduct } from "@/lib/route-guards";
import {
  getProductBySlug,
  getProductImages,
  getProductVariants,
  listCategories,
  listProducts,
} from "@/lib/queries";
import { StoreHeader } from "@/components/storefront/StoreHeader";
import { StoreFooter } from "@/components/storefront/StoreFooter";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";
import { SchneidersPageShell } from "@/components/schneiders/page-shell";
import { SchneidersProductDetailClient } from "@/components/schneiders/product-detail-client";
import { SchneidersProductCard } from "@/components/schneiders/product-card";
import { ScribbleHeading } from "@/components/schneiders/primitives";
import { buildRuntimeContext, pickV2Page } from "@/lib/storefront-runtime";
import { V2ProductPage } from "@/components/v2-product-page";
import { getStorefrontBase, metaDescription, storeDisplayName } from "@/lib/seo";
import { storeOffersOn } from "@/lib/offer-gate";
import { optionalPart } from "@/lib/catalog-lookup";
import { liveStoreExamples } from "@/lib/example-products";
import { V2Page } from "@/components/v2-page";
import { ExampleProductNotice } from "@/components/example-product-notice";

interface Props {
  params: Promise<{ tenant: string; slug: string }>;
}

// A product page must carry a product-specific title — without this it inherits
// the tenant-level layout metadata (the store's generic SEO title), which is wrong
// for SEO and link previews. getTenantBySlug / getProductBySlug are React-cached,
// so this shares the same fetches as the page body (no extra DB round-trips).
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant: tenantParam, slug } = await params;
  const tenant = await resolveStoreTenant(tenantParam);
  if (!tenant) return { title: "Store not found" };

  const product = await getProductBySlug(tenant.id, slug);
  if (!product) {
    // A new store's example product: titled, kept out of search engines.
    const example = (await liveStoreExamples(tenant)).find((p) => p.slug === slug);
    if (example) {
      return { title: `${example.name} — ${storeDisplayName(tenant)}`, robots: { index: false, follow: true } };
    }
    return {}; // the route's layout has already answered 404 or redirected
  }

  const title = `${product.name} — ${storeDisplayName(tenant)}`;
  const description = metaDescription(product.meta_description ?? product.description);
  const { baseUrl } = await getStorefrontBase(tenantParam);
  const productUrl = baseUrl
    ? `${baseUrl}/products/${encodeURIComponent(product.slug ?? product.id)}`
    : undefined;
  return {
    title,
    ...(description ? { description } : {}),
    ...(productUrl ? { alternates: { canonical: productUrl } } : {}),
    openGraph: {
      type: "website",
      title,
      ...(description ? { description } : {}),
      ...(productUrl ? { url: productUrl } : {}),
      ...(product.image_url ? { images: [{ url: product.image_url }] } : {}),
    },
    twitter: {
      card: product.image_url ? "summary_large_image" : "summary",
      title,
      ...(description ? { description } : {}),
      ...(product.image_url ? { images: [product.image_url] } : {}),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { tenant: tenantParam, slug } = await params;
  // The layout already ran this guard above the skeleton — it set the 404 or
  // the merchant's redirect (N3) — so here it is a cached, narrowed read.
  const { tenant, product, example } = await requireProduct(tenantParam, slug);

  if (example) {
    const cfg = tenant.store_config_v2 ?? null;
    const [categories, { storeBase }] = await Promise.all([
      listCategories(tenant.id),
      getStorefrontBase(tenantParam),
    ]);
    const locale = cfg?.default_locale ?? "ar";
    const notice = <ExampleProductNotice product={product} locale={locale} base={storeBase} />;
    if (!cfg) return <main>{notice}</main>;
    return (
      <V2Page
        v2={cfg}
        page={{ page_id: "product", sections: [] }}
        runtime={buildRuntimeContext({ pageId: "product", locale, now: new Date() })}
        renderCtx={{ tenant, products: [], categories }}
        lead={() => notice}
      />
    );
  }

  const [images, variants, categories, offersOn] = await Promise.all([
    getProductImages(tenant.id, product.id),
    getProductVariants(tenant.id, product.id),
    listCategories(tenant.id),
    storeOffersOn(tenant.id),
  ]);
  // The order form's add-on box belongs to shops with offers (25,000 plans
  // and up, not paused). The checkout prices it the same way.
  const shown = offersOn ? product : { ...product, order_bumps: [], order_bump_products: [] };

  const allImages = images.length > 0 ? images : product.image_url ? [product.image_url] : [];

  const v2 = tenant.store_config_v2 ?? null;
  const v2Page = pickV2Page(v2, "product");
  if (v2 && v2Page) {
    return (
      <V2ProductPage
        tenantParam={tenantParam}
        tenant={tenant}
        product={shown}
        v2={v2}
        page={v2Page}
        images={allImages}
        variants={variants}
        categories={categories}
      />
    );
  }

  const whatsappNumber = tenant.store_config?.contact?.whatsapp_number;
  const template = tenant.store_config?.template ?? "schneiders";

  if (template === "schneiders") {
    const related = (await optionalPart(listProducts(tenant.id, { limit: 6, withAttributes: true }), [])).filter((p) => p.id !== product.id).slice(0, 4);
    return (
      <SchneidersPageShell tenant={tenant} categories={categories} showBack hideBottomBar>
        <SchneidersProductDetailClient
          product={shown}
          images={allImages}
          variants={variants}
          whatsappNumber={whatsappNumber}
          schneidersConfig={tenant.store_config?.schneiders ?? null}
        />
        {related.slice(0, tenant.store_config?.schneiders?.pdp?.related_products_count ?? 4).length > 0 && (
          <section className="space-y-4 mt-10">
            <ScribbleHeading color="lilac">You may also like</ScribbleHeading>
            <div className="space-y-6">
              {related
                .slice(0, tenant.store_config?.schneiders?.pdp?.related_products_count ?? 4)
                .map((p, i) => (
                  <SchneidersProductCard
                    key={p.id}
                    product={p}
                    index={i}
                    saleSticker={tenant.store_config?.schneiders?.sale_sticker}
                  />
                ))}
            </div>
          </section>
        )}
      </SchneidersPageShell>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50">
      <StoreHeader tenant={tenant} categories={categories} />
      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <ProductDetailClient
          product={shown}
          images={allImages}
          variants={variants}
          whatsappNumber={whatsappNumber}
        />
      </main>
      <StoreFooter tenant={tenant} />
    </div>
  );
}
