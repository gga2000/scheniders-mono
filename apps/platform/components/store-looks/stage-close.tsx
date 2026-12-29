"use client";

import { X } from "lucide-react";
import { DialogClose } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";

/** Back to the wall. */
export function StageClose() {
    const { t } = useLanguage();
    return (
        <DialogClose className="looks-pill" aria-label={t("looks.all")}>
            <X className="size-5" aria-hidden="true" />
            <span className="max-sm:hidden">{t("looks.all")}</span>
        </DialogClose>
    );
}
