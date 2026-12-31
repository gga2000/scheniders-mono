import { accountHill, type AccountDay } from "@scheniders/shared/wholesale";
import { goodKey } from "./goods";
import type { Account, Move } from "./schemas";

/** One shop's account as its page draws it. */

export const balanceOf = (account: Pick<Account, "moves">): number => account.moves.findLast((m) => !m.voided)?.balance ?? 0;

const standing = (account: Pick<Account, "moves">) => account.moves.filter((m) => !m.voided);

/** Debts still open, the oldest first, as a payment closes them. */
export const openDebts = (account: Pick<Account, "moves">): Move[] => standing(account).filter((m) => m.owed > 0);

/** Money past its day: whole lists, and the steps of an agreed plan (a list inside the plan is not late by itself). */
export const lateOf = (account: Pick<Account, "moves" | "plan">): { amount: number; moves: Move[] } => {
    const moves = openDebts(account).filter((m) => m.late);
    return { amount: moves.reduce((sum, m) => sum + m.owed, lateSteps(account.plan)), moves };
};
export const lateSteps = (plan: Account["plan"]): number => (plan?.agreed_on ? plan.late : 0);

/** The last list it took and kept; goods on trial only when it never bought. */
export const lastList = (account: Pick<Account, "moves">): Move | null => standing(account).findLast((m) => m.kind === "list") ?? standing(account).findLast((m) => m.kind === "trial") ?? null;

/** Goods that stand in the shop on trial: the pieces, and what they are worth at their price. */
export const trialOf = (goods: Account["trial"]): { pieces: number; value: number } =>
    goods.reduce((sum, g) => ({ pieces: sum.pieces + g.pieces, value: sum.value + g.pieces * g.price }), { pieces: 0, value: 0 });

/** What was owed at the end of each of the last days something moved. */
export const accountDays = (account: Pick<Account, "moves" | "today">): AccountDay[] =>
    accountHill(standing(account).flatMap((move) => (move.balance !== null && movesMoney(move) ? [{ day: move.day, balance: move.balance }] : [])), account.today);

export interface Favourite {
    key: string;
    name: string;
    image: string | null;
    pieces: number;
}

/** What it takes most: pieces bought less pieces brought back. */
export function favourites(account: Pick<Account, "moves">, most = 4): Favourite[] {
    const taken = new Map<string, Favourite>();
    for (const move of standing(account)) {
        if (move.kind !== "list" && move.kind !== "sold" && move.kind !== "back") continue;
        for (const line of move.lines) {
            const key = goodKey(line);
            const known = taken.get(key) ?? { key, name: line.name, image: line.image, pieces: 0 };
            taken.set(key, { ...known, image: line.image ?? known.image, pieces: known.pieces + (move.kind === "back" ? -line.qty : line.qty) });
        }
    }
    return [...taken.values()].filter((f) => f.pieces > 0).sort((a, b) => b.pieces - a.pieces).slice(0, most);
}

/** Goods on trial go and come back without touching the account. */
export const movesMoney = (move: Pick<Move, "kind">): boolean => SIGN[move.kind] !== 0;

const SIGN: Record<Move["kind"], 1 | 0 | -1> = { open: 1, list: 1, sold: 1, pay: -1, back: -1, trial: 0, tback: 0 };
/** What a move does to the account: a list and what was sold add, money and goods coming back take off, goods on trial do nothing. */
export const effectOf = (move: Pick<Move, "kind" | "amount">): number => SIGN[move.kind] * move.amount;
