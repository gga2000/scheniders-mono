"use client";

import { Loader2, Undo2, WandSparkles } from "lucide-react";
import { useState } from "react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { PhotoEditRefused } from "@/lib/product-photos/edit-calls";
import { sidesOf, verdictOf, type PhotoResult, type PhotoResultAction } from "@/lib/product-photos/results";
import { PhotosHeader } from "./photos-header";
import { SetFooter } from "./set-footer";
import { SoldPhotos } from "./sold-photos";
import { SoldVerdict } from "./sold-verdict";
import { StudioFrame } from "./studio-frame";

const RED = "flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[#d91f36] text-lg font-bold text-white disabled:opacity-70";
const QUIET = "flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-[var(--card-bg)] text-base font-bold text-foreground active:bg-foreground/8 disabled:opacity-60 md:bg-foreground/8 lg:bg-[var(--card-bg)]";

interface SoldPageProps {
    result: PhotoResult;
    name: string;
    decide: (result: PhotoResult, action: PhotoResultAction) => Promise<void>;
    /** The same for the other products. */
    onMany: () => void;
    /** Another new photo of this product. */
    onMake: () => void;
    onBack: () => void;
}

/** Did the new photo sell more? The answer for one product, and the one thing to do with it (Ali's "Both A and B", 30 Dec 2026). */
export function SoldPage({ result, name, decide, onMany, onMake, onBack }: SoldPageProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [busy, setBusy] = useState<PhotoResultAction | null>(null);
    const { kind, fair } = verdictOf(result);

    const choose = async (action: PhotoResultAction) => {
        setBusy(action);
        try {
            await decide(result, action);
            toast.success(t(`photos.sold.done.${action}`));
            if (action === "back") onBack();
        } catch (error) {
            if (error instanceof PhotoEditRefused) {
                toast.error(t(`photos.pro.refused.${error.code}`));
            } else {
                console.error("[product-photos] choice after a new photo not made", error);
                toast.error(t("photos.pro.noAnswer"));
            }
        } finally {
            setBusy(null);
        }
    };
    const icon = (action: PhotoResultAction) => busy === action && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />;
    /** The numbers are enough to say something. */
    const said = kind === "more" || kind === "less" || kind === "same";
    /** Only half the visitors at the same time leave the price and the ads out of it. */
    const mayTest = result.in_use && !fair && kind !== "testing";

    return (
        <div dir={dir} data-testid="sold-page" data-kind={kind} className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 pb-52 pt-3 md:min-h-0 md:max-w-[1100px] md:pb-6 md:pt-4">
            <PhotosHeader title={t(kind === "testing" ? "photos.sold.testTitle" : "photos.sold.title")} under={name} onBack={onBack} />
            <StudioFrame picture={kind === "testing" ? <SoldPhotos result={result} halves /> : <SoldVerdict result={result} />}>
                {kind === "testing" ? (
                    <>
                        <p className="px-2 text-center text-base leading-relaxed text-foreground">{t("photos.sold.testHow")}</p>
                        <SoldVerdict result={result} />
                    </>
                ) : (
                    <SoldPhotos result={result} sides={said ? sidesOf(result) : undefined} />
                )}
                {said && <p className="px-2 text-center text-sm leading-relaxed text-[var(--foreground-muted)]">{t(fair ? "photos.sold.fair" : "photos.sold.careful")}</p>}
                <SetFooter beside>
                    {kind === "testing" && (
                        <>
                            <button type="button" disabled={busy !== null} onClick={() => void choose("stop")} className={QUIET}>
                                {icon("stop")}
                                {t("photos.sold.stop")}
                            </button>
                            <p className="text-center text-sm text-[var(--foreground-muted)]">{t("photos.sold.winnerStays")}</p>
                        </>
                    )}
                    {kind === "more" && (
                        <button type="button" onClick={onMany} className={RED}>
                            <WandSparkles className="h-5 w-5" aria-hidden />
                            {t("photos.sold.others")}
                        </button>
                    )}
                    {kind === "less" &&
                        (result.in_use ? (
                            <button type="button" disabled={busy !== null} onClick={() => void choose("back")} className={RED}>
                                {icon("back") || <Undo2 className="h-5 w-5" aria-hidden />}
                                {t("photos.sold.back")}
                            </button>
                        ) : (
                            <p className="text-center text-base font-bold text-foreground">{t("photos.sold.isBack")}</p>
                        ))}
                    {kind === "less" && (
                        <button type="button" disabled={busy !== null} onClick={onMake} className={QUIET}>{t("photos.sold.another")}</button>
                    )}
                    {mayTest && kind !== "less" && (
                        <>
                            <button type="button" disabled={busy !== null} onClick={() => void choose("test")} className={kind === "more" ? QUIET : RED}>
                                {icon("test")}
                                {t("photos.sold.test")}
                            </button>
                            <p className="text-center text-sm leading-relaxed text-[var(--foreground-muted)]">{t("photos.sold.testShort")}</p>
                        </>
                    )}
                </SetFooter>
            </StudioFrame>
        </div>
    );
}
