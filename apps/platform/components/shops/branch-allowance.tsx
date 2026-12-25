"use client";

import Link from "next/link";
import { Monitor } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { hasFreeBranch, type BranchRoom } from "@/lib/till/branch-room";
import { cn } from "@/lib/utils";
import type { BranchRoomCopy } from "./branch-room-copy";

/**
 * The plan's POS branches at the top of Till › Shops: how many are open, what
 * one more costs, and, when none is left, the way to the billing page. It is
 * there before the add-shop form, so the cost is never a surprise (C4).
 */
export function BranchAllowance({ room, copy }: { room: BranchRoom; copy: BranchRoomCopy }) {
    const { t } = useLanguage();
    const full = !hasFreeBranch(room);

    return (
        <div
            data-testid="branch-allowance"
            data-room={room.kind}
            className={cn(
                "mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4",
                full ? "bg-[var(--pastel-yellow)] text-[#4A3500] dark:bg-white/10 dark:text-[#e2be6e]" : "bg-[var(--card-border)]/20",
            )}
        >
            <div className="flex min-w-0 items-start gap-3">
                <span
                    className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                        full ? "bg-white/70 dark:bg-white/10" : "bg-[#B8E8E0] text-[#1E1E1E]",
                    )}
                >
                    <Monitor className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                    <p className={cn("text-left text-sm", full ? "" : "text-foreground")} dir="auto">
                        <span className="font-semibold">{t("addons.pos_branch")}</span>
                        <span aria-hidden="true"> · </span>
                        {copy.headline}
                    </p>
                    {copy.details.map((line) => (
                        <p key={line} className={cn("mt-0.5 text-left text-xs", full ? "opacity-90" : "text-muted")} dir="auto">
                            {line}
                        </p>
                    ))}
                    {copy.askOwner && (
                        <p className="mt-1 text-left text-xs font-semibold" dir="auto">
                            {copy.askOwner}
                        </p>
                    )}
                </div>
            </div>
            {copy.action && (
                <Link
                    href={copy.action.href}
                    className="inline-flex h-12 shrink-0 items-center rounded-2xl bg-[var(--ink)] px-5 text-sm font-semibold text-white hover:opacity-90 dark:bg-(--primary) dark:text-(--primary-fg)"
                >
                    {copy.action.label}
                </Link>
            )}
        </div>
    );
}
