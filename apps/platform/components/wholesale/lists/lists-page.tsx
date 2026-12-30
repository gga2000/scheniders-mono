"use client";

import { useState } from "react";
import { Package, PackageCheck, Plus, Truck, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleLists } from "@/hooks/use-wholesale";
import { agoText } from "@/lib/wholesale/words";
import type { Lists, OnTheMove, Stage } from "@/lib/wholesale/schemas";
import { formatCount } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, LINK_BUTTON, MAIN_BUTTON } from "../look";
import { LoadState, Waiting } from "../load-state";
import { PageHead } from "../page-head";
import { ShopName } from "../shop-name";
import { useWholesaleWindow } from "../window-context";
import { ListCard } from "./list-card";
import { UnfinishedLists } from "./unfinished-lists";

/** Every list from the moment it is written until it is at the shop's door. */
export function ListsPage() {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const read = useWholesaleLists();
    return (
        <>
            <PageHead title={t("nav.wholesaleLists")} sub={t("wholesale.lists.sub")}>
                {mayWrite && <button type="button" onClick={() => open({ kind: "list" })} className={MAIN_BUTTON}><Plus className="size-[18px]" aria-hidden="true" />{t("wholesale.list.new")}</button>}
            </PageHead>
            {mayWrite && <UnfinishedLists />}
            <LoadState read={read} waiting={<Waiting heights={[420, 420, 420]} className="lg:grid-cols-3" />}>
                {(lists) => (
                    <div className="grid items-start gap-4 lg:grid-cols-3">
                        <Lane lists={lists} stage="pack" title={t("wholesale.stage.pack")} none={t("wholesale.lists.nonePack")} icon={Package} tint="text-[#c2541b] dark:text-[#ff9a5f]" />
                        <Lane lists={lists} stage="road" title={t("wholesale.stage.road")} none={t("wholesale.lists.noneRoad")} icon={Truck} tint="text-[#1f7fc4] dark:text-[#6db9f0]" />
                        <Lane lists={lists} stage="done" title={t("wholesale.stage.done")} none={t("wholesale.lists.noneDone")} icon={PackageCheck} tint="text-[#1f7a4a] dark:text-[#6fd39a]" />
                    </div>
                )}
            </LoadState>
        </>
    );
}

/** The arrived ones stay short until they are asked for. */
const DONE_SHOWN = 2;

function Lane({ lists: { today, lists, done_in_all }, stage, title, none, icon: Icon, tint }: { lists: Lists; stage: Stage; title: string; none: string; icon: LucideIcon; tint: string }) {
    const { t } = useLanguage();
    const [all, setAll] = useState(false);
    const mine = lists.filter((l) => l.stage === stage);
    const cards = stage === "done" ? mine.slice(0, DONE_SHOWN) : mine;
    const rest = mine.slice(cards.length);
    const count = stage === "done" ? done_in_all : mine.length;
    return (
        <section className={`${CARD} grid min-w-0 content-start gap-3 p-3 lg:min-h-[420px]`}>
            <header className="flex min-h-10 items-center gap-2.5 px-1.5">
                <Icon className={`size-[22px] ${tint}`} aria-hidden="true" />
                <h2 className="flex-1 text-base font-bold text-foreground">{title}</h2>
                <span className="grid h-[30px] min-w-[30px] place-items-center rounded-full bg-[#f1ebdf] dark:bg-white/[0.08] px-2 text-sm font-bold tabular-nums text-foreground">{formatCount(count)}</span>
            </header>
            {cards.map((list) => <ListCard key={list.id} today={today} list={list} />)}
            {!mine.length && <p className="px-1.5 py-6 text-sm font-medium text-muted-foreground">{none}</p>}
            {rest.length > 0 && (
                <div className="border-t border-(--card-border) px-1.5">
                    {all && <ul className="max-h-[420px] divide-y divide-(--card-border) overflow-y-auto">{rest.map((list) => <DoneRow key={list.id} today={today} list={list} />)}</ul>}
                    <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={LINK_BUTTON}>{all ? t("wholesale.lists.fold") : t("wholesale.lists.all", { count: mine.length })}</button>
                </div>
            )}
        </section>
    );
}

function DoneRow({ today, list }: { today: string; list: OnTheMove }) {
    const { t } = useLanguage();
    const { open } = useWholesaleWindow();
    return (
        <li>
            <button type="button" onClick={() => open({ kind: "paper", moveId: list.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:underline hover:underline-offset-4">
                <span className="min-w-0">
                    <ShopName name={list.shop.name} className="text-base" />
                    <span className="[unicode-bidi:plaintext] block text-sm font-medium text-muted-foreground">{list.list_no}{t("wholesale.comma")}{agoText(t, today, list.day)}</span>
                </span>
                <Amount value={list.amount} className="font-bold text-foreground" />
            </button>
        </li>
    );
}
