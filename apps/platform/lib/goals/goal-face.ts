import { amountWords, shortAmountWords } from "./amount-words";
import { restTitle } from "./goal-top";
import type { MonthGoal } from "./month-goal";
import { partOf, type MonthRun } from "./month-run";
import { dayHill, type ShopDay } from "./shop-day";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** A goal in two short lines, a ring and a small hill: for where its whole band has no room. */
export interface GoalFace {
    look: "day" | "month" | "rest";
    reached: boolean;
    /** The ring: so much of the goal. */
    value: number;
    goal: number;
    /** What stands in the ring. */
    figure: { value: number; percent: boolean };
    title: string;
    line: string;
    /** One number for each hour or day, oldest first. */
    hill: readonly number[];
    /** All of it in one sentence, for screen readers and the tooltip. */
    said: string;
}

/** The question to a shop that has no goal yet. */
export interface GoalQuestion {
    look: "ask";
    title: string;
    line: string;
    said: string;
}

export function dayFace(t: Translate, day: ShopDay, goal: number, hourNow: number): GoalFace {
    const { orders } = day;
    const reached = orders >= goal;
    return {
        look: "day",
        reached,
        value: orders,
        goal,
        figure: { value: orders, percent: false },
        title: reached ? t("goals.reached") : t("goals.left", { count: goal - orders }),
        line: reached ? t("goals.over", { count: orders - goal }) : t("goals.pill.day", { goal }),
        hill: dayHill(day.hours, hourNow, () => "").points.map((point) => point.value),
        said: t("goals.mini", { orders, goal }),
    };
}

/** `covered`: the shop's money is covered, so a goal in sales speaks in parts of itself. */
export function monthFace(t: Translate, { kind, amount }: MonthGoal, run: MonthRun, covered: boolean): GoalFace {
    const total = run.days.reduce((all, n) => all + n, 0);
    const reached = total >= amount;
    const parts = kind === "sales" && covered;
    const part = partOf(amount, total);
    const say = (n: number) => amountWords(t, kind, n);
    const title = reached ? t("month.reached") : parts ? t("month.part", { part }) : t("month.left", { amount: say(amount - total) });
    const over = total > amount ? t("month.over", { amount: say(total - amount) }) : t("goals.over", { count: 0 });
    return {
        look: "month",
        reached,
        value: total,
        goal: amount,
        figure: kind === "sales" ? { value: part, percent: true } : { value: total, percent: false },
        title,
        line: parts ? t("month.title") : reached ? over : t("goals.pill.month", { goal: shortAmountWords(t, kind, amount) }),
        hill: run.days,
        said: `${t("month.title")}: ${title}`,
    };
}

/** Quiet days: the goal keeps its number on screen, over the two weeks behind it. */
export function restFace(t: Translate, day: ShopDay): GoalFace {
    const title = restTitle(t, day);
    const line = t("goals.rest.short");
    return {
        look: "rest",
        reached: false,
        value: day.orders,
        goal: day.goal ?? 1,
        figure: { value: day.orders, percent: false },
        title,
        line,
        hill: [...day.before, day.orders],
        said: `${title}. ${line}`,
    };
}

export const goalQuestion = (t: Translate): GoalQuestion => ({ look: "ask", title: t("goals.ask"), line: t("goals.pill.ask"), said: t("goals.ask") });

/** The hill in at most so many points, neighbours added up, so that each has its room. The last point is always the latest hours or days. */
export function inPoints(values: readonly number[], most: number): number[] {
    const each = Math.ceil(values.length / most);
    const points: number[] = [];
    for (let end = values.length; end > 0; end -= each) {
        points.unshift(values.slice(Math.max(0, end - each), end).reduce((sum, n) => sum + n, 0));
    }
    return points;
}
