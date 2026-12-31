"use client";

import { useLanguage } from "@/hooks/use-language";
import type { ListRow as Row } from "@/lib/wholesale/list-draft";
import { piecesText, type T } from "@/lib/wholesale/words";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../../amount";
import { GoodPhoto } from "../../good-photo";
import { DISPLAY, GREEN_WORDS, RED_WORDS } from "../../look";
import { PiecesStepper } from "../../pieces-stepper";
import { HeardMarkLine } from "./heard-mark-line";
import { PricePill } from "./price-pill";

/** The one thing worth knowing about this row, if any. */
function hintOf(t: T, row: Row, bulkDozens: number): { words: string; tone: string } | null {
    if (row.left < 0) return { words: t("wholesale.write.only", { pieces: piecesText(t, row.most) }), tone: RED_WORDS };
    if (row.qty > 0 && row.underCost !== null) return { words: t("wholesale.write.underCost", { amount: formatCount(row.underCost) }), tone: RED_WORDS };
    if (row.atCost) return { words: t("wholesale.goods.noOwnPrice"), tone: RED_WORDS };
    if (row.nearBulk !== null) return { words: t("wholesale.write.nearBulk", { dozens: t("wholesale.n.dozens", { count: bulkDozens }), amount: formatCount(row.nearBulk) }), tone: GREEN_WORDS };
    if (row.eatsOnline) return { words: t("wholesale.write.eatsOnline"), tone: "text-[#8a5a12] dark:text-[#ffd29a]" };
    return null;
}

/** Where a row stands, to bring it into view. */
export const rowId = (key: string) => `wholesale-row-${key}`;

/** One good on the list: its price for this shop, what stays on the shelf, and how many go. */
export function ListRow({ row, bulkDozens, onPieces, onPrice, onRight }: { row: Row; bulkDozens: number; onPieces: (pieces: number) => void; onPrice: (price: number) => void; onRight: () => void }) {
    const { t } = useLanguage();
    const hint = hintOf(t, row, bulkDozens);
    return (
        <li id={rowId(row.key)} className={cn("flex flex-wrap items-center gap-x-3 md:gap-x-4 gap-y-2.5 px-4 py-3 [contain-intrinsic-size:auto_78px] [content-visibility:auto]", row.qty > 0 && "bg-[#ffd29a]/18 dark:bg-white/[0.05]")}>
            <GoodPhoto src={row.good.image} size={54} />
            <div className="min-w-0 flex-1 basis-52">
                <div className="flex min-w-0 items-center gap-2.5">
                    <p title={row.name} className="min-w-0 truncate text-[17px] font-bold text-foreground"><bdi>{row.short}</bdi></p>
                    <PricePill row={row} onPrice={onPrice} />
                </div>
                <p className="mt-0.5 truncate text-sm font-medium text-muted-foreground">
                    {row.most === 0 ? t("wholesale.write.soldOut") : row.qty ? (row.left > 0 ? t("wholesale.write.leaves", { pieces: piecesText(t, row.left) }) : t("wholesale.write.leavesNone")) : t("wholesale.write.onShelf", { pieces: piecesText(t, row.most) })}
                </p>
                {hint && <p className={cn("text-sm font-bold", hint.tone)}>{hint.words}</p>}
            </div>
            <PiecesStepper name={row.short} value={row.qty} most={row.most} onChange={onPieces} />
            <span className={cn("w-[92px] text-right text-lg font-bold text-foreground max-md:w-auto max-md:flex-1", DISPLAY)}>{row.qty > 0 && <Amount value={row.qty * row.price} />}</span>
            {row.heard && <HeardMarkLine mark={row.heard} name={row.short} qty={row.qty} most={row.most} onPieces={onPieces} onRight={onRight} />}
        </li>
    );
}

