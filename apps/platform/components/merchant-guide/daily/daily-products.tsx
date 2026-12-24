"use client";

import { motion } from "framer-motion";
import { PRODUCTS_GOAL } from "@/lib/merchant-guide/daily";
import { cn } from "@/lib/utils";

/** The shelf filling up: the merchant's own photos, and a lit space for each one still missing. */
export function DailyProducts({ photos }: { photos: readonly string[] }) {
    return (
        <div className="flex gap-3" data-testid="daily-products" aria-hidden="true">
            {Array.from({ length: PRODUCTS_GOAL }, (_, i) => {
                const photo = photos[i];
                return (
                    <motion.span
                        key={i}
                        initial={{ opacity: 0, y: 24, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ delay: 0.45 + i * 0.12, type: "spring", stiffness: 220, damping: 20 }}
                        className={cn(
                            "grid h-24 w-24 place-items-center overflow-hidden rounded-[22px] text-2xl font-extrabold tabular-nums sm:h-28 sm:w-28",
                            photo
                                ? "border-2 border-[#ffd29a] bg-white shadow-[0_18px_40px_-14px_rgba(0,0,0,0.8)]"
                                : "border-2 border-dashed border-[#ffd29a]/60 bg-black/30 text-[#ffd29a]/80 backdrop-blur-md",
                        )}
                    >
                        {photo ? (
                            // eslint-disable-next-line @next/next/no-img-element -- product photos live on any host; next/image would need each one allow-listed
                            <img src={photo} alt="" className="h-full w-full object-cover" />
                        ) : (
                            i + 1
                        )}
                    </motion.span>
                );
            })}
        </div>
    );
}
