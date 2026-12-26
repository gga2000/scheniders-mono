"use client";

import { pricePerUnit, productSoldBy } from "@scheniders/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { useLanguage } from "@/hooks/use-language";
import { usePhotosOffered } from "@/hooks/use-photos-offered";
import { useProductEditor, type EditorInvalidField } from "@/hooks/use-product-editor";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useStoreLooks } from "@/hooks/use-store-looks";
import { useSupplyRecipeUses } from "@/hooks/use-supply-recipe-uses";
import { useTenant } from "@/hooks/use-tenant";
import { makePhotosPath } from "@/lib/product-photos/links";
import { LOOKS_THAT_DRAW_SIZES } from "@/lib/store-templates/size-looks";
import type { Product } from "@/types/product";
import { useMoreRows } from "./more-options";
import { PART } from "./part-ids";
import { usePhotoChanges } from "./use-photo-changes";
import { useSpecChanges } from "./use-spec-changes";

export interface ProductEditorPageProps {
    product?: Product | null;
    mode: "create" | "edit";
    /** Create mode: start as an internal supply (Supplies tab → Add). */
    defaultIsSupply?: boolean;
    /** A member without products.edit: everything reads, nothing saves. */
    readOnly?: boolean;
}

/**
 * How a save ended. `price`: it waits for an answer about a price under 1,000.
 * `next`: a new product was added and the form is empty again for the one after it.
 */
export type SaveOutcome = "saved" | "refused" | "price" | "next";

export type ProductEditorPageModel = ReturnType<typeof useProductEditorPage>;

/** What a product's page knows and does, the same on a computer and on a phone; each draws it in its own way. */
export function useProductEditorPage({ product, mode, defaultIsSupply = false, readOnly = false }: ProductEditorPageProps) {
    const editor = useProductEditor({ product, mode, defaultIsSupply });
    const { formData, updateField } = editor;
    const { t } = useLanguage();
    // A supply used in recipes cannot be unticked (the database refuses it).
    const checkRecipeUses = mode === "edit" && !!product?.is_supply;
    const { data: recipeUsesCount, isError: recipeUsesFailed } = useSupplyRecipeUses(product?.id, checkRecipeUses);
    // null while the count loads: the toggle stays locked until it is known. If
    // the count cannot be read, the database still refuses a bad untick.
    const recipeUses = checkRecipeUses ? (recipeUsesCount ?? (recipeUsesFailed ? 0 : null)) : 0;
    const productId = mode === "edit" ? product?.id : undefined;

    // The saved product's store page, for «شوف بالمتجر»: only once it is saved,
    // shown and active, or the link would open a missing page.
    const { tenantId } = useAuth();
    const storefrontUrl = useStorefrontUrl(useTenant().data?.slug ?? "", tenantId);
    const hasStorePage = !!product && !product.is_supply && product.is_visible !== false && product.status === "active";
    const storeUrl = hasStorePage && storefrontUrl ? `${storefrontUrl}/products/${encodeURIComponent(product.slug || product.id)}` : undefined;

    // The setup guide's first product: only the fields a first sale needs
    // show (name, photo, price, stock), and the guide follows what is typed.
    const guideStep = useGuideSetup((s) => s.step);
    const setProductDraft = useGuideSetup((s) => s.setProductDraft);
    const guideFollows = guideStep === "product" && !formData.is_supply;
    const guideFocus = guideFollows && mode === "create";
    const { name: draftName, image_url: draftImage, price: draftPrice, stock_quantity: draftStock } = formData;
    useEffect(() => {
        setProductDraft(guideFollows ? { name: draftName, imageUrl: draftImage, price: draftPrice, stock: draftStock } : null);
    }, [guideFollows, draftName, draftImage, draftPrice, draftStock, setProductDraft]);
    useEffect(() => () => setProductDraft(null), [setProductDraft]);

    // One open-state for every folding row. Every store page part starts as its
    // tile: a filled one shows what it holds with «عدّل», an empty one says «أضف»
    // (an empty part left open only repeated "nothing yet" beside its own fields).
    const rows = useMoreRows([]);

    const hasStock = formData.product_type !== "digital" && formData.product_type !== "service";
    const asksSize = useStoreLooks().some((id) => LOOKS_THAT_DRAW_SIZES.has(id));

    // Gallery photos and specs wait for the bar with every other change; they go once the product saved.
    const photos = usePhotoChanges(productId);
    const specs = useSpecChanges(productId);
    const [sendingHeld, setSendingHeld] = useState(false);
    // Closing the tab warns while they wait or are going up, like the editor does for its fields.
    const held = photos.count > 0 || specs.count > 0 || sendingHeld;
    const unsaved = editor.isDirty || photos.count > 0 || specs.count > 0;
    useEffect(() => {
        if (!held) return;
        const warn = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [held]);
    /** True when every held photo and spec went up. */
    const sendHeld = async (createdId?: string) => {
        setSendingHeld(true);
        const photosSent = await photos.apply(createdId, editor.swapMainPhoto);
        const specsSent = await specs.apply(createdId);
        setSendingHeld(false);
        return photosSent && specsSent;
    };
    // A price under 1,000 is asked about once before it saves («35» meant 35,000); «لا، 35 صحيح» keeps that number.
    const [smallPriceOk, setSmallPriceOk] = useState<number | null>(null);
    // Sold by the kilo: the price people read and type is the kilo's (idea 18).
    const soldByUnit = productSoldBy(formData);
    const unitPrice = soldByUnit ? pricePerUnit(formData.price, soldByUnit.step) : formData.price;
    const [priceAsked, setPriceAsked] = useState(false);
    const priceToCheck =
        !formData.is_supply && formData.price > 0 && unitPrice < 1000 && smallPriceOk !== formData.price && (mode === "create" || editor.changedFields.includes("price"));
    /** `next`: a new product is added and the page clears for the one after it (shops add several in a row). */
    const saveAll = async (next = false): Promise<SaveOutcome> => {
        if (priceToCheck) {
            setPriceAsked(true);
            return "price";
        }
        setPriceAsked(false);
        // A new product's photos and specs go under the id the save makes, before its edit page opens.
        if (mode === "create") {
            let heldSent = true;
            const saved = await editor.save({ afterCreate: async (id) => (heldSent = await sendHeld(id)), next });
            if (!saved) return "refused";
            // A held photo or spec that did not go up opens the new product (the toast says what to add again)
            // instead of being cleared away for the next one.
            if (!next || !heldSent) return "saved";
            photos.clear();
            specs.clear();
            // The part the last product used stays open for the next one (shops fill the same specs for each perfume).
            const parts = Object.values(PART) as string[];
            rows.openRows.forEach((id) => !parts.includes(id) && rows.close(id));
            return "next";
        }
        return (await editor.save()) && (await sendHeld()) ? "saved" : "refused";
    };

    // Asked for a new product too: the message that it was added offers them (useProductEditor).
    const photosOffered = usePhotosOffered(!readOnly && !guideFocus && !formData.is_supply);
    const router = useRouter();
    /** They are made of the photo as it is saved, so what waits for the bar is saved first. */
    const makeProfessional = async (): Promise<SaveOutcome> => {
        if (!productId) return "refused";
        const outcome = unsaved ? await saveAll() : "saved";
        if (outcome === "saved") router.push(makePhotosPath(productId));
        return outcome;
    };

    // What changed since the last save gets a dot where it sits, and the bar's names lead to it.
    // A new product is all new: dots there would only repeat the bar's list of what it needs.
    const changed = new Set<string>(mode === "edit" ? [...editor.changedFields, ...(specs.count > 0 ? ["specs"] : [])] : []);
    const anyChanged = (...keys: (keyof typeof formData)[]) => keys.some((k) => changed.has(k));
    const discardAll = () => {
        editor.discard();
        photos.clear();
        specs.clear();
    };
    // The name and price say a refused save under their own box.
    const refusedWith = (field: EditorInvalidField) => {
        const r = editor.refusal;
        return r ? ([r, ...(r.also ?? [])].find((x) => x.field === field)?.message ?? null) : null;
    };

    // One switch for «ظاهر بالمتجر» (Ali, 6 Dec): the store shows a product that
    // is active and visible. Drafts are gone; an old one turns active when shown.
    const archived = formData.status === "archived";
    const shownInStore = formData.status === "active" && formData.is_visible;
    const setShownInStore = (on: boolean) => {
        updateField("is_visible", on);
        if (on && formData.status !== "active") updateField("status", "active");
    };

    /** «تنباع بـ», for a thing that can be weighed or measured; the words say why it cannot change now. */
    const sellUnit = formData.product_type === "physical" && !formData.is_supply ? {
        stickersFor: product?.check_by === "sticker" ? productId : undefined,
        lockedReason: formData.variants.length > 0
            ? t("sellUnit.lockedSizes")
            : (product?.reserved_quantity ?? 0) > 0 ? t("sellUnit.lockedReserved") : null,
    } : undefined;

    return {
        editor, mode, product, productId, readOnly, formData, updateField, recipeUses, storeUrl, hasStorePage, guideFocus, rows, hasStock, asksSize,
        photos, specs, sendingHeld, unsaved, saveAll, soldByUnit, priceToCheck, priceAsked, keepSmallPrice: () => setSmallPriceOk(formData.price),
        photosOffered, makeProfessional, changed, anyChanged, discardAll, refusedWith, archived, shownInStore, setShownInStore, sellUnit,
    };
}
