"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { SET_LOOKS } from "@/lib/product-photos/looks";
import { cn, formatIQD } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { ExampleReveal } from "./example-reveal";
import { lookPicture } from "./look-picture";

export type ToMake = "clean" | "set";

interface MakeChoiceProps {
    offer: PhotoEditOffer;
    value: ToMake;
    onChange: (value: ToMake) => void;
}

/** What to get out of the photo, each shown on an example with its price: one clean photo, or four. */
export function MakeChoice({ offer, value, onChange }: MakeChoiceProps) {
    const { t } = useLanguage();
    return (
        <div role="radiogroup" aria-label={t("photos.make.what")} className="space-y-2.5">
            <p className="text-lg font-bold text-foreground">{t("photos.make.what")}</p>
            <div className="grid grid-cols-2 gap-3">
                <Choice what="clean" fee={offer.feeIqd} on={value === "clean"} onPick={() => onChange("clean")}>
                    <ExampleReveal />
                </Choice>
                <Choice what="set" fee={offer.setFeeIqd} on={value === "set"} onPick={() => onChange("set")}>
                    <span className="grid aspect-square grid-cols-2 gap-1.5">
                        {SET_LOOKS.map((look) => (
                            <Image key={look} src={lookPicture(look)} alt="" width={160} height={160} unoptimized className="h-full w-full rounded-xl object-cover" />
                        ))}
                    </span>
                </Choice>
            </div>
            <p className="text-center text-[13px] text-[var(--foreground-muted)]">{t("photos.set.example")}</p>
        </div>
    );
}

interface ChoiceProps {
    what: ToMake;
    fee: number;
    on: boolean;
    onPick: () => void;
    /** Its example. */
    children: ReactNode;
}

function Choice({ what, fee, on, onPick, children }: ChoiceProps) {
    const { t } = useLanguage();
    return (
        <button type="button" role="radio" aria-checked={on} aria-label={t(`photos.make.${what}`)} onClick={onPick} className={cn("relative flex flex-col gap-2.5 rounded-3xl bg-[var(--card-bg)] p-2.5 text-start", on && "ring-[3px] ring-[#d91f36]")}>
            {children}
            <span className="block space-y-0.5 px-1 pb-1">
                <b className="block text-base leading-snug text-foreground">{t(`photos.make.${what}`)}</b>
                <span className="block text-[13px] leading-snug text-[var(--foreground-muted)]">{t(`photos.make.${what}How`)}</span>
                {fee > 0 && <bdi className={cn(DISPLAY, "block pt-1 text-xl text-foreground")}>{formatIQD(fee)}</bdi>}
            </span>
            {on && (
                <span className="absolute end-4 top-4 grid h-7 w-7 place-items-center rounded-full bg-[#d91f36] text-white">
                    <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                </span>
            )}
        </button>
    );
}
