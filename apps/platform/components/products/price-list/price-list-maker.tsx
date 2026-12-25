"use client";

import { useCallback, useDeferredValue, useMemo, useState } from "react";
import {
    baghdadDate,
    isLocaleCode,
    priceListPath,
    priceListPictures,
    shopIdentityFromRow,
    type LiveOffers,
    type LocaleCode,
    type PriceListKind,
} from "@scheniders/shared";
import { PRICE_LIST_CSS, priceListDay, priceListString, type PriceListSheet } from "@scheniders/sections/price-list";
import { PRICE_LIST_FONTS } from "@scheniders/sections/price-list/fonts";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { toast } from "@/hooks/use-toast";
import { downloadBlob } from "@/lib/download-blob";
import type { TenantRow } from "@/lib/frame-reads";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { PERMISSIONS } from "@/lib/permissions";
import { draftItems, type MyPriceLists, type PriceListDraft } from "@/lib/price-list";
import { makePriceListPictures } from "@/lib/price-list-pictures";
import { qrSvg } from "@/lib/print-codes";
import type { Product } from "@/lib/supabase";
import { ListActions } from "./list-actions";
import { ListCard } from "./list-card";
import { ListNumbers } from "./list-numbers";
import { LookPicker } from "./look-picker";
import { NewLinkButton } from "./new-link-button";
import { PreviewStage } from "./preview-stage";
import { PriceListHeader } from "./price-list-header";
import { SaveNote } from "./save-note";
import { useListedProducts } from "./use-listed-products";
import { usePriceListDrafts } from "./use-price-list-drafts";

/** Stands in the preview's code until the list has a link of its own. */
const NO_CODE = "000000000000";

interface PriceListMakerProps {
    lists: MyPriceLists;
    products: readonly Product[];
    sold: ReadonlyMap<string, number>;
    live: LiveOffers;
    tenant: TenantRow;
}

/** «قائمة الأسعار»: tick, order and price on the left; what people get on the right. */
export function PriceListMaker({ lists, products, sold, live, tenant }: PriceListMakerProps) {
    const { t, language } = useLanguage();
    const canEdit = usePermission().can(PERMISSIONS.EDIT_PRODUCTS);
    const storeUrl = useStorefrontUrl(tenant.slug, tenant.id);
    const storeLocale: LocaleCode = tenant.store_locale && isLocaleCode(tenant.store_locale) ? tenant.store_locale : "ar";
    const [kind, setKind] = useState<PriceListKind>("retail");
    const { drafts, change, save, flush, state } = usePriceListDrafts(lists, products, sold);
    const listed = useListedProducts(products, live, storeLocale, language);
    const draft = drafts[kind];
    const saved = lists[kind];

    const changeDraft = useCallback((next: (draft: PriceListDraft) => PriceListDraft) => change(kind, next), [change, kind]);

    const shopName = shopIdentityFromRow(tenant);
    const sheet: PriceListSheet = {
        look: draft.look,
        kind,
        locale: storeLocale,
        shop: { name: shopName.name, logo: shopName.logoUrl },
        day: priceListDay(new Date(), storeLocale),
        entries: useMemo(() => draftItems(kind, draft).flatMap((item) => listed.get(item.product_id)?.entry(item) ?? []), [kind, draft, listed]),
        fontClass: PRICE_LIST_FONTS[draft.look],
    };
    // Typing stays quick on a long list: the drawings catch up behind it.
    const shownEntries = useDeferredValue(sheet.entries);
    const shownSheet = { ...sheet, entries: shownEntries };
    const pictures = priceListPictures(sheet.entries);
    const linkOf = (code: string) => `${storeUrl}${priceListPath(code)}`;
    const qrOf = (code: string) => qrSvg(linkOf(code));

    /** The list's link; a list that never had one is saved for it now. */
    const getCode = async (): Promise<string> => {
        if (!saved) return save(kind);
        flush();
        return saved.link_code;
    };
    const say = (key: string) => (error: unknown) => {
        console.error("[price-list]", error);
        toast.error(t(key));
    };
    const drawPictures = async (pages: typeof pictures, type: "image/jpeg" | "image/png") =>
        makePriceListPictures({ sheet, pages, qr: qrOf(await getCode()), type });

    // The clipboard takes a promise, so the press still counts when the link or the picture takes a moment.
    const copyLink = () =>
        navigator.clipboard
            .write([new ClipboardItem({ "text/plain": getCode().then((code) => new Blob([linkOf(code)], { type: "text/plain" })) })])
            .then(() => toast.success(t("priceList.linkCopied")), say("priceList.copyFailed"));
    const copyPicture = (page: number) =>
        navigator.clipboard
            .write([new ClipboardItem({ "image/png": drawPictures([pictures[page]], "image/png").then(([blob]) => blob) })])
            .then(() => toast.success(t("priceList.pictureCopied")), say("priceList.pictureFailed"));
    const sendByWhatsApp = () =>
        getCode().then(
            (code) => openWhatsAppChat("", `${priceListString(kind === "wholesale" ? "sendWholesale" : "send", storeLocale, { shop: sheet.shop.name })}\n${linkOf(code)}`, t),
            say("priceList.linkFailed"),
        );
    const download = () =>
        drawPictures(pictures, "image/jpeg").then((blobs) => {
            const day = baghdadDate(Date.now());
            blobs.forEach((blob, i) => downloadBlob(blob, `price-list-${day}${blobs.length > 1 ? `-${i + 1}` : ""}.jpg`));
        }, say("priceList.pictureFailed"));

    return (
        <>
            <style dangerouslySetInnerHTML={{ __html: PRICE_LIST_CSS }} />
            <PriceListHeader note={<SaveNote state={state} onRetry={flush} />}>
                <ListActions
                    pictures={pictures.length}
                    disabled={sheet.entries.length === 0 || (!saved && !canEdit)}
                    onDownload={download}
                    onCopyLink={() => void copyLink()}
                    onWhatsApp={() => void sendByWhatsApp()}
                />
            </PriceListHeader>
            <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(440px,5fr)_9fr]">
                <ListCard key={kind} kind={kind} onKind={setKind} draft={draft} products={listed} canEdit={canEdit} onChange={changeDraft} />
                <section
                    aria-label={t("priceList.phone")}
                    className="sticky top-4 flex h-[calc(100dvh-228px)] min-h-[560px] flex-col gap-5 rounded-[22px] border border-[var(--card-border)] bg-[#ebe3d4] p-5 dark:bg-[#26221d]"
                >
                    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
                        <LookPicker sheet={shownSheet} canEdit={canEdit} onPick={(look) => changeDraft((current) => ({ ...current, look }))} />
                        <div className="flex items-center gap-2">
                            {kind === "wholesale" && saved && canEdit && <NewLinkButton />}
                            {saved && saved.opens_week > 0 && <ListNumbers opens={saved.opens_week} orders={kind === "retail" ? saved.orders_week : null} />}
                        </div>
                    </div>
                    <PreviewStage sheet={shownSheet} qr={qrOf(saved?.link_code ?? NO_CODE)} onCopyPicture={(page) => void copyPicture(page)} />
                </section>
            </div>
        </>
    );
}
