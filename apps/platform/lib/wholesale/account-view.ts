import { daysAgo } from "./days";
import { goodKey } from "./goods";
import type { Account, Move } from "./schemas";

/** One shop's account as its page draws it. */

export const balanceOf = (account: Pick<Account, "moves">): number => account.moves.findLast((m) => !m.voided)?.balance ?? 0;

const standing = (account: Pick<Account, "moves">) => account.moves.filter((m) => !m.voided);

/** Debts still open, the oldest first, as a payment closes them. */
export const openDebts = (account: Pick<Account, "moves">): Move[] => standing(account).filter((m) => m.owed > 0);

export const lateOf = (account: Pick<Account, "moves">): { amount: number; moves: Move[] } => {
    const moves = openDebts(account).filter((m) => m.late);
    return { amount: moves.reduce((sum, m) => sum + m.owed, 0), moves };
};

/** The last list it took and kept. */
export const lastList = (account: Pick<Account, "moves">): Move | null => standing(account).findLast((m) => m.kind === "list") ?? null;

export interface AccountDay {
    day: string;
    balance: number;
    /** Where it stands across the hill, 0 to 1: every day has the same width. */
    at: number;
    /** The day before the first move, there only so that one move has something to climb from. */
    before?: true;
}

const DAYS_SHOWN = 7;
/** Two days close together still get room for their dots. */
const LEAST_GAP = 0.05;
const FROM = 0.055, TO = 0.925;

/** What was owed at the end of each of the last days something moved, always ending today. */
export function accountDays(account: Pick<Account, "moves" | "today">): AccountDay[] {
    const byDay = new Map<string, number>();
    for (const move of standing(account)) if (move.balance !== null) byDay.set(move.day, move.balance);
    const days: { day: string; balance: number; before?: true }[] = [...byDay].map(([day, balance]) => ({ day, balance })).slice(-DAYS_SHOWN);
    if (days.at(-1)?.day !== account.today) days.push({ day: account.today, balance: days.at(-1)?.balance ?? 0 });
    if (days.length < 2) days.unshift({ day: days[0].day, balance: 0, before: true });
    const gaps = days.map((d, i) => (i ? Math.max(0, daysAgo(d.day, days[i - 1].day)) : 0));
    const all = gaps.reduce((sum, gap) => sum + gap, 0) || 1;
    let along = 0;
    const places = gaps.map((gap, i) => (along += i ? Math.max(gap, all * LEAST_GAP) : 0));
    const width = places[places.length - 1] || 1;
    return days.map((d, i) => ({ ...d, at: FROM + (places[i] / width) * (TO - FROM) }));
}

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
        if (move.kind !== "list" && move.kind !== "back") continue;
        for (const line of move.lines) {
            const key = goodKey(line);
            const known = taken.get(key) ?? { key, name: line.name, image: line.image, pieces: 0 };
            taken.set(key, { ...known, image: line.image ?? known.image, pieces: known.pieces + (move.kind === "list" ? line.qty : -line.qty) });
        }
    }
    return [...taken.values()].filter((f) => f.pieces > 0).sort((a, b) => b.pieces - a.pieces).slice(0, most);
}

/** What a move does to the account: a list adds, money and goods coming back take off. */
export const effectOf = (move: Pick<Move, "kind" | "amount">): number => (move.kind === "list" || move.kind === "open" ? move.amount : -move.amount);
