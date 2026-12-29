import { normalizeArabic } from "@scheniders/shared";
import type { Mood } from "@/lib/helper/bimo/moods";
import { isBigPriceMove, type HelperCard } from "@/lib/helper/protocol";
import type { HelperCardState, HelperLine } from "@/store/use-helper-store";

/** Numbers this much better than the period before make him proud. */
const PROUD_FROM = 1.1;

/** Written the way normalizeArabic writes them: without marks, and with one form for each letter. */
const HELLO = new Set(["هلا", "هلاو", "هلو", "سلام", "السلام", "مرحبا", "مرحبه", "صباح", "مساء", "سڵاو", "hi", "hello", "hey"]);
const THANKS = new Set(["شكرا", "مشكور", "مشكوره", "ممنون", "ممنونك", "سوپاس", "thanks", "thank", "thx"]);
/** Longer than this it is about something, and a word of thanks in it may be part of that. */
const JUST_THANKS = 4;

function greets(question: HelperLine | undefined): Mood | null {
    const words = normalizeArabic(question?.text ?? "").split(/\P{L}+/u).filter(Boolean);
    if (words.length <= JUST_THANKS && words.some((word) => THANKS.has(word))) return "love";
    return HELLO.has(words[0]) ? "wave" : null;
}

function isMuchBetter(card: HelperCard): boolean {
    if (card.kind !== "numbers") return false;
    const { now, then } = card;
    return then.orders > 0 && now.orders >= then.orders * PROUD_FROM && (now.revenue ?? 0) >= (then.revenue ?? 0);
}

/** What Bimo's face shows for where the conversation is, and for what became of the changes he prepared. */
export function moodOf(lines: readonly HelperLine[], listening: boolean, cardStates: Readonly<Record<string, HelperCardState>>): Mood {
    const last = lines.at(-1);
    const answer = last?.from === "helper" ? last : null;
    if (answer?.writing) {
        if (answer.doing) return answer.doing;
        return answer.text.trim() || answer.cards.length > 0 ? "read" : (greets(lines.at(-2)) ?? "think");
    }
    if (listening) return "listen";
    if (answer?.error || answer?.nothing) return "sorry";
    // Not known: the person stopped him half way, and that is nothing to be glad about.
    if (answer?.nothing === undefined) return "idle";

    const changes = answer.cards.filter((card) => card.kind === "change");
    if (changes.length === 0) return answer.cards.some(isMuchBetter) ? "proud" : "done";
    // A change is no win while it only waits: he is glad once the person tapped and it is made.
    const latest = Object.keys(cardStates).findLast((token) => changes.some((card) => card.token === token));
    const became = latest && cardStates[latest].step;
    if (became === "done") return "made";
    if (became === "refused") return "refused";
    const waiting = changes.filter((card) => (cardStates[card.token]?.step ?? "waiting") === "waiting");
    if (waiting.length === 0) return "nod";
    return waiting.some((card) => isBigPriceMove(card.change)) ? "wary" : "wait";
}
