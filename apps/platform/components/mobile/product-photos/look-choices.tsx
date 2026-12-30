"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoLook } from "@/lib/product-photos/looks";
import { lookPicture } from "./look-picture";

interface LookChoicesProps<Look extends Exclude<PhotoLook, "words">> {
    looks: readonly Look[];
    /** The one asked for just now. */
    making: PhotoLook | null;
    busy: boolean;
    onPick: (look: Look) => void;
}

/** Looks by their picture, three in a row. A tap makes the photo. */
export function LookChoices<Look extends Exclude<PhotoLook, "words">>({ looks, making, busy, onPick }: LookChoicesProps<Look>) {
    const { t } = useLanguage();
    return (
        <ul className="grid grid-cols-3 gap-2.5">
            {looks.map((look) => (
                <li key={look}>
                    <button type="button" disabled={busy} onClick={() => onPick(look)} className="block w-full space-y-1.5 text-center disabled:opacity-60">
                        <span className="relative block overflow-hidden rounded-2xl">
                            <Image src={lookPicture(look)} alt="" width={240} height={240} unoptimized className="aspect-square w-full object-cover" />
                            {making === look && (
                                <span className="absolute inset-0 grid place-items-center bg-[#1d1715]/50 text-white">
                                    <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
                                </span>
                            )}
                        </span>
                        <span className="block text-sm font-medium text-foreground">{t(`photos.look.${look}`)}</span>
                    </button>
                </li>
            ))}
        </ul>
    );
}
