"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";

/** Under the discount: how much more may come off before «آخر سعر», or how far under it the order went. */
export function FloorRoomLine({ room }: { room: number | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    if (room === null) return null;
    return (
        <bdi
            dir={dir}
            data-testid="floor-room"
            className={cn("w-fit text-left text-xs font-semibold tabular-nums max-md:text-start max-md:text-[14px]", room < 0 ? "text-red-700 dark:text-red-300" : "text-violet-800 dark:text-violet-200")}
        >
            {room < 0
                ? t("floor.under", { amount: formatIQD(-room) })
                : room === 0
                  ? t("floor.reached")
                  : t("floor.room", { amount: formatIQD(room) })}
        </bdi>
    );
}
