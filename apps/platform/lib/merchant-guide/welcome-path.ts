// The steps the welcome screen draws under its questions: the basics, the
// first order, and the phases the answers add (a shop till, a team), with
// one total time. It reads the same phase list as the «دليلك» corner list,
// so it never promises a phase the merchant won't get. Also the owner's
// name the welcome greets.

import { FOUNDATION_STEPS, type FoundationStep } from "./foundation";
import { FOUNDATION_PLACES } from "./steps";
import { TOUR_PHASES, phaseAvailable, type GuideShopFacts } from "./tours";

/** About how long the three basics take a first-time merchant. */
export const BASICS_MINUTES = 5;
export const FIRST_ORDER_MINUTES = 4;

export interface WelcomePathRow {
    id: string;
    labelKey: string;
    minutes: number;
    /** The steps inside this row, shown under it (the basics' three). */
    steps: readonly { id: FoundationStep; labelKey: string }[];
    /** Added by an answer on this screen. */
    added: boolean;
}

export interface WelcomePath {
    rows: WelcomePathRow[];
    /** All the rows' minutes: the one total the welcome shows (Ali, 29 Nov). */
    minutes: number;
    /** The other phases, waiting in «دليلك». */
    more: number;
}

/** Link facts are unknown before the basics; they never add or remove a phase here. */
export function welcomePath(answers: { inShop: boolean | null; staff: boolean | null }): WelcomePath {
    const facts: GuideShopFacts = {
        inShop: answers.inShop === true,
        staff: answers.staff === true,
        primeLinked: false,
        adsLinked: false,
    };
    const added = TOUR_PHASES.filter((p) => p.when && phaseAvailable(p, facts));
    const always = TOUR_PHASES.filter((p) => !p.when);
    const rows: WelcomePathRow[] = [
        {
            id: "basics",
            labelKey: "guide.phase.foundation",
            minutes: BASICS_MINUTES,
            steps: FOUNDATION_STEPS.map((id) => ({ id, labelKey: FOUNDATION_PLACES[id].labelKey })),
            added: false,
        },
        { id: "first_order", labelKey: "guide.phase.firstOrder", minutes: FIRST_ORDER_MINUTES, steps: [], added: false },
        ...added.map((p) => ({ id: p.id, labelKey: p.labelKey, minutes: p.minutes, steps: [], added: true })),
    ];
    return { rows, minutes: rows.reduce((sum, row) => sum + row.minutes, 0), more: always.length };
}

/** Lower-cased, with runs of spaces as one, so «Perfume  House» and «perfume house» match. */
function plain(text: string): string {
    return text.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * The owner's name to fill in on the welcome, or "" to ask for it. Signup
 * stores the shop's name as the owner's name, so a name that is one of the
 * shop's names is not a real one («هلا lmi», Ali 29 Nov).
 */
export function ownerNameGuess(displayName: string | null | undefined, shopNames: readonly (string | null | undefined)[]): string {
    const name = displayName?.trim().replace(/\s+/g, " ") ?? "";
    if (!name) return "";
    return shopNames.some((shop) => shop && plain(shop) === plain(name)) ? "" : name;
}

/** The first word of a name: the welcome says «هلا علي» to «علي حسن». */
export function firstName(name: string): string {
    return name.trim().split(/\s+/)[0] ?? "";
}
