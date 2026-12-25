"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, ScanBarcode, Store } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePlayApp } from "@/hooks/use-play-app";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { useShops, useTillBranches, useTillMembers, type Shop } from "@/hooks/use-shops";
import { branchRoom, hasFreeBranch } from "@/lib/till/branch-room";
import { ShopsTable } from "./shops-table";
import { ShopDialog } from "./shop-dialog";
import { BranchAllowance } from "./branch-allowance";
import { BranchLimitDialog } from "./branch-limit-dialog";
import { branchRoomCopy } from "./branch-room-copy";
import { TillRulesCard } from "./till-rules-card";
import { TillPinsCard } from "./till-pins-card";
import { TillChipsCard } from "./till-chips-card";
import { TillLogCard } from "./till-log-card";
import { TillHoursCard } from "./till-hours-card";
import { ShopInsightsCard } from "./shop-insights-card";

const CARD = "rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)]";

/**
 * Shops & rules (Shop Till phase 0): the store's physical shops, who works in
 * each, the till rules and cashier PINs. Staff without shops.manage see only
 * their own PIN card. It is the home of the sidebar's till section, so it
 * also opens the selling screen for those who may sell.
 */
export function ShopsPage() {
    const { t, language } = useLanguage();
    const playApp = usePlayApp();
    const { can } = usePermission();
    const manage = can(PERMISSIONS.MANAGE_SHOPS);
    // Same rule as the /till route: admins, or anyone granted till.sell.
    const sell = can(PERMISSIONS.TILL_SELL);
    const shops = useShops();
    const members = useTillMembers();
    // null = closed; "new" = adding; a shop = editing it.
    const [editing, setEditing] = useState<Shop | "new" | null>(null);
    // The plan's POS branches. Until they load (or if the read fails) the add
    // action opens the form as before, and shop_branch_guard still has the last word.
    const branches = useTillBranches(manage);
    const room = branches.data ? branchRoom(branches.data) : null;
    // Google Play's copy of the app sells no branch or plan: the limit shows, with
    // no price, cost or way to buy (hooks/use-play-app.ts).
    const fullCopy = branches.data && room ? branchRoomCopy(branches.data, room, t, language) : null;
    const copy = fullCopy && playApp ? { ...fullCopy, details: [], action: null, askOwner: null, chip: null } : fullCopy;
    // No branch left: more can be bought, the plan waiting for the next payment
    // has none, or only another plan has one.
    const full = room !== null && !hasFreeBranch(room);
    const [limitOpen, setLimitOpen] = useState(false);
    // A new shop takes a branch: with none left, the add action explains the cost instead of opening the form.
    const add = () => (full ? setLimitOpen(true) : setEditing("new"));
    const costChip = (dark: string) => copy?.chip && (
        <span className={`rounded-full bg-[var(--pastel-yellow)] px-2.5 py-0.5 text-xs font-semibold text-[#4A3500] ${dark}`}>
            {copy.chip}
        </span>
    );

    return (
        <div className="min-h-screen p-6 md:p-8">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("till.shops.title")}</h1>
                        <p className="mt-0.5 text-left text-sm text-muted" dir="auto">{t("till.shops.subtitle")}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        {manage && (
                            <button
                                type="button"
                                onClick={add}
                                className={`${CARD} inline-flex h-12 items-center gap-2 px-5 text-sm font-semibold text-foreground hover:bg-[var(--card-hover,transparent)]`}
                            >
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {t("till.shops.add")}
                                {costChip("dark:bg-white/10 dark:text-[#e2be6e]")}
                            </button>
                        )}
                        {sell && (
                            <Link
                                href="/till"
                                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-[var(--ink)] px-5 text-sm font-semibold text-white hover:opacity-90 dark:bg-(--primary) dark:text-(--primary-fg)"
                            >
                                <ScanBarcode className="h-4 w-4" aria-hidden="true" />
                                {t("till.shops.openTill")}
                            </Link>
                        )}
                    </div>
                </header>

                {manage && (
                    <section className={`${CARD} p-5`} aria-label={t("till.shops.title")}>
                        {room && copy && <BranchAllowance room={room} copy={copy} />}
                        {shops.isError ? (
                            <p className="text-sm text-muted"><bdi>{t("till.shops.loadFailed")}</bdi></p>
                        ) : shops.isPending || members.isPending ? (
                            <div className="h-32 animate-pulse rounded-2xl bg-[var(--card-border)]/40" aria-busy="true" />
                        ) : shops.data.length === 0 ? (
                            <div className="flex flex-col items-center gap-3 py-10 text-center">
                                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#B8E8E0] text-[#1E1E1E]">
                                    <Store className="h-6 w-6" aria-hidden="true" />
                                </span>
                                <p className="text-base font-semibold text-foreground">{t("till.shops.emptyTitle")}</p>
                                <p className="max-w-md text-sm text-muted" dir="auto">{t("till.shops.emptyBody")}</p>
                                <button
                                    type="button"
                                    onClick={add}
                                    className="mt-1 inline-flex h-12 items-center gap-2 rounded-2xl bg-[var(--ink)] px-6 text-sm font-semibold text-white dark:bg-(--primary) dark:text-(--primary-fg)"
                                >
                                    {t("till.shops.addFirst")}
                                    {costChip("dark:bg-black/10 dark:text-(--primary-fg)")}
                                </button>
                            </div>
                        ) : (
                            <ShopsTable
                                shops={shops.data}
                                members={members.data ?? []}
                                onEdit={setEditing}
                                onNoBranch={full ? () => setLimitOpen(true) : undefined}
                            />
                        )}
                    </section>
                )}

                <div className={manage ? "grid gap-5 lg:grid-cols-2" : "max-w-xl"}>
                    {manage && <TillRulesCard />}
                    <TillPinsCard members={members.data ?? []} loading={members.isPending} manage={manage} />
                    {manage && <TillChipsCard />}
                    {manage && <TillHoursCard members={members.data ?? []} />}
                    {manage && <TillLogCard shops={shops.data ?? []} members={members.data ?? []} />}
                </div>
                {manage && <ShopInsightsCard shops={shops.data ?? []} />}
            </div>

            {editing !== null && (
                <ShopDialog
                    shop={editing === "new" ? null : editing}
                    members={members.data ?? []}
                    onClose={() => setEditing(null)}
                />
            )}
            {limitOpen && full && copy?.dialogTitle && (
                <BranchLimitDialog title={copy.dialogTitle} copy={copy} onClose={() => setLimitOpen(false)} />
            )}
        </div>
    );
}
