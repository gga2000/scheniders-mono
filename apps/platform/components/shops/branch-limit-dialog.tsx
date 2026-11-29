"use client";

import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import type { BranchRoomCopy } from "./branch-room-copy";

/**
 * What adding a shop, or switching one back on, opens when the plan has no
 * branch left: the cost and the way to billing, in place of a form the
 * database would refuse (C4).
 */
export function BranchLimitDialog({ kind, copy, onClose }: { kind: "buy" | "upgrade"; copy: BranchRoomCopy; onClose: () => void }) {
    const { t } = useLanguage();

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-md" data-testid="branch-limit-dialog">
                <DialogHeader>
                    <DialogTitle>{t(kind === "buy" ? "shops.branches.dialog.buyTitle" : "shops.branches.dialog.planTitle")}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {t("shops.branches.dialog.body")}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-1.5 rounded-2xl bg-[var(--card-border)]/20 p-4">
                    <p className="text-left text-sm font-semibold text-foreground" dir="auto">{copy.headline}</p>
                    {copy.details.map((line) => (
                        <p key={line} className="text-left text-sm text-muted" dir="auto">
                            {line}
                        </p>
                    ))}
                </div>
                {copy.askOwner && (
                    <p className="text-left text-sm font-semibold text-foreground" dir="auto">
                        {copy.askOwner}
                    </p>
                )}

                <DialogFooter className="gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-12 rounded-2xl border border-[var(--card-border)] px-5 text-sm font-semibold text-foreground"
                    >
                        {t("shops.branches.dialog.later")}
                    </button>
                    {copy.action && (
                        <Link
                            href={copy.action.href}
                            onClick={onClose}
                            className="inline-flex h-12 items-center justify-center rounded-2xl bg-[var(--ink)] px-6 text-sm font-semibold text-white hover:opacity-90 dark:bg-[#E5243B] dark:text-white"
                        >
                            {copy.action.label}
                        </Link>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
