"use client";

import Image from "next/image";
import { useAuth } from "@/components/auth/auth-provider";
import { FIRST_SHOP_LOOK, shopStyle, type ShopLook } from "@/lib/product-photos/shop-look";
import type { PhotoBackground } from "@/lib/product-photos/looks";
import { CleanExample } from "./clean-example";
import { lookPicture } from "./look-picture";
import type { ToMake } from "./make-looks";
import { PlacePicture } from "./place-picture";
import { SetExample } from "./set-example";

interface MakeExampleProps {
    what: ToMake;
    /** The merchant's own words for the place, as far as they are written. */
    words: string;
    background: PhotoBackground;
    look: ShopLook | null;
}

/** What a look does, on the example bottle: it fills its square. */
export function MakeExample({ what, words, background, look }: MakeExampleProps) {
    const { tenantId } = useAuth();
    if (what === "set") return <SetExample />;
    if (what === "clean") return <CleanExample background={background} />;
    if (what === "auto") {
        const shown = look ?? FIRST_SHOP_LOOK;
        return <PlacePicture place={shown.place} words={shown.words} style={shopStyle(tenantId ?? "", shown.turn)} small className="rounded-none" />;
    }
    if (what === "words") return <PlacePicture place="words" words={words.trim() || null} style={shopStyle(tenantId ?? "", 0)} small className="rounded-none" />;
    return <Image src={lookPicture(what)} alt="" width={400} height={400} unoptimized className="h-full w-full object-cover" />;
}
