"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { ShopOpensFilm } from "@/components/auth/shop-opens-film";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { FIRST_PAGE } from "@/lib/first-page";
import { forgetShopOpening, keepShopOpening, takeUpOwnerSession } from "@/lib/shop-opening";

/** Seconds the film's last frame stands alone before it says that the page is on its way. */
const SAY_SO_AFTER_S = 1.2;

/**
 * From the last sign-up button into the new shop. While the shutter rolls up
 * the app takes up the session the sign-up answer brought and fetches the
 * first page, so the page is there when the film is over.
 */
export function EnterNewShop({ shopName }: { shopName: string }) {
    const router = useRouter();
    const { t } = useLanguage();
    const dir = useTextDir();
    const [filmOver, setFilmOver] = useState(false);
    const session = useRef<Promise<boolean> | null>(null);
    // Once, whoever asks first: where motion is off the film is over before the effect below runs.
    const takeUp = useCallback(() => (session.current ??= takeUpOwnerSession()), []);

    useEffect(() => {
        keepShopOpening();
        void takeUp();
        router.prefetch(FIRST_PAGE);
        return forgetShopOpening;
    }, [router, takeUp]);

    const enter = useCallback(() => {
        setFilmOver(true);
        void takeUp().then((takenUp) => {
            if (takenUp) router.replace(FIRST_PAGE);
            else window.location.replace(FIRST_PAGE);
        });
    }, [router, takeUp]);

    return (
        <>
            <ShopOpensFilm shopName={shopName} onDone={enter} />
            {filmOver && (
                <motion.p
                    role="status"
                    data-testid="signup-shop-opening"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: SAY_SO_AFTER_S, duration: 0.3 }}
                    className="fixed bottom-6 end-6 z-[81] flex h-10 items-center gap-2 rounded-full bg-white/10 px-5 text-sm font-semibold text-white/80 backdrop-blur-md"
                >
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    <span dir={dir}>{t("signup.shop.opening")}</span>
                </motion.p>
            )}
        </>
    );
}
