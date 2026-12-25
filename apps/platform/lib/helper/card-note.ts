import { HISTORY_NOTE_MAX, type HelperCard, type HelperChange } from "@/lib/helper/protocol";
import type { HelperCardState } from "@/store/use-helper-store";

const says = (change: HelperChange) =>
    change.kind === "expense"
        ? `expense ${change.amount} ${change.category} "${change.description}"`
        : `${change.kind} of ${change.name} ${change.from ?? "none"} to ${change.to}`;

const BECAME: Record<HelperCardState["step"], string> = {
    waiting: "not tapped yet, nothing changed",
    skipped: "the person said no, nothing changed",
    done: "tapped, the change is made",
    undone: "tapped, then put back as it was",
    refused: "tapped, but the app refused it and nothing changed",
};

/** What became of an answer's change cards, so the next answer knows it; undefined when it had none. */
export function cardNote(cards: readonly HelperCard[], states: Readonly<Record<string, HelperCardState>>): string | undefined {
    const notes = cards.flatMap((card) => (card.kind === "change" ? [`Card (${says(card.change)}): ${BECAME[states[card.token]?.step ?? "waiting"]}.`] : []));
    return notes.length > 0 ? notes.join(" ").slice(0, HISTORY_NOTE_MAX).trim() : undefined;
}
