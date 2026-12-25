"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatCount } from "@/lib/utils";

/** What the link did this week. Wholesale orders come by chat, so only opens are known for that one. */
export function ListNumbers({ opens, orders }: { opens: number; orders: number | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <dl className="flex gap-7 pe-1">
            {([["opens", opens], ["orders", orders]] as const).map(
                ([key, count]) =>
                    count !== null && (
                        <div key={key} className="flex flex-col-reverse items-end">
                            <dt dir={dir} className="text-[13px] text-foreground/65">{t(`priceList.${key}`, { count })}</dt>
                            <dd className="text-[30px] font-extrabold leading-tight tabular-nums text-foreground">{formatCount(count)}</dd>
                        </div>
                    ),
            )}
        </dl>
    );
}
