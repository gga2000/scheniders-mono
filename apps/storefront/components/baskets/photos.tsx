import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { readingRowClass } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import { PHOTOS_SHOWN } from "@/lib/basket-picture";

/** A photo of each product side by side, as the link's picture shows them: the last one counts what does not fit. Lower on a short screen, so the first field still shows. */
export function BasketPhotos({ photos, products, locale }: { photos: readonly string[]; products: number; locale: LocaleCode }) {
  const shown = photos.slice(0, PHOTOS_SHOWN);
  if (shown.length === 0) return null;
  const rest = shown.length === PHOTOS_SHOWN && products > PHOTOS_SHOWN ? products - PHOTOS_SHOWN + 1 : 0;
  return (
    <div className={cn("my-4 flex", shown.length > 2 ? "gap-2" : "gap-3", readingRowClass(locale))}>
      {shown.map((photo, i) => (
        <div key={`${i}:${photo}`} className={cn("relative min-w-0 flex-1 overflow-hidden rounded-[14px] bg-bk-surface-alt", shown.length === 1 ? "aspect-[3/2] max-h-[28svh]" : "aspect-square max-h-[21svh]")}>
          <Image src={photo} alt="" fill priority sizes={`(min-width: 448px) ${Math.ceil(416 / shown.length)}px, ${Math.ceil(100 / shown.length)}vw`} className="object-cover" />
          {rest > 0 && i === shown.length - 1 ? (
            <span className="absolute inset-0 flex items-center justify-center bg-bk-ink/60 font-bk-display text-2xl font-bold tabular-nums text-bk-surface">+{rest}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}
