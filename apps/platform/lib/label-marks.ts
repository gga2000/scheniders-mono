import type { Order } from "@/lib/supabase";
import {
    LABEL_MAX_WARNINGS,
    LABEL_RULE_KINDS,
    LABEL_RULES,
    LABEL_TEXT_LIMITS,
    LABEL_WARNING_KEYS,
    type LabelRuleKind,
    type LabelWarningKey,
} from "@/lib/dispatch-label";

/**
 * Label marks that follow the product (Ali, 16 Dec 2026, label board w3 + r1):
 * a parcel prints only the warnings and the rule of what is inside it. A
 * product with nothing set follows the shop's Settings > Label, so a shop that
 * never sets a product prints exactly what it printed before.
 */

/** A product's rule: a kind, "none" for no rule on its parcels, or null to follow the shop. */
export type ProductLabelRule = LabelRuleKind | "none";

/** What one product carries; null = follow the shop. */
export interface ProductLabelMarks {
    warnings: LabelWarningKey[] | null;
    rule: ProductLabelRule | null;
}

/** Product id -> its own marks; products that follow the shop are left out. */
export type ProductMarksBook = Record<string, ProductLabelMarks>;

/** The warnings saved on a product: known keys once each, at most three; null stays "follow the shop". */
export function productLabelWarnings(raw: readonly string[] | null | undefined): LabelWarningKey[] | null {
    if (!Array.isArray(raw)) return null;
    const known = raw.filter((k): k is LabelWarningKey => (LABEL_WARNING_KEYS as readonly string[]).includes(k));
    return [...new Set(known)].slice(0, LABEL_MAX_WARNINGS);
}

/** The rule saved on a product; anything unknown follows the shop. */
export function productLabelRule(raw: string | null | undefined): ProductLabelRule | null {
    if (raw === "none") return "none";
    return (LABEL_RULE_KINDS as readonly string[]).includes(raw ?? "") ? (raw as LabelRuleKind) : null;
}

/** Strictest first: in a mixed parcel the strictest rule prints. */
const RULE_STRICTNESS: Record<LabelRuleKind, number> = { noopen: 5, pay: 4, own: 3, check: 2, tryon: 1 };

/** How the second line names a product under a stricter rule, as «التيشيرت: يُسمح بقياسه قدام المندوب». */
const OTHER_RULE_LINE: Partial<Record<LabelRuleKind, string>> = {
    tryon: "يُسمح بقياسه قدام المندوب",
    check: "يُسمح بفحصه قبل الدفع",
    pay: "الدفع قبل فتحه",
};

interface ShopMarks {
    warnings: readonly LabelWarningKey[];
    ownWarning: string;
    rule: { kind: LabelRuleKind; text: string; subtext: string } | null;
}

interface MarkLine {
    name: string;
    product_id?: string | null;
}

/**
 * The warnings and the rule one parcel prints. Each line counts with its
 * product's marks, or the shop's when the product has none. Warnings keep the
 * shop's order, then the list's, at most three. The strictest rule wins; when
 * another product inside has a milder rule of its own, the second line names it.
 */
export function parcelMarks(items: readonly MarkLine[] | null | undefined, book: ProductMarksBook | undefined, shop: ShopMarks): Pick<ShopMarks, "warnings" | "rule"> {
    const lines = items ?? [];
    const own = (line: MarkLine) => (line.product_id ? book?.[line.product_id] : undefined);
    if (!book || !lines.some((line) => own(line))) return { warnings: shop.warnings, rule: shop.rule };

    const picked = new Set<LabelWarningKey>();
    for (const line of lines) for (const key of own(line)?.warnings ?? shop.warnings) picked.add(key);
    // A product can pick «own», but only the shop's Settings hold its words.
    if (!shop.ownWarning.trim()) picked.delete("own");
    const order = [...shop.warnings, ...LABEL_WARNING_KEYS];
    const warnings = order.filter((key, i) => picked.has(key) && order.indexOf(key) === i).slice(0, LABEL_MAX_WARNINGS);

    const usable = (kind: ProductLabelRule): kind is LabelRuleKind => kind !== "none" && (kind !== "own" || shop.rule?.kind === "own");
    const ruled = lines
        .map((line) => ({ line, kind: own(line)?.rule ?? shop.rule?.kind ?? ("none" as const) }))
        .filter((entry): entry is { line: MarkLine; kind: LabelRuleKind } => usable(entry.kind));
    if (ruled.length === 0) return { warnings, rule: null };

    const top = ruled.reduce((best, entry) => (RULE_STRICTNESS[entry.kind] > RULE_STRICTNESS[best.kind] ? entry : best)).kind;
    const fromShop = shop.rule?.kind === top;
    const text = fromShop && shop.rule ? shop.rule.text : LABEL_RULES[top].text;
    const milder = ruled.find((entry) => entry.kind !== top && OTHER_RULE_LINE[entry.kind]);
    const subtext = milder
        ? `${milder.line.name}: ${OTHER_RULE_LINE[milder.kind]}`.slice(0, LABEL_TEXT_LIMITS.noOpenSubtext)
        : fromShop && shop.rule
          ? shop.rule.subtext
          : LABEL_RULES[top].subtext;
    return { warnings, rule: { kind: top, text, subtext } };
}

/** The lines a parcel's marks are worked out from: the product name (without its size) and id. */
export function markLines(order: Order): MarkLine[] {
    return (order.items ?? []).map((item) => ({ name: item.name, product_id: item.product_id ?? null }));
}
