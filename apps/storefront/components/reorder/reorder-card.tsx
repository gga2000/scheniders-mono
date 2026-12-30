import Image from "next/image";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { namesLine } from "@scheniders/shared/basket-link";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import { greetingName } from "@scheniders/shared/greeting-name";
import type { SectionTenant } from "@scheniders/sections";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import { Said } from "@scheniders/sections/helpers/voice";
import type { LastOrder } from "@/lib/reorder";
import { ReorderOpener } from "./reorder-opener.lazy";
import { R } from "./strings";

/** «هلا زينب، نوّرتنا»: a phone that ordered here before sees its last order, and one button that orders it again. */
export function ReorderCard({ tenant, last, governorate, whatsapp, locale, className }: {
  tenant: SectionTenant;
  last: LastOrder;
  governorate: GovernorateCode | null;
  whatsapp: string | null;
  locale: LocaleCode;
  /** The room around it on its page. */
  className: string;
}) {
  const name = greetingName(last.customer?.customer_name);
  const products = [...new Map(last.lines.map((line) => [line.product_id, line])).values()];
  const pieces = namesLine(products.map((line) => line.title), locale);
  const photos = products.flatMap((line) => line.image ?? []).slice(0, 2);
  return (
    <ReorderOpener tenant={tenant} last={last} governorate={governorate} whatsapp={whatsapp} locale={locale} className={className}>
      <div className={cn("flex items-center gap-3.5", readingRowClass(locale))}>
        {photos.length > 0 ? (
          <div className={cn("flex shrink-0", readingRowClass(locale))}>
            {photos.map((photo, i) => (
              <span key={photo} className={cn("relative box-content h-16 w-16 overflow-hidden rounded-[14px] bg-bk-surface-alt", i > 0 && cn("border-[3px] border-bk-surface-alt", locale === "en" ? "-ml-[18px]" : "-mr-[18px]"))}>
                <Image src={photo} alt="" fill sizes="64px" className="object-cover" />
              </span>
            ))}
          </div>
        ) : null}
        <div className={cn("min-w-0 flex-1", readingTextClass(locale))}>
          <h2 className="text-balance font-bk-display text-[19px] font-black leading-[1.3]">{name ? <Said fill={{ name }}>{resolveI18n(R.hello, locale)}</Said> : <Said>{resolveI18n(R.helloThere, locale)}</Said>}</h2>
          <p className="mt-0.5 line-clamp-2 text-pretty font-bk-body text-sm text-bk-ink-soft"><Said fill={{ pieces }}>{resolveI18n(R.last, locale)}</Said></p>
        </div>
      </div>
    </ReorderOpener>
  );
}
