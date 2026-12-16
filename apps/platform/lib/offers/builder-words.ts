// The offer as words: each part of the sentence, and the short line an
// offer's card reads. Pure, so the builder and its tests read the same.
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { formatIQD } from "@/lib/utils";
import type { OfferDraft, ProductGroupRow } from "./builder-model";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** How many product names a part lists before «و2 غيرهم». */
const NAMES_SHOWN = 2;

export function scopeWords(d: OfferDraft, t: T, names: ReadonlyMap<string, string>, groups: readonly ProductGroupRow[]): string {
    if (d.scopeKind === "store") return t("ob.scope.store");
    if (d.scopeKind === "group") {
        const g = groups.find((x) => x.id === d.groupId);
        return g ? t("ob.scope.group", { name: g.name }) : t("ob.scope.groupPick");
    }
    const list = d.productIds.map((id) => names.get(id) ?? "…");
    if (list.length === 0) return t("ob.scope.productsPick");
    const shown = list.slice(0, NAMES_SHOWN).join("، ");
    return list.length > NAMES_SHOWN ? t("ob.scope.productsMore", { names: shown, n: list.length - NAMES_SHOWN }) : t("ob.scope.products", { names: shown });
}

/** The condition parts, one per condition set (delivery offers only). */
export function conditionWords(d: OfferDraft, t: T, arabic: boolean): string[] {
    const parts: string[] = [];
    if (d.minSubtotalIqd) parts.push(t("ob.cond.subtotal", { amount: formatIQD(d.minSubtotalIqd) }));
    if (d.minPieces && d.minPieces > 1) parts.push(t("ob.cond.pieces", { n: d.minPieces }));
    if (d.governorates.length > 0) {
        const names = d.governorates.map((c) => {
            const g = IRAQ_GOVERNORATES.find((x) => x.code === c);
            return g ? (arabic ? g.name : g.name_en) : c;
        });
        parts.push(t("ob.cond.govs", { names: names.slice(0, 3).join("، ") + (names.length > 3 ? ` +${names.length - 3}` : "") }));
    }
    return parts;
}

export function rewardWords(d: OfferDraft, t: T): string {
    if (d.rewardKind === "free_delivery") return t("ob.reward.free_delivery");
    if (d.rewardValue === null) return t("ob.reward.pick");
    const v = d.rewardKind === "percent" ? String(d.rewardValue) : formatIQD(d.rewardValue);
    return t(`ob.reward.${d.rewardKind}`, { v });
}

/** A Baghdad day as d/m. */
const dayMonth = (day: string): string => {
    const [, m, dd] = day.split("-");
    return `${Number(dd)}/${Number(m)}`;
};

export function whenWords(d: OfferDraft, t: T): string {
    if (d.startsOn && d.endsOn) return t("ob.when.range", { from: dayMonth(d.startsOn), until: dayMonth(d.endsOn) });
    if (d.startsOn) return t("ob.when.from", { from: dayMonth(d.startsOn) });
    if (d.endsOn) return t("ob.when.until", { until: dayMonth(d.endsOn) });
    return t("ob.when.always");
}

/** The whole offer in one line (a card's title, the saved name). */
export function offerLine(d: OfferDraft, t: T, names: ReadonlyMap<string, string>, groups: readonly ProductGroupRow[], arabic: boolean): string {
    const cond = conditionWords(d, t, arabic);
    return [rewardWords(d, t), "·", scopeWords(d, t, names, groups), ...(cond.length ? ["·", cond.join("، ")] : [])].join(" ");
}
