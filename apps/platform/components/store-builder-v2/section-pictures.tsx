"use client";

// =====================================================================
// SectionPictures — the "add section" cards, drawn as this shop
// =====================================================================
// One see-through storefront page lies over the cards and draws each real
// section where the card keeps room for its picture (`data-section-picture-of`),
// in the shop's colours, fonts, photos and language. It takes no clicks, so
// the cards stay cards. Pairs with apps/storefront/components/
// preview-section-pictures.tsx.
//
// Every card holds the library's drawing underneath: it shows until the shop's
// own picture covers it, and stays where there is none (the store did not
// open, or the section draws nothing before it is filled in).
// =====================================================================

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { LocaleCode, PageId, SectionInstance } from "@scheniders/shared";
import { SECTIONS_MANIFEST } from "@/lib/sections-manifest";
import { buildPreviewUrl, originOf } from "@/lib/editor-shell-utils";
import { inStoreLook } from "@/lib/store-look";
import type { StorePreviewSource } from "./setting-customer-view";

/** The page's width: a phone, so sizes taken from the screen's width fit. */
const PAGE_WIDTH = 390;

interface Spot {
    id: string;
    section: SectionInstance;
    page: PageId;
    x: number;
    y: number;
    w: number;
    h: number;
    /** The card's rounded top corners. */
    r: number;
    /** The card is faint (not for this page): what its picture fades into. */
    faint_on?: string;
}

/** The pixel of the screen an edge is painted on. */
const painted = (edge: number): number => {
    const dots = window.devicePixelRatio || 1;
    return Math.round(edge * dots) / dots;
};

/** Where the pictures go: on the very pixels inside each card's own lines, or
 *  a line of the drawing underneath would show beside them. */
function readSpots(root: HTMLElement, page_id: PageId, look_id: string | undefined): Spot[] {
    const at = root.getBoundingClientRect();
    const origin = { left: painted(at.left), top: painted(at.top) };
    return Array.from(root.querySelectorAll<HTMLElement>("[data-section-picture-of]")).flatMap((el) => {
        const type = el.dataset.sectionPictureOf ?? "";
        const entry = SECTIONS_MANIFEST.find((e) => e.type === type);
        const id = el.dataset.pictureId;
        const card = el.parentElement;
        if (!entry || !id || !card) return [];
        const box = el.getBoundingClientRect();
        const cardStyle = getComputedStyle(card);
        const x = painted(box.left) - origin.left;
        const y = painted(box.top) - origin.top;
        const line = parseFloat(getComputedStyle(el).borderBottomWidth) || 0;
        return [
            {
                id,
                section: inStoreLook(
                    { id: `picture-${id}`, type, enabled: true, base: entry.defaultProps as Record<string, unknown> },
                    look_id,
                ),
                page: entry.valid_on.includes(page_id) ? page_id : entry.valid_on[0],
                x,
                y,
                w: painted(box.right) - origin.left - x,
                h: painted(box.bottom) - line - origin.top - y,
                r: Math.max(0, (parseFloat(cardStyle.borderTopLeftRadius) || 0) - 1),
                ...(el.dataset.dim === "true" ? { faint_on: cardStyle.backgroundColor } : {}),
            },
        ];
    });
}

export function SectionPictures({
    source,
    locale,
    page_id,
    look_id,
    watch,
    children,
}: {
    /** Omitted: the cards keep their library drawings. */
    source?: StorePreviewSource;
    locale: LocaleCode;
    /** The page being edited. */
    page_id: PageId;
    /** The look the store wears: a section takes it once added. */
    look_id?: string;
    /** Changes whenever the cards shown do. */
    watch: unknown;
    children: ReactNode;
}): React.ReactElement {
    const root = useRef<HTMLDivElement>(null);
    const frame = useRef<HTMLIFrameElement>(null);
    const [box, setBox] = useState({ w: 0, h: 0 });

    // The page keeps the address it opened with: a renewed pass must not load
    // it again.
    const shop = source ? `${source.storefrontUrl} ${source.slug} ${locale}` : null;
    const visit = (): { shop: string | null; url: string | null } => ({
        shop,
        url: source
            ? `${buildPreviewUrl(source.storefrontUrl, source.slug, "home", "mobile", locale, source.token)}&view=pictures`
            : null,
    });
    const [opened, setOpened] = useState(visit);
    if (opened.shop !== shop) setOpened(visit());
    const { url } = opened;
    const origin = source ? originOf(source.storefrontUrl) : "";
    /** The page says it listens each time it has loaded. */
    const [listening, setListening] = useState<{ url: string } | null>(null);
    const ready = url !== null && listening?.url === url;

    useLayoutEffect(() => {
        const el = root.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const sized = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
        sized.observe(el);
        return () => sized.disconnect();
    }, []);

    useEffect(() => {
        if (!url) return;
        const onMessage = (e: MessageEvent): void => {
            if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
            const data = e.data as { source?: string; type?: string } | null;
            if (data?.source === "schn-preview" && data.type === "pictures_ready") setListening({ url });
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, [url, origin]);

    const scale = box.w > 0 ? box.w / PAGE_WIDTH : 1;
    useEffect(() => {
        const el = root.current;
        if (!ready || !el || box.w === 0) return;
        const items = readSpots(el, page_id, look_id).map((s) => ({
            ...s,
            x: s.x / scale,
            y: s.y / scale,
            w: s.w / scale,
            h: s.h / scale,
            r: s.r / scale,
        }));
        frame.current?.contentWindow?.postMessage({ source: "schn-editor", type: "section_pictures", items }, origin);
    }, [ready, listening, box, scale, page_id, look_id, watch, origin]);

    return (
        <div ref={root} className="relative">
            {children}
            {url && box.w > 0 ? (
                <iframe
                    ref={frame}
                    src={url}
                    title=""
                    aria-hidden="true"
                    tabIndex={-1}
                    data-testid="section-pictures-frame"
                    className="pointer-events-none absolute left-0 top-0 border-0 bg-transparent"
                    style={{
                        width: PAGE_WIDTH,
                        height: box.h / scale,
                        transform: `scale(${scale})`,
                        transformOrigin: "top left",
                        // Unseen until it listens: a store that does not open
                        // answers with a page of its own.
                        opacity: ready ? 1 : 0,
                    }}
                />
            ) : null}
        </div>
    );
}
