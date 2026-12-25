"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ICON_BTN, QUIET_BTN } from "../offers-ui";

/** Copies `text`, and shows a tick for a moment. With `wide` its label shows. */
export function CopyButton({ text, label, link = false, wide = false, className, testId }: { text: () => string; label: string; link?: boolean; wide?: boolean; className?: string; testId?: string }) {
    const { t } = useLanguage();
    const [done, setDone] = useState(false);
    useEffect(() => {
        if (!done) return;
        const id = window.setTimeout(() => setDone(false), 1_600);
        return () => window.clearTimeout(id);
    }, [done]);
    const copy = () => {
        navigator.clipboard.writeText(text()).then(
            () => setDone(true),
            () => toast({ title: t("offers.cd.copyFailed"), variant: "error" }),
        );
    };
    const Icon: LucideIcon = done ? Check : link ? Link2 : Copy;
    return (
        <button type="button" onClick={copy} title={label} aria-label={wide ? undefined : label} className={cn(wide ? QUIET_BTN : ICON_BTN, className)} data-testid={testId}>
            <Icon className={cn("h-4 w-4", done && "text-[#0E9F6E] dark:text-emerald-400")} aria-hidden="true" />
            {wide && (done ? t("offers.cd.copied") : label)}
        </button>
    );
}
