import type { ReactNode } from "react";
import Image from "next/image";
import { Store } from "lucide-react";
import type { WallLook } from "@/lib/look-shops/wall-looks";

/** A look the shop keeps besides the one it has: a small picture of it, its
 *  name, what it is to the shop, and what can be done with it. */
export function KeptLook({ look, name, line, children }: {
    /** Null for a look of the merchant's own making. */
    look: WallLook | null;
    name: string;
    line: string;
    children: ReactNode;
}) {
    return (
        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-white/[0.11] p-3">
            <div className="flex items-center gap-3">
                {look ? (
                    <Image src={look.picture} alt="" width={34} height={52} unoptimized className="h-[52px] w-[34px] shrink-0 rounded-lg object-cover object-top" />
                ) : (
                    <span className="grid h-[52px] w-[34px] shrink-0 place-items-center rounded-lg bg-[#efe6d9] text-[#1d1715]">
                        <Store className="size-4" aria-hidden="true" />
                    </span>
                )}
                <span className="min-w-0">
                    <span className="block truncate font-bold"><bdi>{name}</bdi></span>
                    <span className="block text-[15px] text-white/80"><bdi>{line}</bdi></span>
                </span>
            </div>
            {children}
        </div>
    );
}
