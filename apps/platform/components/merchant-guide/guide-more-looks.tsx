"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { STORE_LOOKS_PATH } from "@/lib/merchant-guide/steps";
import { cn } from "@/lib/utils";

/**
 * The fourth tile on the guide's look card, as big as the three looks: a
 * small wall of other looks and how many more there are, opening the whole
 * wall (Ali, 25 Dec 2026: "make it more prominent that there are more
 * templates"). Needs looks.css, which the card brings.
 */
export function GuideMoreLooks({ looks, count }: {
    /** A few of the other looks, from moreLookPictures. */
    looks: readonly WallLook[];
    /** How many looks the wall has besides the ones on the card. */
    count: number;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();

    return (
        <Link href={STORE_LOOKS_PATH} data-testid="merchant-guide-look-all" className="group/more flex min-h-0 min-w-0 flex-col rounded-[22px]">
            <span className="relative block aspect-[560/760] w-full overflow-hidden rounded-[22px] bg-(--looks-sand) shadow-[0_18px_30px_-22px_rgb(29_23_21/0.67)] md:aspect-auto md:min-h-0 md:flex-1">
                <span
                    className="absolute inset-0 grid grid-cols-2 grid-rows-3 gap-1 p-1 group-hover/more:scale-[1.06]"
                    // The app's rule for every element (app/globals.css) outweighs a transition class.
                    style={{ transition: "scale 0.6s cubic-bezier(0.2, 0.7, 0.2, 1)" }}
                >
                    {looks.map((look) => (
                        <Image
                            key={look.id}
                            src={look.picture}
                            alt=""
                            width={560}
                            height={942}
                            unoptimized
                            className="h-full w-full rounded-[14px] object-cover object-top"
                            style={{ background: look.ground }}
                        />
                    ))}
                </span>
                <span className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[rgb(29_23_21/0.9)] via-[rgb(29_23_21/0.5)] to-transparent" />
                <span className="absolute inset-x-0 bottom-0 grid justify-items-center px-3 pb-4 text-center text-white">
                    <span dir="ltr" className={cn(FERMI_DISPLAY, "text-[clamp(40px,4vw,56px)] font-extrabold leading-none tabular-nums")}>
                        +{count}
                    </span>
                    <span dir={dir} className="mt-1 text-[16px] font-semibold text-white/90">
                        {t("guide.look.more")}
                    </span>
                </span>
            </span>
            <span className={cn(FERMI_DISPLAY, "mt-2.5 flex items-center justify-center gap-1.5 text-[22px] font-bold leading-tight text-(--looks-go)")}>
                <bdi>{t("looks.all")}</bdi>
                <ArrowRight className="size-5" aria-hidden="true" />
            </span>
        </Link>
    );
}
