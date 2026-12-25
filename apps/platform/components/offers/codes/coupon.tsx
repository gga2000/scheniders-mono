"use client";

import type { ReactNode } from "react";
import { Eye, Gift, Percent, Tag, Truck, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { OfferDraft } from "@/lib/offers/builder-model";
import { cn } from "@/lib/utils";
import { WINE } from "../offers-subpage";

/** What a code gives, big enough to read at a glance: «15%» over «خصم». */
export interface GiveFace {
    icon: LucideIcon;
    figure: string;
    word: string;
}

/** The figure of an offer; null reads as "only counts". */
export function useGiveFace(): (draft: Pick<OfferDraft, "rewardKind" | "rewardValue"> | null) => GiveFace {
    const { t } = useLanguage();
    return (draft) => {
        if (!draft) return { icon: Eye, figure: "0", word: t("offers.cd.t.counts") };
        const value = draft.rewardValue === null ? "…" : draft.rewardValue.toLocaleString("en-US");
        if (draft.rewardKind === "free_delivery") return { icon: Truck, figure: t("offers.cd.t.free"), word: t("offers.cd.t.delivery") };
        if (draft.rewardKind === "delivery_fee") return { icon: Truck, figure: value, word: t("offers.cd.t.delivery") };
        if (draft.rewardKind === "percent") return { icon: Percent, figure: `${value}%`, word: t("offers.cd.t.off") };
        if (draft.rewardKind === "fixed_price") return { icon: Gift, figure: value, word: t("ob.p.kind.fixed_price") };
        return { icon: Tag, figure: value, word: t("offers.cd.t.off") };
    };
}

/** A code as the coupon it is: a coloured stub with what it gives, and the code. */
export function Coupon({ face, code, children }: { face: GiveFace; code: string; children?: ReactNode }) {
    const { language } = useLanguage();
    const Icon = face.icon;
    return (
        <div className="flex w-full overflow-hidden rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)]" data-testid="offer-coupon">
            <div className={cn("flex w-[42%] shrink-0 flex-col justify-between gap-6 border-r-2 border-dashed border-white/50 p-4", WINE)}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                <div className={cn("flex gap-1.5", language === "ar" ? "flex-col-reverse" : "flex-col")}>
                    {face.figure !== "0" && <span className="text-[30px] font-black leading-none tracking-[-0.03em] tabular-nums">{face.figure}</span>}
                    <span className="text-sm font-bold">{face.word}</span>
                </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-6 p-4">
                <span className={cn("break-words text-left font-black leading-tight text-foreground", /^[\x20-\x7e]*$/.test(code) && "font-mono", code.length > 12 ? "text-base" : "text-xl")}>{code || "· · · ·"}</span>
                <div className="flex flex-col gap-1.5 text-xs font-semibold text-muted">{children}</div>
            </div>
        </div>
    );
}
