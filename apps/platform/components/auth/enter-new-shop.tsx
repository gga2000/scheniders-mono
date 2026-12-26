"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { ShopOpensFilm } from "@/components/auth/shop-opens-film";
import { warmPart } from "@/components/layout/lazy-part";
import { useOverPages } from "@/components/layout/over-pages";
import { loadGuide, loadIntro } from "@/components/merchant-guide/load-guide";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { FIRST_PAGE } from "@/lib/first-page";
import { forgetShopOpening, keepShopOpening, takeUpOwnerSession } from "@/lib/shop-opening";

/** Seconds the film's last frame stands alone before it says that the page is on its way. */
const SAY_SO_AFTER_S = 1.2;
/** The welcome film takes over well before this. If it never comes, the page itself is shown. */
const LEAVE_AFTER_MS = 8000;

/**
 * From the last sign-up button into the new shop. While the shutter rolls up
 * the app takes up the session the sign-up answer brought and fetches the
 * first page and the welcome film. It stands over the pages, not on this one:
 * its last frame holds until the welcome film is there and comes in under it
 * (GuideIntro), so the bright, empty first page is never seen between them.
 */
export function EnterNewShop({ shopName }: { shopName: string }) {
    const show = useOverPages((s) => s.show);
    // Before the first paint, so the form is not seen again.
    useLayoutEffect(() => show(<Opening shopName={shopName} />), [show, shopName]);
    return null;
}

function Opening({ shopName }: { shopName: string }) {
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
        warmPart(loadGuide);
        warmPart(loadIntro);
        return forgetShopOpening;
    }, [router, takeUp]);

    const enter = useCallback(() => {
        setFilmOver(true);
        void takeUp().then((takenUp) => {
            if (takenUp) router.replace(FIRST_PAGE);
            else window.location.replace(FIRST_PAGE);
        });
    }, [router, takeUp]);

    useEffect(() => {
        if (!filmOver) return;
        const id = window.setTimeout(useOverPages.getState().leave, LEAVE_AFTER_MS);
        return () => window.clearTimeout(id);
    }, [filmOver]);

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
