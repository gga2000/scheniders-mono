"use client";

import { X } from "lucide-react";
import { needsLook, useNeedsWords, type NeedsAction } from "@/components/layout/needs-words";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import type { AttentionLine } from "@/hooks/use-notification-center";
import { useLanguage } from "@/hooks/use-language";
import { useOpenNotification } from "@/hooks/use-open-notification";
import { cn } from "@/lib/utils";

/** The one thing to start on is the picture's gold one. */
const actionLook = (first: boolean) => (first ? { background: PHONE_LOOK.gold, color: PHONE_LOOK.ink } : undefined);
const ACTION = "flex h-11 shrink-0 items-center rounded-full px-4 text-[15px] font-bold";

interface PhoneNeedsProps {
    lines: AttentionLine[];
    /** Only the first few, each one tap; without it every line, and a way to put one aside. */
    brief?: number;
    /** The rest of a brief list. */
    onMore: () => void;
    onHide: (line: AttentionLine) => void;
    onRead: (id: string) => void;
    onNavigate: () => void;
}

/** «يحتاجك هسه» in the phone's bell: what is wrong now and the button that fixes it, on ink like Home's work. */
export function PhoneNeeds({ lines, brief, onMore, onHide, onRead, onNavigate }: PhoneNeedsProps) {
    const { t } = useLanguage();
    const words = useNeedsWords({ onRead, onNavigate });
    const { open } = useOpenNotification(onRead);
    if (lines.length === 0) return null;

    /** A line about one order with no fix of its own opens that order: the call button is there. */
    const actionOf = (line: AttentionLine): NeedsAction | null => {
        const own = words.actionOf(line);
        const { id } = line;
        if (own || !id || line.entity_type !== "order") return own;
        return {
            label: t("notifications.action.open"),
            run: async () => {
                if (await open({ ...line, id, category: "orders", is_read: false })) onNavigate();
            },
        };
    };
    const shown = lines.slice(0, brief);
    const more = lines.length - shown.length;
    const startOn = shown.find((line) => actionOf(line))?.key;

    return (
        <section aria-labelledby="phone-bell-needs" data-testid="phone-bell-needs" className="mb-2 rounded-[28px] bg-[#1d1715] p-2 text-white dark:bg-white/[0.07]">
            <h3 id="phone-bell-needs" className={cn(PHONE_DISPLAY, "px-3 pb-1 pt-2 text-[20px] font-bold leading-7")}>{t("phone.home.needsYou")}</h3>
            <ul>
                {shown.map((line) => {
                    const action = actionOf(line);
                    const text = <span className="min-w-0 flex-1 text-pretty text-start text-[15px] font-medium leading-snug">{words.textOf(line)}</span>;
                    if (brief === undefined) {
                        return (
                            <li key={line.key} data-needs-key={line.key} className="border-white/10 px-2 py-3 not-first:border-t">
                                <div className="flex items-center gap-3">
                                    <NeedsTile line={line} />
                                    {text}
                                </div>
                                <div className="mt-2.5 flex items-center gap-2 ps-14">
                                    {action && (
                                        <button type="button" onClick={action.run} className={cn(ACTION, "bg-white/12 px-5 active:scale-[0.97]")} style={actionLook(line.key === startOn)}>
                                            {action.label}
                                        </button>
                                    )}
                                    <button type="button" onClick={() => onHide(line)} aria-label={t("notifications.needs.hide")} className={cn(ACTION, "gap-1.5 text-white/70 active:bg-white/10")}>
                                        <X className="h-4 w-4" aria-hidden="true" />
                                        {t("phone.bell.hide")}
                                    </button>
                                </div>
                            </li>
                        );
                    }
                    const row = "flex min-h-[60px] w-full items-center gap-3 rounded-[20px] px-2 py-2";
                    return (
                        <li key={line.key} data-needs-key={line.key}>
                            {action ? (
                                <button type="button" onClick={action.run} className={cn(row, "active:bg-white/10")}>
                                    <NeedsTile line={line} />
                                    {text}
                                    <span className={cn(ACTION, "bg-white/12")} style={actionLook(line.key === startOn)}>{action.label}</span>
                                </button>
                            ) : (
                                <div className={row}>
                                    <NeedsTile line={line} />
                                    {text}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
            {more > 0 && (
                <button type="button" onClick={onMore} className="min-h-11 w-full rounded-[20px] text-[15px] font-bold text-white/75 active:bg-white/10">
                    {t("notifications.needs.more", { count: more })}
                </button>
            )}
        </section>
    );
}

function NeedsTile({ line }: { line: AttentionLine }) {
    const { Icon } = needsLook(line);
    return (
        <span
            aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white/12"
            style={line.priority === "urgent" ? { background: PHONE_LOOK.red } : undefined}
        >
            <Icon className="h-[22px] w-[22px]" />
        </span>
    );
}
