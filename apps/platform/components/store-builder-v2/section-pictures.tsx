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
// A section that drew nothing (it needs something this shop lacks) leaves its
// card a plain icon; if the store does not open, all cards keep the library's
// drawings.
// =====================================================================

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LocaleCode, SectionInstance } from "@scheniders/shared";
import { SECTIONS_MANIFEST } from "@/lib/sections-manifest";
import { buildPreviewUrl, originOf } from "@/lib/editor-shell-utils";
import type { StorePreviewSource } from "./setting-customer-view";

/** The page's width: just under the store's first wider layout, so every
 *  section keeps its phone layout. */
const PAGE_WIDTH = 639;
const OPEN_MS = 15_000;

/** "library": the store did not open, so every card keeps its library drawing.
 *  "none": the store opened, and this section has nothing to draw yet. */
export type PictureState = "waiting" | "drawn" | "none" | "library";

const PictureStates = createContext<{ states: Readonly<Record<string, PictureState>>; fallback: boolean }>({
    states: {},
    fallback: true,
});

/** How the card with this picture id should fill its picture spot. */
export function usePictureState(id: string): PictureState {
    const { states, fallback } = useContext(PictureStates);
    return fallback ? "library" : (states[id] ?? "waiting");
}

interface Spot {
    id: string;
    section: SectionInstance;
    x: number;
    y: number;
    w: number;
    h: number;
    /** The card's rounded top corners. */
    r: number;
    dim: boolean;
}

function readSpots(root: HTMLElement): Spot[] {
    const origin = root.getBoundingClientRect();
    return Array.from(root.querySelectorAll<HTMLElement>("[data-section-picture-of]")).flatMap((el) => {
        const type = el.dataset.sectionPictureOf ?? "";
        const entry = SECTIONS_MANIFEST.find((e) => e.type === type);
        const id = el.dataset.pictureId;
        if (!entry || !id) return [];
        const r = el.getBoundingClientRect();
        const card = el.parentElement ? parseFloat(getComputedStyle(el.parentElement).borderTopLeftRadius) : 0;
        return [
            {
                id,
                section: { id: `picture-${id}`, type, enabled: true, base: entry.defaultProps as Record<string, unknown> },
                x: r.left - origin.left,
                y: r.top - origin.top,
                w: r.width,
                h: r.height,
                r: Math.max(0, (card || 0) - 1),
                dim: el.dataset.dim === "true",
            },
        ];
    });
}

export function SectionPictures({
    source,
    locale,
    watch,
    children,
}: {
    /** Omitted: the cards keep their library drawings. */
    source?: StorePreviewSource;
    locale: LocaleCode;
    /** Changes whenever the cards shown do. */
    watch: unknown;
    children: ReactNode;
}): React.ReactElement {
    const root = useRef<HTMLDivElement>(null);
    const frame = useRef<HTMLIFrameElement>(null);
    const [box, setBox] = useState({ w: 0, h: 0 });
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [states, setStates] = useState<Record<string, PictureState>>({});

    const url = useMemo(
        () =>
            source
                ? `${buildPreviewUrl(source.storefrontUrl, source.slug, "home", "mobile", locale, source.token)}&view=pictures`
                : null,
        [source, locale],
    );
    const origin = source ? originOf(source.storefrontUrl) : "";

    useLayoutEffect(() => {
        const el = root.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const sized = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
        sized.observe(el);
        return () => sized.disconnect();
    }, []);

    useEffect(() => {
        if (!url) return;
        setReady(false);
        setFailed(false);
        setStates({});
        const timer = setTimeout(() => setFailed(true), OPEN_MS);
        const onMessage = (e: MessageEvent): void => {
            if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
            const data = e.data as { source?: string; type?: string; id?: string; drawn?: boolean } | null;
            if (data?.source !== "schn-preview") return;
            if (data.type === "pictures_ready") {
                clearTimeout(timer);
                setFailed(false);
                setReady(true);
            }
            const { id } = data;
            if (data.type === "picture_drawn" && id) {
                const next: PictureState = data.drawn ? "drawn" : "none";
                setStates((s) => (s[id] === next ? s : { ...s, [id]: next }));
            }
        };
        window.addEventListener("message", onMessage);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("message", onMessage);
        };
    }, [url, origin]);

    const scale = box.w > 0 ? box.w / PAGE_WIDTH : 1;
    useEffect(() => {
        const el = root.current;
        if (!ready || !el || box.w === 0) return;
        const items = readSpots(el).map((s) => ({
            ...s,
            x: s.x / scale,
            y: s.y / scale,
            w: s.w / scale,
            h: s.h / scale,
            r: s.r / scale,
        }));
        frame.current?.contentWindow?.postMessage({ source: "schn-editor", type: "section_pictures", items }, origin);
    }, [ready, box, scale, watch, origin]);

    const value = useMemo(() => ({ states, fallback: !url || failed }), [states, url, failed]);
    return (
        <PictureStates.Provider value={value}>
            <div ref={root} className="relative">
                {children}
                {url && !failed && box.w > 0 ? (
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
                        }}
                    />
                ) : null}
            </div>
        </PictureStates.Provider>
    );
}
