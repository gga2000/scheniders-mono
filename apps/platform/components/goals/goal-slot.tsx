"use client";

import dynamic from "next/dynamic";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useSetDailyGoal, useShopDay } from "@/hooks/use-shop-day";
import { useShopRecords } from "@/hooks/use-shop-records";
import { useToast } from "@/hooks/use-toast";
import { hourNow } from "@/lib/goals/hour-words";
import { hasRecords } from "@/lib/goals/records";
import { goalLook } from "@/lib/goals/shop-day";
import { isAdminRole } from "@/lib/permissions";
import { GoalAsk } from "./goal-ask";
import { GoalBand } from "./goal-band";
import { GoalRest } from "./goal-rest";
import { useGoalUi } from "./goal-ui-store";

const GoalDialog = dynamic(() => import("./goal-dialog").then((m) => ({ default: m.GoalDialog })), { ssr: false });
const RecordsDialog = dynamic(() => import("./records-dialog").then((m) => ({ default: m.RecordsDialog })), { ssr: false });

/**
 * The top of Home: today's goal, or the goal asleep in a quiet shop, or the
 * question that sets one. Until the day has loaded, and if it cannot load, there
 * is nothing here: Home below is whole without it.
 *
 * `ask` false leaves out the question: a shop with no order yet has one step to
 * do first. A goal it has set still shows.
 */
export function GoalSlot({ ask = true }: { ask?: boolean }) {
    const { role, tenantId } = useAuth();
    const { t } = useLanguage();
    const { toast } = useToast();
    const { data: day } = useShopDay();
    const { data: records } = useShopRecords();
    const setGoal = useSetDailyGoal();
    const { dialogOpen, setDialogOpen, recordsOpen, setRecordsOpen, askClosed, closeAsk } = useGoalUi();
    if (!day || !tenantId) return null;

    const mayChange = isAdminRole(role);
    const look = goalLook(day, mayChange);
    const save = (goal: number | null) =>
        setGoal.mutate(goal, {
            onSuccess: () => {
                setDialogOpen(false);
                toast({ variant: "success", title: goal === null ? t("goals.removed") : t("goals.saved", { count: goal }) });
            },
            onError: (error) => toast({ variant: "error", title: t("goals.saveFailed"), description: error.message }),
        });
    const change = mayChange ? () => setDialogOpen(true) : undefined;
    const showRecords = records && hasRecords(records) ? () => setRecordsOpen(true) : undefined;

    return (
        <>
            {look === "ask" && ask && !askClosed.has(tenantId) && (
                <GoalAsk day={day} saving={setGoal.isPending} onPick={save} onOther={() => setDialogOpen(true)} onClose={() => closeAsk(tenantId)} />
            )}
            {look === "rest" && <GoalRest day={day} onChange={change} onRecords={showRecords} />}
            {look === "band" && day.goal !== null && <GoalBand day={day} goal={day.goal} hour={hourNow()} onChange={change} onRecords={showRecords} />}
            {dialogOpen && mayChange && <GoalDialog day={day} saving={setGoal.isPending} onSave={save} onClose={() => setDialogOpen(false)} />}
            {recordsOpen && records && <RecordsDialog records={records} today={day} onClose={() => setRecordsOpen(false)} />}
        </>
    );
}
