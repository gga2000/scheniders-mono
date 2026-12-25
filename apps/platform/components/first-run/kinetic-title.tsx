"use client";

import { motion } from "framer-motion";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

// Kept apart from the intro's other parts, so a page that only needs the
// title (sign-up, before any of the app) does not download the rest.

const EASE = [0.2, 0.8, 0.2, 1] as const;

/**
 * Gold the light in the film is: the accent of the intro. The gradient only
 * paints inside the word's box, and the Arabic face's dots and heads stand
 * past its line, so the box reaches out (padding) without moving anything
 * (the same negative margin). Without it «فيرمي» lost the dot of its ف and
 * the dots under its ي (Ali, 16 Dec: "the text appears cut off").
 */
export const GOLD_TEXT =
    "-my-[0.35em] -mx-[0.12em] bg-gradient-to-b from-[#fff1d6] via-[#ffd29a] to-[#e8a456] bg-clip-text px-[0.12em] py-[0.35em] text-transparent";

/**
 * A line that arrives word by word out of a blur, like a film title.
 * Words between asterisks are lit in gold: "*فيرمي* يرتبها كلها".
 */
export function KineticTitle({ text, className, delay = 0.2 }: { text: string; className?: string; delay?: number }) {
    const dir = useTextDir();
    const words = text.split(" ");
    return (
        <span dir={dir} className={cn("block", className)}>
            {words.map((raw, i) => {
                const lit = raw.startsWith("*") && raw.endsWith("*");
                const word = lit ? raw.slice(1, -1) : raw;
                return (
                    <motion.span
                        key={`${i}-${word}`}
                        className={cn("inline-block", lit && GOLD_TEXT)}
                        initial={{ opacity: 0, y: 26, filter: "blur(14px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        transition={{ delay: delay + i * 0.09, duration: 0.85, ease: EASE }}
                    >
                        {word}
                        {i < words.length - 1 ? " " : ""}
                    </motion.span>
                );
            })}
        </span>
    );
}
