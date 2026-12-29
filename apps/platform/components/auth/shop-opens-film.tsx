"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { balooArabic } from "@/app/fonts/baloo";
import { ShutterScene, useShutterOpening } from "@/components/first-run/shutter-opening";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * Between the sign-up button and the shop's first page: the new shop's
 * shutter rolls up at dawn over the whole screen, its name and «محلك جاهز»
 * rising over the street (Ali, 25 Dec). When the clip has played, or on
 * «تخطي», or when it cannot start, it calls `onDone` once and holds its last
 * frame until what comes next takes its place. With less motion there is no
 * film and `onDone` comes at once.
 */
export function ShopOpensFilm({ shopName, onDone }: { shopName: string; onDone: () => void }) {
    const { t } = useLanguage();
    const opening = useShutterOpening(true);
    const focusRef = useModalFocus<HTMLDivElement>(true);
    const called = useRef(false);
    useEffect(() => {
        if (opening.on || called.current) return;
        called.current = true;
        onDone();
    }, [opening.on, onDone]);
    return (
        <motion.div
            ref={focusRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("signup.shop.title")}
            // The sign-up page dims into the dark of the shop before the shutter moves.
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className={cn(balooArabic.variable, "fixed inset-0 z-[80] overflow-hidden bg-[#0b0907]")}
            data-testid="signup-shop-opens"
        >
            <ShutterScene opening={opening} title={t("signup.shop.title")} titleClassName="text-[clamp(56px,8vw,128px)]" kicker={shopName.trim() || undefined} />
            {opening.on && (
                <button
                    type="button"
                    onClick={opening.skip}
                    data-testid="signup-shop-opens-skip"
                    className="absolute bottom-6 end-6 h-10 rounded-full bg-white/10 px-5 text-sm font-semibold text-white/80 backdrop-blur-md hover:bg-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                >
                    {t("guide.intro.skip")}
                </button>
            )}
        </motion.div>
    );
}
