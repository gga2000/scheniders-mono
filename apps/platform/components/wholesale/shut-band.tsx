"use client";

import { Clock, DollarSign } from "lucide-react";
import { SHUTTER_SLATS } from "@scheniders/ui/shutter";
import { WHOLESALE_WORDS } from "@scheniders/shared/wholesale-words";
import { useLanguage } from "@/hooks/use-language";
import { useNow } from "@/hooks/use-now";
import { useWholesaleHome } from "@/hooks/use-wholesale";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./look";
import { useShutter } from "./use-shutter";
import { useWholesaleWindow } from "./window-context";

const BUTTON = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-4 text-sm font-bold disabled:opacity-45";
const QUIET = `${BUTTON} bg-[#1d1715]/35 text-white hover:bg-[#1d1715]/55`;

/** Over every wholesale page while the shutter is down, so it is never forgotten: what the shops read, and the way up. */
export function ShutBand() {
    const { t, language } = useLanguage();
    const now = useNow();
    const { open, mayWrite } = useWholesaleWindow();
    const today = useWholesaleHome().data?.today;
    const { shut, lift, busy } = useShutter();
    if (!shut || !today) return null;
    const over = new Date(shut.until) <= now;
    const words = WHOLESALE_WORDS[language];
    return (
        <section aria-label={t("wholesale.shut.down")} style={SHUTTER_SLATS} className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[24px] px-6 py-4 text-white max-md:px-4">
            <div role="status" className="min-w-0 flex-1 basis-80">
                <p className={cn("text-2xl font-bold leading-tight", DISPLAY)}>{t(over ? "wholesale.shut.over" : "wholesale.shut.down")}</p>
                <p className="mt-0.5 text-[15px] font-semibold leading-relaxed [unicode-bidi:plaintext]">{t("wholesale.shut.reads", { words: words.shut, back: words.back(over ? null : shut.until, today) })}</p>
            </div>
            {mayWrite && (
                <div className="flex flex-wrap gap-2 max-md:w-full max-md:*:flex-1">
                    <button type="button" onClick={() => open({ kind: "shutter" })} className={QUIET}><Clock className="size-4" aria-hidden="true" />{t("wholesale.shut.change")}</button>
                    <button type="button" onClick={() => open({ kind: "rate" })} className={QUIET}><DollarSign className="size-4" aria-hidden="true" />{t("wholesale.shut.rate")}</button>
                    <button type="button" disabled={busy} onClick={() => void lift()} className={cn(BUTTON, "bg-white text-[#1d1715] hover:bg-[#fbeedd] max-md:basis-full")}>{t("wholesale.shut.lift")}</button>
                </div>
            )}
        </section>
    );
}
