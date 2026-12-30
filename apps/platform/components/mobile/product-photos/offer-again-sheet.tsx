"use client";

import { Loader2, WandSparkles } from "lucide-react";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoFix } from "@/lib/product-photos/edits";
import { SCENES_TO_PICK, type Scene } from "@/lib/product-photos/looks";
import { BottomSheet } from "./bottom-sheet";
import { FixChips } from "./fix-chips";
import { LookChoices } from "./look-choices";

/** The place has a sheet of its own. */
const FIXES = ["writing", "color", "shape"] as const satisfies readonly PhotoFix[];

interface OfferAgainSheetProps {
    /** Another place, or the same one with what was wrong. */
    what: "fix" | "place";
    busy: boolean;
    onMake: (how: { fix?: PhotoFix; place?: Scene }) => void;
    onClose: () => void;
}

/** One more try of an offer's picture. */
export function OfferAgainSheet({ what, busy, onMake, onClose }: OfferAgainSheetProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [fix, setFix] = useState<PhotoFix | null>(null);
    const [place, setPlace] = useState<Scene | null>(null);
    return (
        <div dir={dir} className="fixed inset-0 z-[60] mb-0">
            <BottomSheet
                title={t(what === "fix" ? "photos.fix.do" : "photos.offer.place")}
                intro={<p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t(what === "fix" ? "photos.fix.free" : "photos.offer.placeHow")}</p>}
                closeLabel={t("photos.pro.close")}
                onClose={onClose}
                tall={what === "place"}
                testId="offer-again"
            >
                {what === "place" ? (
                    <LookChoices
                        looks={SCENES_TO_PICK}
                        making={busy ? place : null}
                        busy={busy}
                        onPick={(scene) => {
                            setPlace(scene);
                            onMake({ place: scene });
                        }}
                    />
                ) : (
                    <>
                        <FixChips fixes={FIXES} value={fix} onChange={setFix} />
                        <button type="button" disabled={busy} onClick={() => onMake(fix ? { fix } : {})} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70">
                            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                            {t(busy ? "photos.pro.starting" : "photos.fix.do")}
                        </button>
                    </>
                )}
            </BottomSheet>
        </div>
    );
}
