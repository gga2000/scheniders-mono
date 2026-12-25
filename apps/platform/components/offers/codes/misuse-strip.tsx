"use client";

import { Pause, Repeat2, ShieldAlert, Undo2, UserRound, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { CodeFlag, CodeRow, Partner } from "@/lib/offers/offer-codes";
import { cn } from "@/lib/utils";
import { CARD, QUIET_BTN } from "../offers-ui";

const ICONS: Record<CodeFlag["flag"], LucideIcon> = { refused: Undo2, phone: Repeat2, own: UserRound };

/** Codes that look misused, each with its reason in numbers and a pause. */
export function MisuseStrip({ flags, codes, partners, canPause, busy, onPause }: { flags: readonly CodeFlag[]; codes: readonly CodeRow[]; partners: readonly Partner[]; canPause: boolean; busy: boolean; onPause: (code: CodeRow) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const shown = flags.flatMap((f) => {
        const code = codes.find((c) => c.id === f.code_id);
        return code ? [{ f, code }] : [];
    });
    if (shown.length === 0) return null;
    return (
        <section className={cn(CARD, "overflow-hidden")} data-testid="offer-codes-misuse">
            <h2 className="flex items-center gap-2 px-6 pb-3 pt-5 text-left text-base font-black text-foreground">
                <ShieldAlert className="h-5 w-5 text-[#C81E32] dark:text-[#F87171]" aria-hidden="true" />
                {t("offers.cd.w.title")}
            </h2>
            <div className="-ml-px flex flex-wrap">
                {shown.map(({ f, code }) => {
                    const Icon = ICONS[f.flag];
                    const name = partners.find((p) => p.id === code.partner_id)?.name ?? code.code;
                    return (
                        <article key={`${f.code_id}-${f.flag}-${f.phone ?? ""}`} className="flex min-w-0 grow basis-[360px] items-center gap-3 border-l border-t border-[var(--card-border)] px-6 py-4" data-testid={`offer-flag-${f.flag}`}>
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#E5243B]/10 text-[#C81E32] dark:text-[#F87171]" aria-hidden="true">
                                <Icon className="h-5 w-5" />
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className={cn("truncate text-left text-sm font-black text-foreground", code.kind === "code" && "font-mono")}>{code.kind === "link" ? (code.label ?? code.code) : code.code}</span>
                                <span className="text-left text-sm font-semibold text-foreground" dir={dir}>
                                    {f.flag === "refused" ? t("offers.cd.w.refused", { n: f.n, total: f.of_total ?? f.n }) : f.flag === "phone" ? t("offers.cd.w.phone", { n: f.n }) : t("offers.cd.w.own", { name, n: f.n })}
                                </span>
                                <span className="text-left text-xs text-muted" dir="auto">
                                    {f.flag === "refused" ? t("offers.cd.w.refusedShop", { n: f.shop_percent ?? 0 }) : f.flag === "phone" ? f.phone : t("offers.cd.w.ownNote")}
                                </span>
                            </div>
                            {canPause && (
                                <button type="button" onClick={() => onPause(code)} disabled={busy} className={cn(QUIET_BTN, "h-10 px-3")} data-testid="offer-flag-pause">
                                    <Pause className="h-4 w-4" aria-hidden="true" />
                                    {t("offers.cd.w.pause")}
                                </button>
                            )}
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
