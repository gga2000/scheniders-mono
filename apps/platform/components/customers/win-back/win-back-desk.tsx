"use client";

import { useMemo, useState } from "react";
import { CircleCheckBig } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { useWinBackActions, type WinBackAction, type WinBackDay, type WinBackPerson } from "@/hooks/use-win-back";
import { greetingName } from "@/lib/greeting-name";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { cn } from "@/lib/utils";
import { needsGoneProduct, readyWinBackText, winBackMessage } from "@/lib/win-back-message";
import { WinBackEditor } from "./win-back-editor";
import { WinBackList } from "./win-back-list";
import { CARD, DISPLAY } from "./win-back-look";
import { WinBackPersonCard } from "./win-back-person";
import { WinBackResults } from "./win-back-results";

/** The next one still to be messaged after `phone`, going round once. */
function nextWaiting(people: readonly WinBackPerson[], phone: string | null): WinBackPerson | undefined {
    const at = people.findIndex((p) => p.phone === phone);
    return [...people.slice(at + 1), ...people.slice(0, Math.max(at, 0))].find((p) => !p.opened_at);
}

export function WinBackDesk({ day }: { day: WinBackDay }) {
    const { t } = useLanguage();
    const { data: tenant } = useTenant();
    const { mark, undo, saveWording } = useWinBackActions();
    const [picked, setPicked] = useState<string | null>(null);
    const [editing, setEditing] = useState(false);

    const shop = useMemo(
        () => ({ name: tenant?.business_name ?? "", businessTypes: tenant?.business_types ?? [], wording: day.message }),
        [tenant?.business_name, tenant?.business_types, day.message],
    );
    const current = day.people.find((p) => p.phone === picked) ?? nextWaiting(day.people, null);
    const nameOf = (person: WinBackPerson) => greetingName(person.name) || t("winBack.noName");
    const textFor = (person: WinBackPerson) =>
        winBackMessage({ name: person.name, boughtAt: person.bought_at, productName: person.product?.name ?? null }, shop);

    const failed = () => toast.error(t("winBack.toast.failed"));
    const takeBack = (person: WinBackPerson) =>
        undo.mutate(person.phone, { onSuccess: () => setPicked(person.phone), onError: failed });

    const act = (person: WinBackPerson, action: WinBackAction) => {
        setPicked(nextWaiting(day.people, person.phone)?.phone ?? null);
        // mutateAsync: quick taps overlap, and each one's answer must be read.
        mark.mutateAsync({ phone: person.phone, action }).then(({ state, by }) => {
            const name = nameOf(person);
            if (state === "already") {
                toast.warning(t("winBack.toast.already", { name }), by ? t("winBack.toast.alreadyBy", { by }) : undefined);
            } else if (state === "stopped" && action === "opened") {
                toast.warning(t("winBack.toast.noMore", { name }));
            } else if (action !== "opened") {
                toast.success(t(action === "stop" ? "winBack.toast.stopped" : "winBack.toast.skipped", { name }), {
                    action: { label: t("winBack.undo"), onClick: () => takeBack(person) },
                });
            }
        }, failed);
    };

    // The tab opens inside the click itself, or the browser blocks it.
    const send = (person: WinBackPerson) => openWhatsAppChat(person.phone, textFor(person), t, () => act(person, "opened"));

    const saveText = (message: string) =>
        saveWording.mutate(message, {
            onSuccess: () => { setEditing(false); toast.success(t("winBack.edit.saved")); },
            onError: failed,
        });

    return (
        <div className="grid gap-4 lg:h-[calc(100vh-13.5rem)] lg:min-h-[560px] lg:grid-cols-[300px_minmax(0,1fr)_250px] 2xl:grid-cols-[360px_minmax(0,1fr)_300px]">
            {day.people.length === 0 && !editing ? (
                <Resting title={t("winBack.empty.title")} sub={t("winBack.empty.sub")} className="lg:col-span-2" />
            ) : (
                <>
                    <WinBackList day={day} current={current?.phone ?? null} onPick={(phone) => { setPicked(phone); setEditing(false); }} />
                    {editing ? (
                        <WinBackEditor
                            start={day.message ?? readyWinBackText(shop.businessTypes)}
                            own={day.message !== null}
                            saving={saveWording.isPending}
                            onSave={saveText}
                            onClose={() => setEditing(false)}
                        />
                    ) : current ? (
                        <WinBackPersonCard
                            person={current}
                            message={textFor(current)}
                            replaced={day.message !== null && needsGoneProduct(day.message, current.product?.name ?? null)}
                            hasNext={nextWaiting(day.people, current.phone) !== undefined}
                            onSend={() => send(current)}
                            onSkip={() => act(current, "skipped")}
                            onStop={() => act(current, "stop")}
                            onUndo={() => takeBack(current)}
                            onNext={() => setPicked(nextWaiting(day.people, current.phone)?.phone ?? null)}
                            onEdit={() => setEditing(true)}
                        />
                    ) : (
                        <Resting title={t("winBack.done.title")} sub={t(day.quiet_total > 0 ? "winBack.done.sub" : "winBack.done.last")} />
                    )}
                </>
            )}
            <WinBackResults results={day.results} />
        </div>
    );
}

/** Nothing to do: today is finished, or nobody has gone quiet. */
function Resting({ title, sub, className }: { title: string; sub: string; className?: string }) {
    return (
        <div className={cn(CARD, "flex min-h-80 flex-col items-center justify-center gap-2 px-6 text-center", className)}>
            <CircleCheckBig className="mb-2 h-10 w-10 text-[#1f7a4a] dark:text-emerald-400" aria-hidden="true" />
            <h2 className={cn("text-[32px] font-bold leading-tight text-foreground", DISPLAY)}>{title}</h2>
            <p className="max-w-[44ch] text-sm text-muted">{sub}</p>
        </div>
    );
}
