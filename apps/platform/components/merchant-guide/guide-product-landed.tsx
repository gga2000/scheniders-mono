"use client";

import { motion } from "framer-motion";
import { ImageIcon } from "lucide-react";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useReducedMotion } from "@/components/first-run/film";
import { HillStage } from "@/components/shared/hill-stage";
import { PhoneFrame } from "@/components/shared/phone-frame";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { GuideMoment } from "./guide-moment";
import { GuideShopBar } from "./guide-shop-bar";
import type { GuideFirstProduct } from "./use-merchant-guide-data";

const PHONE_W = 290;
/** The product waits here for a breath, so the eye has it before it moves. */
const HOLD = 0.7;
const FLY = 0.9;
const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * The first product is saved: it leaves the form and takes its place in the
 * merchant's own shop, with its price (Ali's vote, 24 Dec). Shown once, when it
 * happens. It is true as it stands: the shop is live at its address from
 * sign-up, so a shopper can buy the product from now on.
 */
export function GuideProductLanded({
    shopName,
    logoUrl,
    product,
    onNext,
}: {
    shopName: string;
    logoUrl: string;
    product: GuideFirstProduct;
    onNext: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const still = useReducedMotion();
    const after = (seconds: number) => ({ delay: still ? 0 : HOLD + FLY + seconds, duration: 0.5, ease: EASE });
    return (
        <GuideMoment labelledBy="merchant-guide-landed-title" testId="merchant-guide-landed">
            <HillStage className={cn(balooArabic.variable, "grid h-full justify-items-center gap-8 px-6 pt-10 md:grid-cols-2 md:gap-0 md:px-10 md:pt-14")}>
                <PhoneFrame width={PHONE_W} height={600}>
                    <div className="grid gap-3 p-3">
                        <GuideShopBar logo={logoUrl} name={shopName} />
                        <div className="h-28 rounded-2xl bg-[#1d1715]/[0.06]" />
                        <div className="grid grid-cols-2 gap-3">
                            <motion.div
                                initial={still ? false : { x: PHONE_W * 1.45, y: -60, scale: 1.9, rotate: 5 }}
                                animate={{ x: 0, y: 0, scale: 1, rotate: 0 }}
                                transition={{ delay: HOLD, duration: FLY, ease: EASE }}
                                className="relative z-10 grid content-start gap-1 rounded-2xl bg-white p-1.5 text-[#1d1715] shadow-[0_18px_40px_-14px_rgba(29,23,21,0.55)]"
                                data-testid="merchant-guide-landed-product"
                            >
                                <span className="grid aspect-square place-items-center overflow-hidden rounded-xl bg-[#f5efe4]">
                                    {product.imageUrl ? (
                                        // Product photos live on any host; next/image has no list for them.
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <ImageIcon className="h-6 w-6 text-[#1d1715]/30" aria-hidden="true" />
                                    )}
                                </span>
                                <span dir="auto" className="truncate px-1 text-left text-[12px] font-semibold">{product.name}</span>
                                <motion.span
                                    initial={still ? false : { opacity: 0, scale: 0.6 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={after(-0.15)}
                                    className="mx-1 mb-1 origin-left justify-self-start rounded-full bg-[#ffd29a] px-2 py-0.5 text-[13px] font-extrabold tabular-nums"
                                >
                                    {formatIQD(product.price)}
                                </motion.span>
                            </motion.div>
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="grid content-start gap-2 rounded-2xl p-1.5">
                                    <span className="aspect-square rounded-xl bg-[#1d1715]/[0.06]" />
                                    <span className="h-2.5 w-3/4 rounded-full bg-[#1d1715]/[0.06]" />
                                </div>
                            ))}
                        </div>
                    </div>
                </PhoneFrame>
                <motion.div
                    initial={still ? false : { opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={after(0)}
                    className="grid content-center justify-items-center gap-8 text-center max-md:order-first md:pb-24"
                >
                    <h2 id="merchant-guide-landed-title" dir={dir} className={cn(FERMI_DISPLAY, "text-[clamp(40px,4.6vw,68px)] font-extrabold leading-[1.15]")}>
                        {t("guide.landed.title")}
                    </h2>
                    <button
                        type="button"
                        onClick={onNext}
                        data-testid="merchant-guide-landed-next"
                        className="h-14 rounded-full bg-white px-10 text-lg font-extrabold text-[#1d1715] hover:bg-[#ffd29a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#d91f36]"
                    >
                        <span dir={dir}>{t("guide.next")}</span>
                    </button>
                </motion.div>
            </HillStage>
        </GuideMoment>
    );
}
