"use client";

import Image from "next/image";
import { useLanguage } from "@/hooks/use-language";
import { PHOTO_FEELS, type PhotoFeel } from "@/lib/product-photos/shop-look";
import { cn } from "@/lib/utils";
import { CHOSEN } from "./pick-tick";

/** How the photos in a place are taken, each way shown on the same bottle in the same cafe. */
export function FeelPicker({ value, onChange }: { value: PhotoFeel; onChange: (feel: PhotoFeel) => void }) {
    const { t } = useLanguage();
    return (
        <section className="space-y-3">
            <h2 className="text-base font-bold text-foreground">{t("photos.shopLook.feel")}</h2>
            <div role="radiogroup" aria-label={t("photos.shopLook.feel")} className="grid grid-cols-2 gap-4 lg:px-1.5">
                {PHOTO_FEELS.map((feel) => (
                    <button key={feel} type="button" role="radio" aria-checked={feel === value} aria-label={t(`photos.shopLook.feel.${feel}`)} onClick={() => onChange(feel)} className="group text-start">
                        <span className={cn("block aspect-[4/3] overflow-hidden rounded-[22px] bg-foreground/8", feel === value && CHOSEN)}>
                            <Image src={`/assets/looks/feel-${feel}.webp`} alt="" width={320} height={240} unoptimized className="h-full w-full object-cover" />
                        </span>
                        <span className={cn("mt-2.5 block text-[15px] leading-tight text-foreground", feel === value ? "font-bold" : "font-medium group-hover:underline")}>{t(`photos.shopLook.feel.${feel}`)}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-[var(--foreground-muted)]">{t(`photos.shopLook.feel.${feel}How`)}</span>
                    </button>
                ))}
            </div>
        </section>
    );
}
