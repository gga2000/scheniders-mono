"use client";

import { ArrowRight, Ban, Check, MessageCircle, Pencil, SkipForward, Undo2 } from "lucide-react";
import { governorateLabel } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import type { WinBackPerson } from "@/hooks/use-win-back";
import { formatPhoneDisplay } from "@/lib/customer-format";
import { savedName } from "@/lib/greeting-name";
import { cn } from "@/lib/utils";
import { LastProductPicture, agoWords } from "./win-back-list";
import { CARD, DISPLAY } from "./win-back-look";

const QUIET_BUTTON = "inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground/80 hover:bg-foreground/[0.07] hover:text-foreground";

/** One customer: who they are, exactly what will be written to them, and the one green button. */
export function WinBackPersonCard({ person, message, replaced, hasNext, onSend, onSkip, onStop, onUndo, onNext, onEdit }: {
    person: WinBackPerson;
    message: string;
    /** The shop's own text names a product this customer cannot get now, so Fermi's text without one goes. */
    replaced: boolean;
    hasNext: boolean;
    onSend: () => void;
    onSkip: () => void;
    onStop: () => void;
    onUndo: () => void;
    onNext: () => void;
    onEdit: () => void;
}) {
    const { t, language } = useLanguage();
    const name = savedName(person.name) || t("winBack.noName");
    const facts = [
        person.governorate && governorateLabel(person.governorate, language),
        t("winBack.orders", { count: person.orders }),
        agoWords("winBack.lastOrder", person.bought_at, t),
    ].filter(Boolean);

    return (
        <section aria-label={name} className={cn(CARD, "flex min-h-0 flex-col gap-4 p-5")}>
            <div className="flex flex-wrap items-center gap-4">
                <LastProductPicture person={person} size={64} className="h-16 w-16 rounded-2xl" />
                <div className="min-w-0 flex-1">
                    <h2 className={cn("truncate text-[27px] font-bold leading-9 text-foreground", DISPLAY)}>{name}</h2>
                    <p className="text-[13px] text-muted">{facts.join(" · ")}</p>
                    <p className="text-[13px] tabular-nums text-muted">{formatPhoneDisplay(person.phone)}</p>
                </div>
                {person.opened_at && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[13px] font-semibold text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
                        <Check className="h-4 w-4" aria-hidden="true" />
                        {person.opened_by ? t("winBack.openedBy", { name: person.opened_by }) : t("winBack.opened")}
                    </span>
                )}
            </div>

            <div className="flex min-h-56 flex-1 flex-col justify-end overflow-y-auto rounded-[18px] bg-[#e9dfd0] p-5 dark:bg-white/[0.05]">
                <p dir="rtl" lang="ar" data-win-back-message className="ml-auto max-w-[440px] whitespace-pre-line rounded-2xl rounded-br-md bg-[#dcf8c9] px-4 py-3 text-right text-base leading-[1.75] text-[#1d1715]">
                    {message}
                </p>
                {replaced && <p className="ml-auto mt-2 max-w-[440px] text-[13px] text-[#4c443c] dark:text-white/70">{t("winBack.noProduct")}</p>}
            </div>

            <div className="grid gap-2">
                {person.opened_at ? (
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={onUndo} className={cn(QUIET_BUTTON, "min-h-14 bg-foreground/[0.07]")}>
                            <Undo2 className="h-4 w-4" aria-hidden="true" />{t("winBack.undoSend")}
                        </button>
                        {hasNext && (
                            <button type="button" onClick={onNext} className="ms-auto inline-flex min-h-14 items-center gap-2 rounded-[18px] bg-[#1f7a4a] px-6 text-lg font-bold text-white hover:bg-[#186239]">
                                {t("winBack.next")}<ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden="true" />
                            </button>
                        )}
                    </div>
                ) : (
                    <button type="button" onClick={onSend} className="inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-[18px] bg-[#1f7a4a] px-6 text-lg font-bold text-white hover:bg-[#186239]">
                        <MessageCircle className="h-5 w-5" aria-hidden="true" />{t("winBack.send")}
                    </button>
                )}
                <div className="flex flex-wrap items-center gap-1">
                    <button type="button" onClick={onEdit} className={QUIET_BUTTON}><Pencil className="h-4 w-4" aria-hidden="true" />{t("winBack.edit")}</button>
                    {!person.opened_at && <button type="button" onClick={onSkip} className={QUIET_BUTTON}><SkipForward className="h-4 w-4" aria-hidden="true" />{t("winBack.notToday")}</button>}
                    <button type="button" onClick={onStop} className={cn(QUIET_BUTTON, "ml-auto")}><Ban className="h-4 w-4" aria-hidden="true" />{t("winBack.stop")}</button>
                </div>
            </div>
        </section>
    );
}
