"use client";

import { ExternalLink } from "lucide-react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { ShopLooksReply } from "@/lib/look-switch/contract";
import { wallLook } from "@/lib/look-shops/wall-looks";
import { cn } from "@/lib/utils";
import { KeptLook } from "./kept-look";
import { ClosedShopPhone, NowPhone } from "./now-phone";
import { useSay } from "./use-say";

/** The shop as it stands, beside the wall: the look it has, live on a phone,
 *  and the look that waits or the one to go back to. */
export function CurrentLook({ shop, shopName, frameUrl, visitUrl, goingBack, onBack }: {
    shop: ShopLooksReply;
    shopName: string;
    /** The shop for a frame in this page, and for a page of its own. Null while its address is being looked up. */
    frameUrl: string | null;
    visitUrl: string | null;
    goingBack: boolean;
    onBack: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const say = useSay();
    const { open, look, waiting, back } = shop.status;
    const now = wallLook(look);
    const nameOf = (id: string | null) => {
        const known = wallLook(id);
        return known ? say(known.name_i18n) : t("looks.now.own");
    };

    return (
        <>
            <div>
                <p className="text-[15px] text-white/80">{t("looks.now")}</p>
                <p className={cn(FERMI_DISPLAY, "text-[32px] font-extrabold leading-[1.35] lg:text-[38px]")}><bdi>{nameOf(look)}</bdi></p>
                {!open && <p dir={dir} className="mt-1 text-left text-[15px] text-white/80 lg:mt-2">{t("looks.now.closed")}</p>}
            </div>
            {open ? <NowPhone url={frameUrl} name={shopName} title={t("looks.now.frame")} /> : <ClosedShopPhone look={now} name={shopName} />}
            {open && visitUrl && (
                <a href={visitUrl} target="_blank" className="inline-flex min-h-10 items-center gap-2 self-start font-semibold underline-offset-4 hover:underline">
                    {t("looks.now.open")}
                    <ExternalLink className="size-4" aria-hidden="true" />
                </a>
            )}
            {waiting ? (
                <KeptLook look={wallLook(waiting)} name={nameOf(waiting)} line={t("looks.waiting")}>
                    <QuietLink href="/store/edit" className="looks-gold">{t("looks.waiting.go")}</QuietLink>
                    <button type="button" disabled={goingBack} onClick={onBack} className="min-h-10 rounded-xl text-[15px] font-semibold hover:bg-white/10 disabled:opacity-60">
                        {goingBack ? t("looks.back.busy") : t("looks.waiting.drop")}
                    </button>
                </KeptLook>
            ) : (
                back && (
                    <KeptLook look={wallLook(back.look)} name={nameOf(back.look)} line={t("looks.before")}>
                        <button type="button" disabled={goingBack} onClick={onBack} className="looks-gold">
                            {goingBack ? t("looks.back.busy") : t("looks.back")}
                        </button>
                    </KeptLook>
                )
            )}
        </>
    );
}
