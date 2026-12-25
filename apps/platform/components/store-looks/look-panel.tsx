"use client";

import { useState, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** The panel beside the stage: a title, what there is to know, and what to
 *  press. On a narrow screen it is a bar under the shop, and the middle part
 *  opens over it. */
export function LookPanel({ title, line, children, act }: {
    title: string;
    line: ReactNode;
    children: ReactNode;
    act: ReactNode;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    return (
        <div className="looks-panel">
            <div className="looks-about" data-open={open || undefined}>
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p dir={dir} className={cn(FERMI_DISPLAY, "text-left text-[28px] font-extrabold leading-[1.35] lg:text-[44px]")}>{title}</p>
                        <div className="mt-1 text-(--looks-soft) lg:mt-2">{line}</div>
                    </div>
                    <button type="button" aria-expanded={open} onClick={() => setOpen((was) => !was)} className="looks-quiet looks-more">
                        {open ? t("looks.less") : t("looks.more")}
                        <ChevronUp className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
                    </button>
                </div>
                {children}
            </div>
            <div className="looks-act">{act}</div>
        </div>
    );
}
