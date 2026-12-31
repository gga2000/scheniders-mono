import { cn } from "@/lib/utils";
import { Amount } from "./amount";
import { GoodPhoto } from "./good-photo";
import { DISPLAY } from "./look";

interface GoodPiecesProps {
    goods: readonly { key: string; name: string; image: string | null; pieces: number }[];
}

/** A few goods as their pictures, four in a row, with how many of each under it. */
export function GoodPieces({ goods }: GoodPiecesProps) {
    return (
        <ul className="grid w-full grid-cols-4 gap-3">
            {goods.map((good) => (
                <li key={good.key} title={good.name} className="grid justify-items-center gap-0.5">
                    <GoodPhoto src={good.image} size={56} className="aspect-square h-auto! w-full!" />
                    <Amount value={good.pieces} className={cn("text-xl font-bold text-foreground", DISPLAY)} />
                </li>
            ))}
        </ul>
    );
}
