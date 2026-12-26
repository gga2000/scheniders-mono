import { Plus, X } from "lucide-react";
import { rubikWords } from "@/app/fonts/rubik-words";
import { cn } from "@/lib/utils";
import { Art } from "./art";
import { useBeats } from "./use-beats";
import { Words } from "./words";

const WANTED = "برتقال";
const TYPED = [...WANTED].map((_, i) => 1050 + i * 110);
const PRESSED = 2150;
const ADDED = 2300;
const BEATS = [...TYPED, PRESSED, ADDED];

/** A grocery: a word typed in the list, and it is in the basket (look t4_sella). Its letters come from rubik-words.ts. */
export function SceneOranges({ live }: { live: boolean }) {
    const beat = useBeats(live, BEATS);
    const added = beat === BEATS.length;
    const typed = added ? "" : WANTED.slice(0, beat);
    return (
        <div className={cn(rubikWords.variable, "sc-oranges absolute inset-0")}>
            <Art file="oranges-photo.webp" className="inset-0 h-full w-full object-cover object-bottom" />
            <Words file="oranges" x="50%" y={161.5} />
            <div dir="rtl" className="sc-list absolute">
                {added && (
                    <div className="sc-list-line flex items-center">
                        <X className="sc-list-x" strokeWidth={1.75} />
                        <span className="sc-list-photo relative shrink-0 overflow-hidden">
                            <Art file="oranges-small.webp" className="inset-0 h-full w-full object-cover" />
                        </span>
                        <span className="flex-1">برتقال 1 كغم</span>
                        <bdi className="sc-list-price">
                            1,750 <small>د.ع</small>
                        </bdi>
                    </div>
                )}
                <div className="sc-list-field flex items-center justify-between" data-empty={typed === "" || undefined}>
                    <span>{typed || "اكتب مسواكك: طماطة، بيض…"}</span>
                    <span className="sc-list-plus grid shrink-0 place-items-center rounded-full" data-down={beat === BEATS.length - 1 || undefined}>
                        <Plus strokeWidth={2} />
                    </span>
                </div>
                {added && (
                    <div className="sc-list-go flex items-center justify-between">
                        <span>ضيف الكل للسلة</span>
                        <bdi>1,750 د.ع</bdi>
                    </div>
                )}
            </div>
        </div>
    );
}
