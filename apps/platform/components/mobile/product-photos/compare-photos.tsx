"use client";

import { X } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { preload } from "react-dom";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import type { PhotoGroup } from "@/lib/product-photos/edit-groups";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { CompareEnd } from "./compare-end";
import { CompareOne } from "./compare-one";
import { DISPLAY } from "./display-font";

interface ComparePhotosProps {
    /** Every photo of them is of a product in the list. */
    edits: PhotoEdits;
    products: readonly ShelfProduct[];
    /** Opened for this product: its photo is first. */
    startWith: string | null;
    /** The new photos put on their products since the choosing began, those of sets too. */
    used: readonly string[];
    onUsed: (url: string) => void;
    /** Goes on to a set that waits for a choice. Null when none does. */
    onSet: (() => void) | null;
    onClose: () => void;
    /** Make more of them. */
    onMore: () => void;
}

/** The new photos, one product after the other, each beside the merchant's own. */
export function ComparePhotos({ edits: { offer, groups, start, startSet, keep, turnDown }, products, startWith, used, onUsed, onSet, onClose, onMore }: ComparePhotosProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    /** The photo being decided, as it was: the list moves on before the tick is drawn. */
    const [held, setHeld] = useState<{ group: PhotoGroup; offer: PhotoEditOffer } | null>(null);
    /** Put off, the first to come up again first. */
    const [later, setLater] = useState<readonly string[]>([]);
    const [decided, setDecided] = useState(0);

    const rank = ({ key, productId }: PhotoGroup) => (later.includes(key) ? 1 + later.indexOf(key) : productId === startWith ? -1 : 0);
    const inLine = (state: (group: PhotoGroup) => boolean) => groups.filter(state).sort((a, b) => rank(a) - rank(b));
    const waiting = inLine((group) => group.state !== "working");
    const current = held?.group ?? waiting[0] ?? inLine((group) => group.state === "working")[0];
    const others = groups.filter((group) => group.key !== current?.key);
    const total = decided + others.length + 1;

    // Sets are chosen from on a page of their own, once nothing here waits any more.
    const goOn = !held && waiting.length === 0 && (decided > 0 || !current) && onSet !== null;
    const toSet = useEffectEvent(() => onSet?.());
    useEffect(() => {
        if (goOn) toSet();
    }, [goOn]);

    // The next one is fetched while this one is looked at.
    const next = waiting.find((group) => group.key !== current?.key);
    if (next) for (const url of [next.original, ...next.ready.map((one) => one.result_url)]) preload(url, { as: "image", fetchPriority: "low" });

    const round = "h-12 rounded-full bg-foreground/8 text-foreground";
    return (
        <div dir={dir} data-testid="compare-photos" className="fixed inset-0 z-[60] flex flex-col bg-[var(--background)] text-foreground">
            {current ? (
                <>
                    <header className="flex items-center gap-3 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
                        <button type="button" onClick={onClose} aria-label={t("photos.pro.close")} className={`${round} grid w-12 shrink-0 place-items-center`}>
                            <X className="h-5 w-5" aria-hidden />
                        </button>
                        <div className="min-w-0 flex-1 text-center">
                            <h1 className={cn(DISPLAY, "truncate text-xl leading-snug")}>
                                {current.state === "working" ? t("photos.pro.working", { count: others.length + 1 }) : t("photos.wall.choose")}
                            </h1>
                            <p className="flex justify-center gap-1.5 text-sm text-[var(--foreground-muted)]">
                                <span className="truncate">{products.find((product) => product.id === current.productId)?.name}</span>
                                {total > 1 && <span className="shrink-0 tabular-nums before:me-1.5 before:content-['·']">{t("photos.compare.progress", { done: decided + 1, total })}</span>}
                            </p>
                        </div>
                        {waiting.length > 1 && !held ? (
                            <button type="button" onClick={() => setLater([...later.filter((key) => key !== current.key), current.key])} className={`${round} shrink-0 px-4 text-base font-bold`}>
                                {t("photos.compare.later")}
                            </button>
                        ) : (
                            <span className="w-12 shrink-0" />
                        )}
                    </header>
                    <CompareOne
                        key={current.key}
                        group={current}
                        offer={held?.offer ?? offer}
                        others={others}
                        start={start}
                        startSet={startSet}
                        keep={keep}
                        onDeciding={(deciding) => setHeld(deciding ? { group: current, offer } : null)}
                        onUsed={({ result_url }) => {
                            setHeld(null);
                            setDecided((count) => count + 1);
                            onUsed(result_url);
                        }}
                        onTurnDown={() => {
                            setDecided((count) => count + 1);
                            turnDown(current).catch((error: unknown) => {
                                console.error("[product-photos] new photo not turned down", error);
                                setDecided((count) => count - 1);
                                toast.error(t("photos.pro.noAnswer"));
                            });
                        }}
                    />
                </>
            ) : (
                <CompareEnd used={used} decided={decided + used.length > 0} onMore={onMore} onClose={onClose} />
            )}
        </div>
    );
}
