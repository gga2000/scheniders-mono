"use client";

import Image from "next/image";
import { useSay } from "@/components/store-looks/use-say";
import { wallLook } from "@/lib/look-shops/wall-looks";

/** The picked look, beside the button that goes on with it: its own picture
 *  on the wall may be far up the page. */
export function PickedLook({ lookId }: { lookId: string }) {
    const say = useSay();
    const look = wallLook(lookId);
    if (!look) return null;
    return (
        <span data-testid="picked-look" className="flex min-w-0 items-center gap-2.5 text-sm font-semibold">
            <Image src={look.picture} alt="" width={28} height={42} unoptimized className="h-[42px] w-7 shrink-0 rounded-md object-cover object-top" />
            <bdi className="truncate">{say(look.name_i18n)}</bdi>
        </span>
    );
}
