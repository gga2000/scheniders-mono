"use client";

import { useState, type ReactNode } from "react";
import { Ban, MessageCircleOff, RotateCcw, Search, Undo2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { useDebounce } from "@/hooks/use-debounce";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { toast } from "@/hooks/use-toast";
import { useWinBackContacts, useWinBackStop, type WinBackContact } from "@/hooks/use-win-back";
import { formatBaghdadShortDate, formatPhoneDisplay } from "@/lib/customer-format";
import { savedName } from "@/lib/greeting-name";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./win-back-look";

/**
 * «زبون كتبلك «وقف»؟»: every message promises to stop on that word, and the
 * word can come any day after it. Finds anyone messaged from the desk, stops
 * them, and takes a stop back.
 */
export function WinBackStops() {
    const { t } = useLanguage();
    const { can } = usePermission();
    const { allowed } = usePlanFeature("whatsapp.broadcast");
    const [open, setOpen] = useState(false);
    if (!allowed || !can(PERMISSIONS.EDIT_CUSTOMERS)) return null;
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-(--card-border) bg-white px-4 text-sm font-semibold text-foreground hover:bg-foreground/[0.05] dark:bg-white/[0.05]">
                <MessageCircleOff className="h-4 w-4" aria-hidden="true" />
                {t("winBack.stops.open")}
            </button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent flush className="bidi-text md:max-w-xl">
                    <StopsWindow />
                </DialogContent>
            </Dialog>
        </>
    );
}

function StopsWindow() {
    const { t } = useLanguage();
    const [search, setSearch] = useState("");
    const { data, isError, isFetching, refetch } = useWinBackContacts(useDebounce(search.trim(), 250));
    const empty = data && data.messaged.length === 0 && data.stopped.length === 0;

    return (
        <div className="flex flex-col md:h-[min(620px,80vh)]">
            <header className="border-b border-(--card-border) p-5 pr-16">
                <DialogTitle className={cn("text-[27px] font-bold leading-9 text-foreground", DISPLAY)}>{t("winBack.stops.title")}</DialogTitle>
                <DialogDescription className="mt-1 text-sm text-muted">{t("winBack.stops.sub")}</DialogDescription>
                <label className="mt-4 flex min-h-12 items-center gap-2.5 rounded-2xl border border-(--card-border) px-4 focus-within:ring-2 focus-within:ring-[#1f7a4a]">
                    <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t("winBack.stops.search")}
                        aria-label={t("winBack.stops.search")}
                        className="min-w-0 flex-1 bg-transparent text-left text-base text-foreground outline-none placeholder:text-muted-foreground"
                    />
                </label>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5" aria-busy={isFetching}>
                {isError ? (
                    <div role="alert" className="flex flex-col items-center gap-3 py-14 text-center">
                        <p className="font-semibold text-foreground">{t("winBack.stops.failed")}</p>
                        <button type="button" onClick={() => void refetch()} disabled={isFetching} className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-(--background) disabled:opacity-60">
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />{t("winBack.retry")}
                        </button>
                    </div>
                ) : empty ? (
                    <p className="py-14 text-center text-sm text-muted">{t(search.trim() ? "winBack.stops.notFound" : "winBack.stops.none")}</p>
                ) : data && (
                    <>
                        {data.messaged.length > 0 && (
                            <People title={t("winBack.stops.messaged")}>
                                {data.messaged.map((person) => <PersonRow key={person.phone} person={person} stopped={false} />)}
                            </People>
                        )}
                        {data.stopped.length > 0 && (
                            <People title={t("winBack.stops.stopped", { total: data.stopped_total })}>
                                {data.stopped.map((person) => <PersonRow key={person.phone} person={person} stopped />)}
                            </People>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

function People({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section aria-label={title} className="pt-5">
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            <ul className="mt-1 divide-y divide-(--card-border)">{children}</ul>
        </section>
    );
}

function PersonRow({ person, stopped }: { person: WinBackContact; stopped: boolean }) {
    const { t, language } = useLanguage();
    const change = useWinBackStop();
    const name = savedName(person.name) || t("winBack.noName");
    const tap = () =>
        change.mutate({ phone: person.phone, stop: !stopped }, {
            onError: () => toast.error(t("winBack.toast.failed")),
        });
    const date = formatBaghdadShortDate(person.at, language);
    return (
        <li data-win-back-contact={person.phone} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold leading-6 text-foreground">{name}</p>
                <p className="text-[13px] tabular-nums text-muted">
                    {formatPhoneDisplay(person.phone)} · {t(stopped ? "winBack.stops.stoppedAt" : "winBack.stops.messagedAt", { date })}
                </p>
            </div>
            <button type="button" onClick={tap} disabled={change.isPending} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-foreground/[0.07] px-3.5 text-sm font-semibold text-foreground hover:bg-foreground/[0.12] disabled:opacity-50">
                {stopped
                    ? <><Undo2 className="h-4 w-4" aria-hidden="true" />{t("winBack.stops.allow")}</>
                    : <><Ban className="h-4 w-4" aria-hidden="true" />{t("winBack.stop")}</>}
            </button>
        </li>
    );
}
