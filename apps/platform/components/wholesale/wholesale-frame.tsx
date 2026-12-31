"use client";

import { useMemo, useState, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { LazyPart, warmPart } from "@/components/layout/lazy-part";
import { usePermission } from "@/hooks/use-permission";
import { useTenant } from "@/hooks/use-tenant";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Waiting } from "./load-state";
import { PhoneTabs } from "./phone-tabs";
import { ShutBand } from "./shut-band";
import { WindowContext, type WholesaleWindow } from "./window-context";

const loadWindows = () => import("./windows/wholesale-windows").then((m) => m.WholesaleWindows);

/** Around every wholesale page: only a store that sells to shops too has them, and one window opens over them all. */
export function WholesaleFrame({ children }: { children: ReactNode }) {
    const { data: tenant, isPending } = useTenant();
    const [shown, setShown] = useState<WholesaleWindow | null>(null);
    const { can } = usePermission();
    const mayWrite = can(PERMISSIONS.EDIT_FINANCIALS);
    const control = useMemo(() => ({ open: setShown, close: () => setShown(null), mayWrite }), [mayWrite]);
    if (!isPending && tenant?.wholesale_on !== true) notFound();
    return (
        <WindowContext value={control}>
            <div onPointerEnter={() => warmPart(loadWindows)} className={cn(balooArabic.variable, balooDigits.variable, "wholesale bidi-text mx-auto flex w-full max-w-[1520px] flex-col gap-5 p-6 max-md:gap-4 max-md:px-4 max-md:pb-6 max-md:pt-1 md:p-8")}>
                <PhoneTabs />
                {isPending ? <Waiting heights={[90, 420]} /> : <><ShutBand />{children}</>}
            </div>
            <LazyPart load={loadWindows} when={shown !== null} onFail={control.close} props={{ shown, onClose: control.close }} />
        </WindowContext>
    );
}
