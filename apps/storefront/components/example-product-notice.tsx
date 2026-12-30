import Link from "next/link";
import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { Said } from "@scheniders/sections/helpers/voice";
import type { Product } from "@/lib/types";

const COPY = {
  eyebrow: { ar: "منتج مثال", en: "Example product", ku: "بەرهەمی نموونە" },
  body: {
    ar: "هذا منتج مثال حتى تشوف شكل المتجر. صاحب المتجر راح يضيف منتجاته قريباً، وهسه ما ينطلب.",
    en: "This is an example so you can see how the store looks. The shop will add its own products soon, and this one cannot be ordered.",
    ku: "ئەمە بەرهەمێکی نموونەیە بۆ ئەوەی شێوەی فرۆشگاکە ببینیت. خاوەنی فرۆشگاکە بەم زووانە بەرهەمەکانی خۆی زیاد دەکات، و ئێستا ناتوانیت داوای ئەمە بکەیت.",
  },
  products: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
  home: { ar: "الرئيسية", en: "Home", ku: "سەرەکی" },
} satisfies Record<string, I18nString>;

const PILL =
  "inline-flex min-h-12 w-full items-center justify-center px-6 py-3 font-display text-base font-bold " +
  "transition-[transform,opacity] duration-bk-fast motion-reduce:transition-none hover:opacity-90 active:scale-[0.98]";

/**
 * The page a new store's example product opens: its photo, name and price,
 * a plain line that it is an example and cannot be ordered, and the way back.
 * No order form, so nothing can be bought.
 */
export function ExampleProductNotice({
  product,
  locale,
  base,
}: {
  product: Product;
  locale: LocaleCode;
  base: string;
}) {
  const t = (s: I18nString) => resolveI18n(s, locale);
  return (
    <div className="px-4 py-bk-section" data-example-product>
      <div className="mx-auto max-w-md">
        {product.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- a fixed local example photo, already sized (800 px webp)
          <img
            src={product.image_url}
            alt={product.name}
            width={800}
            height={800}
            className="aspect-square w-full object-cover"
            style={{ borderRadius: "var(--bk-radius-card, 1rem)" }}
          />
        )}
        <p className="mt-bk-md font-label text-[11px] font-bold bk-caps tracking-[0.2em] text-bk-ink-soft">
          {t(COPY.eyebrow)}
        </p>
        <h1
          className="mt-bk-xs font-display text-bk-h1 font-black text-balance"
          style={{ fontFamily: "var(--bk-font-display, inherit)", color: "var(--bk-ink, #1a1a1a)" }}
        >
          {product.name}
        </h1>
        <p className="mt-bk-xs font-display text-xl font-bold tabular-nums" style={{ color: "var(--bk-ink, #1a1a1a)" }}>
          <bdi>{formatPrice(product.price, locale)}</bdi>
        </p>
        <p
          className="mt-bk-md p-bk-md font-body text-base text-pretty"
          style={{
            backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
            borderRadius: "var(--bk-radius-card, 1rem)",
            color: "var(--bk-ink, #1a1a1a)",
          }}
        >
          <Said>{t(COPY.body)}</Said>
        </p>
        <div className="mt-bk-lg flex flex-col gap-bk-xs">
          <Link
            href={`${base}/products`}
            className={PILL}
            style={{
              backgroundColor: "var(--bk-primary, #1a1a1a)",
              color: "var(--bk-on-primary, #ffffff)",
              borderRadius: "var(--bk-radius-pill, 9999px)",
              fontFamily: "var(--bk-font-display, inherit)",
            }}
          >
            <Said>{t(COPY.products)}</Said>
          </Link>
          <Link
            href={`${base}/`}
            className="inline-flex min-h-11 items-center justify-center font-label text-sm font-bold underline underline-offset-4 text-bk-ink-soft hover:text-bk-ink"
          >
            {t(COPY.home)}
          </Link>
        </div>
      </div>
    </div>
  );
}
