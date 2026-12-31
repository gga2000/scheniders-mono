"use client";

import { useRouter } from "next/navigation";
import { Banknote } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useWholesaleHome, useWholesaleMoney } from "@/hooks/use-wholesale";
import { MAIN_BUTTON } from "../look";
import { LoadState, Waiting } from "../load-state";
import { PageHead } from "../page-head";
import { useWholesaleWindow } from "../window-context";
import { CameIn } from "./came-in";
import { DebtAges } from "./debt-ages";
import { MeltCard } from "./melt-card";
import { NightCard } from "./night-card";

/** What came in tonight from every side, and what is still out with the shops. */
export function MoneyPage() {
    const { t } = useLanguage();
    const router = useRouter();
    const { open, mayWrite } = useWholesaleWindow();
    const read = useWholesaleMoney();
    const home = useWholesaleHome().data;
    return (
        <>
            <PageHead title={t("nav.wholesaleMoney")} sub={t("wholesale.money.sub")}>
                {mayWrite && <button type="button" onClick={() => open({ kind: "pay" })} className={MAIN_BUTTON}><Banknote className="size-[18px]" aria-hidden="true" />{t("wholesale.pay.take")}</button>}
            </PageHead>
            <LoadState read={read} waiting={<Waiting heights={[320, 400]} />}>
                {(money) => (
                    <>
                        <NightCard money={money} />
                        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
                            <CameIn pays={money.pays} home={home} onAll={() => router.push("/wholesale/shops")} />
                            <DebtAges money={money} />
                        </div>
                        <MeltCard />
                    </>
                )}
            </LoadState>
        </>
    );
}
