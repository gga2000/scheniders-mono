"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

// Pastel colors configuration
export const pastelColors = {
    yellow: { bg: "bg-[#FBE38E] dark:bg-amber-500/20", light: "bg-[#FDF5D4] dark:bg-amber-500/10", text: "text-amber-700 dark:text-amber-400", border: "border-[#FBE38E] dark:border-amber-500/30" },
    pink: { bg: "bg-[#F4C7CF] dark:bg-rose-500/20", light: "bg-[#FCEEF1] dark:bg-rose-500/10", text: "text-rose-700 dark:text-rose-400", border: "border-[#F4C7CF] dark:border-rose-500/30" },
    green: { bg: "bg-[#C0EBA6] dark:bg-green-500/20", light: "bg-[#E8F8E0] dark:bg-green-500/10", text: "text-green-700 dark:text-green-400", border: "border-[#C0EBA6] dark:border-green-500/30" },
    mint: { bg: "bg-[#B8E8E0] dark:bg-teal-500/20", light: "bg-[#E5F6F3] dark:bg-teal-500/10", text: "text-teal-700 dark:text-teal-400", border: "border-[#B8E8E0] dark:border-teal-500/30" },
    purple: { bg: "bg-[#E4C1F9] dark:bg-purple-500/20", light: "bg-[#F5E8FC] dark:bg-purple-500/10", text: "text-purple-700 dark:text-purple-400", border: "border-[#E4C1F9] dark:border-purple-500/30" },
    white: { bg: "bg-white dark:bg-[#1A1A1A]", light: "bg-white dark:bg-[#1A1A1A]", text: "text-[#1E1E1E] dark:text-white", border: "border-[#E8E4DC] dark:border-white/10" },
};

export type PastelColor = keyof typeof pastelColors;

// Premium Card with Pastel Theme
export function PastelCard({
    children,
    className,
    variant,
    hover = true,
    delay = 0,
    onClick,
}: {
    children: React.ReactNode;
    className?: string;
    variant?: PastelColor;
    hover?: boolean;
    delay?: number;
    onClick?: () => void;
}) {
    const gradients = {
        yellow: "from-[#FBE38E] to-[#FDF5D4] dark:from-amber-500/20 dark:to-amber-500/10",
        pink: "from-[#F4C7CF] to-[#FCEEF1] dark:from-rose-500/20 dark:to-rose-500/10",
        green: "from-[#C0EBA6] to-[#E8F8E0] dark:from-green-500/20 dark:to-green-500/10",
        mint: "from-[#B8E8E0] to-[#E5F6F3] dark:from-teal-500/20 dark:to-teal-500/10",
        purple: "from-[#E4C1F9] to-[#F5E8FC] dark:from-purple-500/20 dark:to-purple-500/10",
        white: "bg-white dark:bg-[#1A1A1A]",
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay, duration: 0.4, ease: "easeOut" }}
            onClick={onClick}
            className={cn(
                "relative rounded-3xl overflow-hidden",
                variant && variant !== "white" ? `bg-gradient-to-br ${gradients[variant]}` : "bg-white dark:bg-[#1A1A1A]",
                "shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)]",
                "dark:shadow-[0_1px_3px_rgba(0,0,0,0.2),0_4px_12px_rgba(0,0,0,0.15)]",
                "border border-transparent dark:border-white/5",
                hover && "transition-all duration-300 hover:shadow-[0_4px_12px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.04)]",
                hover && "dark:hover:shadow-[0_4px_12px_rgba(0,0,0,0.3),0_8px_24px_rgba(0,0,0,0.2)]",
                hover && "hover:-translate-y-0.5",
                className
            )}
        >
            {children}
        </motion.div>
    );
}
