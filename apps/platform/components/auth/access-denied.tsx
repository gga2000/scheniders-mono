"use client";

import { ShieldAlert, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useLanguage } from "@/hooks/use-language";

/** Shown when the signed-in account's role may not open this page (employees without money access, for example). */
export function AccessDenied() {
    const { t } = useLanguage();
    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center animate-in fade-in zoom-in duration-500">
            <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-500/15 flex items-center justify-center mb-6"
            >
                <ShieldAlert className="w-8 h-8 text-rose-500" />
            </motion.div>

            <h1 className="text-2xl font-bold text-foreground mb-3">{t("auth.denied.title")}</h1>
            <p className="text-muted-foreground text-[15px] max-w-md mb-8">
                <bdi>{t("auth.denied.body")}</bdi>
            </p>

            <div className="flex gap-4">
                <Link
                    href="/orders"
                    className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E] text-sm font-semibold transition-opacity hover:opacity-90"
                >
                    <ArrowLeft className="w-4 h-4" />
                    {t("auth.denied.back")}
                </Link>
            </div>
        </div>
    );
}
