"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { Menu, ShoppingBag } from "lucide-react";
import { resolveI18n } from "@scheniders/shared";
import { PHONE_BEZEL, PhoneFrame } from "@/components/shared/phone-frame";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { ShopLook } from "@/lib/signup-draft";
import { cn, formatIQD } from "@/lib/utils";

/** Drawn at a real phone's width, then the whole screen is scaled. */
const SCREEN_W = 390;
const SCREEN_H = 800;
/** Where the example products start, under the shop's own bar: the page slides here once the shop has its name. */
const PRODUCTS_AT = 555;

/** The original look's own colours (lib/store-templates/scheniders-signature.ts). */
const SHOP = { ribbon: "#fbb82e", paper: "#fdf8ef", ink: "#483b36", button: "#f7db17", mark: "#6a2a35" };

/**
 * The shop being made, on a phone: the first screen of the look every new shop
 * starts with, with the photos and words of the kind of shop just picked and
 * the name as it is typed. After sign-up the real one takes its place
 * (LiveShopPhone). A picture: nothing in it can be pressed.
 */
export function NewShopPhone({ look, name, width, screenHeight = SCREEN_H, showProducts = false, className }: {
    look: ShopLook;
    name: string;
    /** The phone's width on the page, in pixels. */
    width: number;
    /** How much of the 800-pixel screen shows, before scaling. */
    screenHeight?: number;
    showProducts?: boolean;
    className?: string;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const still = useReducedMotion();
    const scale = (width - 2 * PHONE_BEZEL) / SCREEN_W;
    const text = (value: ShopLook["headline"]) => resolveI18n(value, language);

    return (
        <PhoneFrame width={width} height={screenHeight * scale} className={className} screenClassName="overflow-hidden">
            <div
                className="pointer-events-none absolute left-0 top-0 origin-top-left select-none"
                style={{ width: SCREEN_W, transform: `scale(${scale})`, color: SHOP.ink, background: SHOP.paper }}
                aria-hidden="true"
                data-testid="new-shop-phone"
            >
                {/* The shop's bar stays while its page slides, so the name is always on screen. */}
                <div className="relative z-10 pb-3" style={{ background: SHOP.paper }}>
                    <div dir={dir} className="flex h-9 items-center justify-center gap-5 text-xs font-bold" style={{ background: SHOP.ribbon }}>
                        <span>{t("signup.look.cash")}</span>
                        <span className="h-1 w-1 rounded-full bg-current" />
                        <span>{t("signup.look.everywhere")}</span>
                    </div>
                    <div dir={dir} className="mx-3 mt-3 flex h-16 items-center gap-2 rounded-full px-4 shadow-[0_6px_18px_-6px_rgba(72,59,54,0.18)]">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: SHOP.mark }}>
                            <span className="h-5 w-5 rounded-full border-2 border-[#fdf8ef]" />
                        </span>
                        <span dir="auto" className={cn("min-w-0 flex-1 truncate text-start text-xl font-bold", name === "" && "opacity-35")}>
                            {name === "" ? t("signup.look.name") : name}
                        </span>
                        <ShoppingBag className="h-[22px] w-[22px] shrink-0" strokeWidth={2.4} />
                        <Menu className="ms-4 h-6 w-6 shrink-0" />
                    </div>
                </div>
                <motion.div
                    initial={false}
                    animate={{ y: showProducts ? -PRODUCTS_AT : 0 }}
                    transition={still ? { duration: 0 } : { duration: 1.1, ease: [0.45, 0, 0.15, 1] }}
                >
                    {/* A new kind of shop comes in as one picture: its photo and its words together. */}
                    <div key={look.photo} className="animate-fade-in">
                        <span className="relative mt-5 block h-[312px] overflow-hidden rounded-t-2xl">
                            <Image src={look.photo} alt="" fill sizes="390px" unoptimized className="object-cover" />
                        </span>
                        <div dir={dir} className="relative mx-4 -mt-6 rounded-2xl px-6 pb-6 pt-7 text-start shadow-[0_10px_24px_-14px_rgba(72,59,54,0.35)]" style={{ background: SHOP.paper }}>
                            <p className="text-[32px] font-black leading-tight">{text(look.headline)}</p>
                            <p className="mt-3 text-base leading-6 opacity-70">{text(look.sub)}</p>
                            <span className="mt-6 flex h-[60px] items-center justify-center gap-2.5 rounded-full border text-lg font-bold" style={{ background: SHOP.button, borderColor: SHOP.ink }}>
                                <ShoppingBag className="h-5 w-5" />
                                {text(look.button)}
                            </span>
                        </div>
                        <p dir={dir} className="mt-14 text-center text-2xl font-black">{t("signup.look.best")}</p>
                        <div dir={dir} className="mt-6 grid grid-cols-2 gap-3 px-4 pb-10">
                            {look.products.map((product) => (
                                <div key={product.photo} className="overflow-hidden rounded-2xl bg-white/70 shadow-[0_8px_20px_-12px_rgba(72,59,54,0.35)]">
                                    <div className="relative h-[172px]">
                                        <Image src={product.photo} alt="" fill sizes="190px" unoptimized className="object-cover" />
                                        <span className="absolute inset-x-0 bottom-0 truncate bg-[#483b36]/75 px-3 py-2 text-start text-[15px] font-bold text-white">
                                            {text(product.name)}
                                        </span>
                                    </div>
                                    <p className="px-3 py-3.5 text-start text-xl font-black">
                                        <bdi>{formatIQD(product.price)}</bdi>
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </motion.div>
            </div>
        </PhoneFrame>
    );
}
