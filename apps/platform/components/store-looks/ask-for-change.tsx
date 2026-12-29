"use client";

import { MessageCircle } from "lucide-react";
import { DialogClose } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { useSupportWhatsApp } from "@/hooks/use-support";
import type { WallLook } from "@/lib/look-shops/wall-looks";
import { lookWhatsAppLink } from "@/lib/support/whatsapp";
import { cn } from "@/lib/utils";
import { useSupportStore } from "@/store/use-support-store";

/** The looks stay as they were drawn. A merchant who wants another colour or
 *  a change in one writes to us and we arrange it (Ali, 25 Dec 2026): on our
 *  WhatsApp, with the shop and the look already named. */
export function AskForChange({ look, className }: {
    /** The opened look it stands beside. None on the wall. */
    look?: WallLook;
    className?: string;
}) {
    const { t } = useLanguage();
    const whatsApp = useSupportWhatsApp();
    const openChat = useSupportStore((s) => s.open);

    const words = (
        <>
            <MessageCircle className="size-5" aria-hidden="true" />
            {t("looks.ask.go")}
        </>
    );
    const chat = <button type="button" onClick={() => openChat()} className="looks-write">{words}</button>;

    return (
        <div className={cn("looks-ask", className)}>
            <p className="min-w-0 text-balance text-start">
                <span className="block font-semibold"><bdi>{look ? t("looks.ask.look") : t("looks.ask")}</bdi></span>
                <span className="block text-(--looks-soft)"><bdi>{t("looks.ask.we")}</bdi></span>
            </p>
            {whatsApp ? (
                <a href={lookWhatsAppLink(whatsApp, look?.name_i18n.ar ?? null)} target="_blank" rel="noopener noreferrer" className="looks-write">{words}</a>
            ) : look ? (
                // No number to write to: the help chat, which cannot be used under an open window.
                <DialogClose asChild>{chat}</DialogClose>
            ) : (
                chat
            )}
        </div>
    );
}
