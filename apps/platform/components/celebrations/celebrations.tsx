"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MOTION, SPRING_MOVE } from "@scheniders/ui/motion";
import { useAuth } from "@/components/auth/auth-provider";
import { useGoalUi } from "@/components/goals/goal-ui-store";
import { LazyPart } from "@/components/layout/lazy-part";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { useMonthGoal } from "@/hooks/use-month-goal";
import { useMonthRun } from "@/hooks/use-month-run";
import { useShopDay } from "@/hooks/use-shop-day";
import { useShopRecords } from "@/hooks/use-shop-records";
import { isTimeForWin, nextWin, readSeenWins, rememberWin, type Win } from "@/lib/goals/wins";
import { BestDayMoment } from "./best-day-moment";
import { BestHourMoment } from "./best-hour-moment";
import { BestWeekdayMoment } from "./best-weekday-moment";
import { FirstOrderMoment } from "./first-order-moment";
import { GoalMoment } from "./goal-moment";
import { MoneyMoment } from "./money-moment";
import { useMoneyWin, type MoneyWin } from "./money-win-store";
import { MonthMoment } from "./month-moment";
import { useQuietMoment } from "./use-quiet-moment";

const loadStory = () => import("@/components/story/story-window").then((m) => m.StoryWindow);

/** Long enough to read it twice. The first order ever stays until it is closed or opened. */
const STAYS_MS = 9_000;

/**
 * Shows a win in the corner, one at a time and once on each device, when the
 * person is between things: never over an open window and never while typing.
 */
export function Celebrations() {
    const { tenantId } = useAuth();
    const { data: day } = useShopDay();
    const { data: records } = useShopRecords();
    const { data: monthGoal } = useMonthGoal();
    const { run } = useMonthRun(monthGoal?.kind ?? null);
    const { story, tellStory } = useGoalUi();
    const [shown, setShown] = useState<Win | MoneyWin | null>(null);
    const { waiting: money, clear: clearMoney } = useMoneyWin();
    // It rises above a bar at the bottom of the page: over the bar of ticked orders it hid Delete.
    const barHeight = useGuideSetup((s) => s.bottomInset);
    const [, lookAgain] = useReducer((n: number) => n + 1, 0);
    const next = () => money ?? (tenantId && day ? nextWin(day, readSeenWins(tenantId), records, monthGoal && run && { goal: monthGoal, run }) : null);
    useQuietMoment(next() !== null && shown === null, money !== null, () => {
        const win = next();
        // Home's own goal band may have celebrated it since this last rendered.
        if (!tenantId || !win) return lookAgain();
        const now = Date.now();
        if (win.kind === "money") clearMoney();
        else if (isTimeForWin(now)) rememberWin(tenantId, win, now);
        else return;
        setShown(win);
    });

    const close = useCallback(() => setShown(null), []);
    const [held, setHeld] = useState(false);
    useEffect(() => {
        if (!shown || shown.kind === "first" || held) return;
        const timer = setTimeout(close, STAYS_MS);
        return () => clearTimeout(timer);
    }, [shown, held, close]);

    return (
        <>
            <AnimatePresence>
                {shown && (
                    <motion.aside
                        key={shown.kind}
                        role="status"
                        data-testid={`win-${shown.kind}`}
                        initial={{ opacity: 0, y: 60 - barHeight, scale: 0.94 }}
                        animate={{ opacity: 1, y: -barHeight, scale: 1 }}
                        exit={{ opacity: 0, y: 24 - barHeight, transition: { duration: MOTION.exit } }}
                        transition={SPRING_MOVE}
                        onPointerEnter={() => setHeld(true)}
                        onPointerLeave={() => setHeld(false)}
                        className="fixed bottom-6 right-6 z-[45] origin-bottom-right"
                    >
                        {shown.kind === "first" && <FirstOrderMoment order={shown.order} onClose={close} />}
                        {shown.kind === "month" && <MonthMoment win={shown} onClose={close} />}
                        {shown.kind === "goal" && <GoalMoment win={shown} onClose={close} />}
                        {shown.kind === "hour" && <BestHourMoment win={shown} onClose={close} />}
                        {shown.kind === "day" && <BestDayMoment win={shown} onClose={close} />}
                        {shown.kind === "week" && <BestWeekdayMoment win={shown} onClose={close} />}
                        {shown.kind === "money" && <MoneyMoment win={shown} onClose={close} />}
                    </motion.aside>
                )}
            </AnimatePresence>
            {story && <LazyPart load={loadStory} when onFail={() => tellStory(null)} props={{ first: story, onClose: () => tellStory(null) }} />}
        </>
    );
}
