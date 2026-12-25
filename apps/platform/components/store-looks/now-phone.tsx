"use client";

import Image from "next/image";
import { LiveShopPhone } from "@/components/shared/live-shop-phone";
import { PHONE_BEZEL, PhoneFrame } from "@/components/shared/phone-frame";
import { useElementSize } from "@scheniders/ui/use-element-size";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { ShopNamePoster } from "./look-poster";

/** A phone's screen, before it is scaled to the room there is. */
const SCREEN = { width: 390, height: 800 };
const WIDEST = 214;
/** On the dark column a phone has its edge lit and throws no shadow. */
const ON_INK = "shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.18)]";

/** How wide the phone can be in a room this high. */
const widthIn = (height: number) => Math.min(WIDEST, Math.floor(((height - 2 * PHONE_BEZEL) * SCREEN.width) / SCREEN.height) + 2 * PHONE_BEZEL);

/** The merchant's shop on a phone, as large as the column beside the wall has
 *  room for. */
export function NowPhone({ url, name, title }: {
    /** Null while its address is being looked up. */
    url: string | null;
    name: string;
    title: string;
}) {
    const [room, { height }] = useElementSize<HTMLDivElement>();
    return (
        <div ref={room} className="min-h-0 flex-1 overflow-hidden max-lg:hidden">
            {height > 2 * PHONE_BEZEL && <LiveShopPhone url={url} name={name} title={title} width={widthIn(height)} className={ON_INK} />}
        </div>
    );
}

/** A shop nobody has seen yet has no page to show: the picture of its look. */
export function ClosedShopPhone({ look, name }: { look: WallLook | null; name: string }) {
    const [room, { height }] = useElementSize<HTMLDivElement>();
    const width = widthIn(height);
    const screen = ((width - 2 * PHONE_BEZEL) * SCREEN.height) / SCREEN.width;
    return (
        <div ref={room} className="min-h-0 flex-1 overflow-hidden max-lg:hidden">
            {height > 2 * PHONE_BEZEL && (
                <PhoneFrame width={width} height={screen} className={ON_INK} screenClassName="overflow-hidden">
                    {look ? (
                        <Image src={look.long_picture} alt="" width={560} height={942} unoptimized className="block h-auto w-full" />
                    ) : (
                        <ShopNamePoster name={name} />
                    )}
                </PhoneFrame>
            )}
        </div>
    );
}
