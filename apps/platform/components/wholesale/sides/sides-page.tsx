"use client";

import { HandCoins, NotebookPen, ReceiptText } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleHome, useWholesaleSides } from "@/hooks/use-wholesale";
import { comingFrom } from "@/lib/wholesale/cash-line";
import type { Home, Sides } from "@/lib/wholesale/schemas";
import { LINE_BUTTON, MAIN_BUTTON } from "../look";
import { LoadState, Waiting } from "../load-state";
import { PageHead } from "../page-head";
import { useWholesaleWindow } from "../window-context";
import { CashCard } from "./cash-card";
import { GoalCard } from "./goal-card";
import { TheirsCard } from "./theirs-card";
import { YoursCard } from "./yours-card";

/** «إلي وعليّ»: what the shops owe him and what he owes, on one line of money. */
export function SidesPage() {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const sides = useWholesaleSides();
    const home = useWholesaleHome();
    return (
        <>
            <PageHead title={t("nav.wholesaleSides")} sub={t("wholesale.sides.sub")}>
                {mayWrite && (
                    <>
                        <button type="button" onClick={() => open({ kind: "owe" })} className={LINE_BUTTON}><NotebookPen className="size-[18px]" aria-hidden="true" />{t("wholesale.owe.title")}</button>
                        <button type="button" onClick={() => open({ kind: "bill" })} className={LINE_BUTTON}><ReceiptText className="size-[18px]" aria-hidden="true" />{t("wholesale.bill.title")}</button>
                        <button type="button" onClick={() => open({ kind: "need" })} className={MAIN_BUTTON}><HandCoins className="size-[18px]" aria-hidden="true" />{t("wholesale.need.title")}</button>
                    </>
                )}
            </PageHead>
            <LoadState read={sides} waiting={<Waiting heights={[480, 320]} />}>
                {(both) => <LoadState read={home} waiting={<Waiting heights={[480, 320]} />}>{(shops) => <Both sides={both} home={shops} />}</LoadState>}
            </LoadState>
        </>
    );
}

function Both({ sides, home }: { sides: Sides; home: Home }) {
    const coming = comingFrom(sides, home.shops);
    return (
        <>
            {sides.goal && <GoalCard goal={sides.goal} home={home} />}
            <CashCard sides={sides} coming={coming} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <TheirsCard coming={coming} today={sides.today} />
                <YoursCard sides={sides} />
            </div>
        </>
    );
}
