import { goodKey } from "@/lib/wholesale/goods";
import type { OnTheMove } from "@/lib/wholesale/schemas";
import { GoodPhoto } from "../good-photo";

const SHOWN = 5;

/** What is on a list, as pictures with how many pieces of each. */
export function GoodPictures({ lines }: { lines: OnTheMove["lines"] }) {
    const pictures = [...new Map(lines.map((l) => [goodKey(l), l])).values()];
    return (
        <div className="pointer-events-none flex gap-1.5 pb-1.5">
            {pictures.slice(0, SHOWN).map((line) => (
                <span key={goodKey(line)} title={line.name} className="relative">
                    <GoodPhoto src={line.image} size={44} className="rounded-xl" />
                    <span className="absolute -bottom-1.5 -right-1.5 rounded-lg bg-[#1d1715] px-1.5 text-xs font-bold leading-5 text-white">{line.qty}</span>
                </span>
            ))}
            {pictures.length > SHOWN && <span className="grid size-11 place-items-center text-sm font-bold text-muted-foreground">+{pictures.length - SHOWN}</span>}
        </div>
    );
}
