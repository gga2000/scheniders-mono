"use client";

import { partsForCategory, pieceSizeNamed, richTextToPlain, showsForCategory, withBuiltIns, type PagePart, type PartValue } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { usePageParts } from "@/hooks/use-page-parts";
import { useAttributeDefsQuery } from "@/hooks/use-product-attributes-query";
import { formSize, type useProductEditor } from "@/hooks/use-product-editor";
import { useStoreLooks } from "@/hooks/use-store-looks";
import { LOOK_DETAIL_KEYS, missingLookDetails } from "@/lib/store-templates/size-looks";
import { formatCount } from "@/lib/utils";
import { partName } from "../page-parts/part-meta";
import { usePartActions } from "../page-parts/use-part-actions";
import { useScopeCategories } from "../page-parts/use-scope-categories";
import { customPartMeta, customPartPreview, isEmptyValue } from "./custom-part-fields";
import { PART } from "./part-ids";
import { attributeLabel } from "./product-attributes-section";
import type { SpecChanges } from "./use-spec-changes";

const BUILT_IN_ROW: Record<string, string> = { description: PART.description, cards: PART.cards, specs: PART.specs, choices: PART.sizes };
/** A part's row id: the built-ins keep theirs, the owner's own parts go by their id. */
export const rowOf = (p: PagePart) => BUILT_IN_ROW[p.kind] ?? `part-${p.id}`;

/** Text the shopper reads, on one line and without the editor's tags. */
export function plainText(html: string): string {
    return richTextToPlain(html).replace(/\s+/g, " ").trim();
}

/** One part of the product's store page: what it is called and what it holds today. */
export interface StorePart {
    /** Its row id on the page. */
    id: string;
    title: string;
    /** The shop's own list entry; null for the size, which only some looks ask for. */
    part: PagePart | null;
    /** A quiet count beside the title: cards, specs set, sizes. */
    meta: string | null;
    /** What it holds, as the merchant typed it. */
    says: string | null;
    chips?: string[];
    photos?: string[];
    /** Said when there is nothing to show of it. */
    quiet: string;
    filled: boolean;
    /** Changed and not saved yet. */
    edited: boolean;
    /** What its button says instead of «ضيف» or «عدّل». */
    act?: string;
}

interface StorePartsInput {
    editor: ReturnType<typeof useProductEditor>;
    /** Specs held until «احفظ», a new product's too. */
    specs: SpecChanges;
    /** Fields changed and not saved yet. */
    changed?: ReadonlySet<string>;
    /** The shop's look draws its products to scale: the size gets a part of its own, beside the specs. */
    asksSize?: boolean;
}

/**
 * The parts of this product's store page, in the shop's own order and names
 * (Ali 12 Dec: one list, each part picks its categories): this product gets
 * the parts for its category. A supply has no store page, only its description.
 */
export function useStoreParts({ editor, specs, changed, asksSize = false }: StorePartsInput) {
    const { t, language } = useLanguage();
    const { formData: f, updateField } = editor;
    const supply = f.is_supply;
    const physical = f.product_type === "physical" && !supply;

    const { data: defs } = useAttributeDefsQuery();
    const looks = useStoreLooks();
    const { parts: shopParts } = usePageParts();
    const { categories, counts } = useScopeCategories();
    const actions = usePartActions(shopParts, categories);
    const category = categories.find((c) => c.id === f.category_id) ?? null;
    const options = f.variant_options.filter((o) => o.name.trim() && o.values.length > 0);

    const list = shopParts ?? withBuiltIns([]);
    const onPage = partsForCategory(list, f.category_id).filter((p) => p.kind !== "choices" || physical);
    // A product already sold in sizes keeps its sizes part: a shopper picks one to order.
    const sizesPart = list.find((p) => p.kind === "choices");
    if (physical && options.length > 0 && sizesPart && !onPage.includes(sizesPart)) onPage.push(sizesPart);
    const notHere = list.filter((p) => !onPage.includes(p) && (p.kind !== "choices" || physical));

    const dirty = (...fields: string[]) => fields.some((field) => changed?.has(field));
    const empty = t("productEditor.parts.empty");
    const base = (part: PagePart) => ({ id: rowOf(part), title: partName(part, t), part, act: part.kind === "fixed" ? t("pageParts.view") : undefined });

    const describe = (p: PagePart): StorePart => {
        switch (p.kind) {
            case "description": {
                const text = plainText(f.description);
                return { ...base(p), meta: null, says: text || null, quiet: empty, filled: !!text, edited: dirty("description") };
            }
            case "cards": {
                const cards = f.feature_cards;
                const titles = cards.map((c) => c.title.trim()).filter(Boolean).join(" · ");
                return {
                    ...base(p),
                    meta: cards.length > 0 ? formatCount(cards.length) : null,
                    says: cards.length > 0 ? titles || formatCount(cards.length) : null,
                    photos: cards.map((c) => c.image_url).filter(Boolean).slice(0, 5),
                    quiet: empty,
                    filled: cards.length > 0,
                    edited: dirty("feature_cards"),
                };
            }
            case "specs": {
                // Only the spec fields this product's category gets.
                const fields = (defs ?? []).filter((def) => showsForCategory(def.category_ids, f.category_id));
                const chips = fields.flatMap((def) => {
                    if (def.kind !== "enum") return [];
                    const value = specs.values[def.id];
                    const option = def.options.find((o) => o.value === value);
                    // Named, so «شتوي» reads as the season: a bare value said nothing on its own.
                    return option ? [`${attributeLabel(def.name_i18n, language, def.key)}: ${attributeLabel(option.label_i18n, language, option.value)}`] : [];
                });
                const count = fields.filter((def) => specs.values[def.id] !== undefined).length;
                // The store's look may draw these details, and offers the ones the shop's list lacks.
                const lookDraws = looks.some((look) => look in LOOK_DETAIL_KEYS);
                const noFields = defs && fields.length === 0 && missingLookDetails(looks, defs).length === 0;
                const none = noFields ? t("attributes.value.noTaxonomy") : lookDraws ? t("attributes.look.tile") : empty;
                return {
                    ...base(p),
                    meta: count > 0 ? formatCount(count) : null,
                    says: null,
                    chips: chips.slice(0, 4),
                    quiet: count > 0 ? t("productEditor.parts.specsCount", { n: formatCount(count) }) : none,
                    filled: count > 0,
                    edited: dirty("specs"),
                };
            }
            case "choices":
                return {
                    ...base(p),
                    meta: options.length > 0 ? formatCount(f.variants.length) : null,
                    says: options.length > 0 ? options.map((o) => `${o.name}: ${o.values.join("، ")}`).join(" · ") : null,
                    quiet: t("productEditor.parts.noSizes"),
                    filled: options.length > 0,
                    edited: dirty("variant_options", "variants"),
                };
            default: {
                const value = f.part_values[p.id];
                const says = customPartPreview(p, value, t);
                const count = customPartMeta(p, value);
                return {
                    ...base(p),
                    meta: count ? formatCount(count) : null,
                    says,
                    quiet: empty,
                    filled: !!says,
                    edited: JSON.stringify(value ?? null) !== JSON.stringify(editor.savedPartValues[p.id] ?? null),
                };
            }
        }
    };

    const setPartValue = (id: string, value: PartValue) => {
        const next = { ...f.part_values, [id]: value };
        if (isEmptyValue(value)) delete next[id];
        updateField("part_values", next);
    };

    const parts = (supply ? [list.find((p) => p.kind === "description") ?? withBuiltIns([])[0]] : onPage).map(describe);

    // Not one of the shop's own parts: the look draws the piece from these three numbers, so it sits with the specs.
    if (asksSize && physical) {
        const said = pieceSizeNamed(formSize(f), language);
        parts.splice(parts.findIndex((p) => p.id === PART.specs) + 1, 0, {
            id: PART.size,
            title: t("productEditor.size"),
            part: null,
            meta: null,
            says: said,
            quiet: t("productEditor.size.empty"),
            filled: said !== null,
            edited: dirty("dimensions_width", "dimensions_depth", "dimensions_height"),
        });
    }

    return {
        supply,
        parts,
        options,
        /** Parts of the shop's list this product does not show now. */
        notHere: notHere.map((part) => ({ part, name: partName(part, t) })),
        category,
        categories,
        counts,
        actions,
        setPartValue,
    };
}
