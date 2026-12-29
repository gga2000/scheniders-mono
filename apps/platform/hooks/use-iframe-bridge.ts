"use client";

// =====================================================================
// useIframeBridge — platform side of the Schneiders preview bridge
// =====================================================================
// Pairs with `apps/storefront/components/schneiders-preview-bridge.tsx`
// (the storefront iframe). Handles inbound `schn-preview` postMessage
// events (ready / scroll / hover / click / pong / rect_update) and
// exposes a typed API for the editor to send `schn-editor` messages
// back into the iframe (scroll_to_section, request_rect, ping).
//
// SECURITY NOTE
// -------------
// Both directions are pinned to the origin of the preview the editor loaded
// (`trustedOrigin`): outbound `postMessage` targets it, and inbound messages
// from any other origin are dropped. This stops any other page or frame from
// impersonating the storefront preview.
// =====================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type {
    BrandKit,
    GlobalSections,
    LocaleCode,
    PageConfig,
    PageId,
    PageMeta,
    RuntimeContext,
    SectionInstance,
} from "@scheniders/shared";

/**
 * Page config as streamed to the preview iframe. Identical to `PageConfig`
 * except `page_id` also accepts a custom-page slug (custom pages have a
 * non-enum identity; the live renderer treats `page_id` as an opaque string,
 * and page-conditioned variants simply match no custom slug). `PageConfig` is
 * assignable to this, so system-page pushes are unaffected.
 */
export type PreviewPageConfig = {
    page_id: PageId | (string & {});
    sections: SectionInstance[];
    meta?: PageMeta;
};

/* ─────────────────────────────────────────────────────────────────── */
/* Trusted storefront origin                                            */
/* ─────────────────────────────────────────────────────────────────── */

// The preview iframe is served from the tenant's own storefront origin
// (its custom domain or subdomain), which differs per store. The caller
// passes that origin, derived from the iframe's own src, so the bridge
// trusts exactly the page it loaded and nothing else.

/* ─────────────────────────────────────────────────────────────────── */
/* Types                                                                */
/* ─────────────────────────────────────────────────────────────────── */

export interface PreviewRect {
    top: number;
    left: number;
    width: number;
    height: number;
}

export interface BridgeClickEvent {
    section_id: string;
    section_type: string;
    rect: PreviewRect;
    /** The section is still empty: the canvas only keeps its place. */
    unfilled: boolean;
}

/** A line of text the merchant tapped in the preview, to type on it there. */
export interface BridgeTextTapEvent {
    section_id: string;
    field_path: string;
    /** False when the words cannot be typed over where they stand. */
    typable: boolean;
}

/** Words typed on the page itself: what the line holds now, in every language
 *  changed since it was opened. */
export interface BridgeInlineEditEvent {
    section_id: string;
    field_path: string;
    values: Partial<Record<LocaleCode, string>>;
}

/** The answer to a tapped line: its texts, for the preview to open it. Pairs
 *  with `InlineEditOpen` in apps/storefront/lib/inline-text-edit.ts. */
export interface InlineEditOpen {
    section_id: string;
    field_path: string;
    locale: LocaleCode;
    locales: LocaleCode[];
    values: Partial<Record<LocaleCode, string>>;
    labels: { done: string; undo: string };
    /** How small the page is drawn here (1 = its own size). */
    scale: number;
}

/** A right-click on a section, in iframe-local viewport coords. */
export interface BridgeContextMenuEvent {
    section_id: string;
    x: number;
    y: number;
}

/** A section's bounding rect, as reported by `all_rects` (document order). */
export interface BridgeSectionRect {
    section_id: string;
    rect: PreviewRect;
}

export interface BridgeState {
    ready: boolean;
    scroll_y: number;
    hovered_section_id: string | null;
    hovered_rect: PreviewRect | null;
    /** Latest rect for the selected section, refreshed via `request_rect`. */
    rect_updates: Record<string, PreviewRect | null>;
    /**
     * True between `inline_edit_begin` and `inline_edit_end`. The editor
     * pauses config-push while this is set so a re-render doesn't reset the
     * caret in the iframe's contenteditable.
     */
    inline_editing: boolean;
    /** Words typed on the page that have not come over yet. */
    unsent_words: boolean;
    /**
     * Every section's rect in document order, refreshed via `request_all_rects`.
     * Drives the insert-`+` gap buttons and spacing-drag handles.
     */
    all_rects: BridgeSectionRect[];
}

/**
 * Outbound (`schn-editor` → iframe) message contract. The bridge fires
 * these as fire-and-forget — there is no pong / acknowledgement for the
 * live-render messages, only for `ping`.
 */
export type EditorOutboundMessage =
    | { source: "schn-editor"; type: "scroll_to_section"; section_id: string }
    | { source: "schn-editor"; type: "request_rect"; section_id: string }
    | { source: "schn-editor"; type: "ping" }
    | {
          source: "schn-editor";
          type: "page_config_update";
          payload: PreviewPageConfig;
      }
    | { source: "schn-editor"; type: "runtime_update"; payload: RuntimeContext }
    | { source: "schn-editor"; type: "brand_kit_update"; payload: BrandKit }
    | { source: "schn-editor"; type: "globals_update"; payload: GlobalSections }
    | {
          source: "schn-editor";
          type: "set_selected_section";
          section_id: string | null;
      }
    | ({ source: "schn-editor"; type: "inline_edit_open" } & InlineEditOpen)
    | { source: "schn-editor"; type: "request_all_rects" };

export interface UseIframeBridgeReturn {
    state: BridgeState;
    /** Send a `scroll_to_section` message to the preview. */
    scrollToSection: (section_id: string) => void;
    /** Ask the preview for the current bounding rect of a section. */
    requestRect: (section_id: string) => void;
    /** Sends `ping`. Resolves when pong returns (or rejects after 2s). */
    ping: () => Promise<void>;
    /** Subscribe to clicks coming from the preview. Returns an unsubscribe fn. */
    onSectionClicked: (cb: (e: BridgeClickEvent) => void) => () => void;
    /** Tell the preview which section is selected (drives inline-edit). */
    setSelectedSection: (section_id: string | null) => void;
    /** Subscribe to taps on a line of text. Returns an unsubscribe fn. */
    onTextTapped: (cb: (e: BridgeTextTapEvent) => void) => () => void;
    /** Let the merchant type on the line they tapped. */
    openInlineEdit: (line: InlineEditOpen) => void;
    /** Subscribe to committed inline text edits. Returns an unsubscribe fn. */
    onInlineEditCommit: (
        cb: (e: BridgeInlineEditEvent) => void,
    ) => () => void;
    /** Subscribe to the end of typing on a line; `reverted` = Escape, which
     *  takes back what was committed since it was opened. */
    onInlineEditEnd: (cb: (e: { reverted: boolean }) => void) => () => void;
    /** Ask the preview for every section's rect (gap + spacing handles). */
    requestAllRects: () => void;
    /** Subscribe to section right-clicks. Returns an unsubscribe fn. */
    onContextMenu: (
        cb: (e: BridgeContextMenuEvent) => void,
    ) => () => void;
    /**
     * Fire-and-forget post of a full page config to the iframe. The
     * iframe-side `SchneidersPreviewLiveRenderer` swaps its state in
     * response, causing an in-place re-render with no reload.
     */
    postPageConfigUpdate: (page: PreviewPageConfig) => void;
    /** Fire-and-forget runtime (locale / breakpoint / page_id) update. */
    postRuntimeUpdate: (runtime: RuntimeContext) => void;
    /** Fire-and-forget brand kit update: the preview re-themes in place. */
    postBrandKitUpdate: (kit: BrandKit) => void;
    /** Fire-and-forget site-wide sections (promo bar, header, footer). */
    postGlobalsUpdate: (globals: GlobalSections) => void;
    /**
     * Open another page of the store in the frame, so its server data
     * (products, category, etc.) is read anew. Works whatever the frame shows
     * now, a page that failed to load included; `ready` is false until the
     * new page says so.
     */
    openPage: (next_url: string) => void;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers                                                              */
/* ─────────────────────────────────────────────────────────────────── */

interface RectLike {
    x?: number;
    y?: number;
    top?: number;
    left?: number;
    width?: number;
    height?: number;
}

function toPreviewRect(r: RectLike | null | undefined): PreviewRect | null {
    if (!r) return null;
    const top = typeof r.top === "number" ? r.top : (r.y ?? 0);
    const left = typeof r.left === "number" ? r.left : (r.x ?? 0);
    const width = r.width ?? 0;
    const height = r.height ?? 0;
    return { top, left, width, height };
}

const PING_TIMEOUT_MS = 2_000;

/* ─────────────────────────────────────────────────────────────────── */
/* Hook                                                                 */
/* ─────────────────────────────────────────────────────────────────── */

function sameRect(a: PreviewRect | null, b: PreviewRect | null): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

function sameRectList(a: readonly BridgeSectionRect[], b: readonly BridgeSectionRect[]): boolean {
    if (a.length !== b.length) return false;
    return a.every((r, i) => r.section_id === b[i].section_id && sameRect(r.rect, b[i].rect));
}

/** What is known of a page that has not said anything yet. */
const UNHEARD: BridgeState = {
    ready: false,
    scroll_y: 0,
    hovered_section_id: null,
    hovered_rect: null,
    rect_updates: {},
    inline_editing: false,
    unsent_words: false,
    all_rects: [],
};

/**
 * `frame` names the frame on screen, null while there is none. Another name is
 * another iframe, which knows nothing of what the one before was told: `ready`
 * starts at false again, and the editor sends it everything.
 */
export function useIframeBridge(
    iframeRef: RefObject<HTMLIFrameElement | null>,
    trustedOrigin: string,
    frame: string | null,
): UseIframeBridgeReturn {
    // Read through a ref so a late-resolving custom domain retargets the
    // bridge without tearing down the message listener.
    const origin_ref = useRef(trustedOrigin);
    useEffect(() => {
        origin_ref.current = trustedOrigin;
    }, [trustedOrigin]);

    const [state, setState] = useState<BridgeState>(UNHEARD);
    const [heard_frame, setHeardFrame] = useState(frame);
    if (heard_frame !== frame) {
        setHeardFrame(frame);
        setState(UNHEARD);
    }

    // Click subscribers — stored in a ref so subscribe/unsubscribe doesn't
    // tear down the message listener.
    const click_subs_ref = useRef<Set<(e: BridgeClickEvent) => void>>(new Set());
    // Section right-click subscribers.
    const context_menu_subs_ref = useRef<
        Set<(e: BridgeContextMenuEvent) => void>
    >(new Set());
    // Inline-edit commit subscribers.
    const inline_edit_subs_ref = useRef<
        Set<(e: BridgeInlineEditEvent) => void>
    >(new Set());
    // Subscribers to the end of typing on a line.
    const inline_end_subs_ref = useRef<Set<(e: { reverted: boolean }) => void>>(new Set());
    // Tapped lines of text.
    const text_tap_subs_ref = useRef<Set<(e: BridgeTextTapEvent) => void>>(new Set());
    // Pending ping resolvers — resolved on the next `pong` from the iframe.
    const pong_subs_ref = useRef<Set<() => void>>(new Set());

    /* ── postMessage helpers ─────────────────────────────────────── */

    const post = useCallback(
        (msg: unknown): void => {
            const win = iframeRef.current?.contentWindow;
            if (!win) return;
            try {
                win.postMessage(msg, origin_ref.current);
            } catch {
                /* cross-origin send is best-effort */
            }
        },
        [iframeRef],
    );

    const scrollToSection = useCallback(
        (section_id: string): void => {
            post({
                source: "schn-editor",
                type: "scroll_to_section",
                section_id,
            });
        },
        [post],
    );

    const requestRect = useCallback(
        (section_id: string): void => {
            post({
                source: "schn-editor",
                type: "request_rect",
                section_id,
            });
        },
        [post],
    );

    const ping = useCallback((): Promise<void> => {
        return new Promise<void>((resolve, reject) => {
            const subs = pong_subs_ref.current;
            let settled = false;
            const onPong = (): void => {
                if (settled) return;
                settled = true;
                subs.delete(onPong);
                clearTimeout(t);
                resolve();
            };
            subs.add(onPong);
            const t = setTimeout(() => {
                if (settled) return;
                settled = true;
                subs.delete(onPong);
                reject(new Error("preview bridge ping timed out"));
            }, PING_TIMEOUT_MS);
            post({ source: "schn-editor", type: "ping" });
        });
    }, [post]);

    const onSectionClicked = useCallback(
        (cb: (e: BridgeClickEvent) => void): (() => void) => {
            click_subs_ref.current.add(cb);
            return () => {
                click_subs_ref.current.delete(cb);
            };
        },
        [],
    );

    const setSelectedSection = useCallback(
        (section_id: string | null): void => {
            post({
                source: "schn-editor",
                type: "set_selected_section",
                section_id,
            });
        },
        [post],
    );

    const requestAllRects = useCallback((): void => {
        post({ source: "schn-editor", type: "request_all_rects" });
    }, [post]);

    const onContextMenu = useCallback(
        (cb: (e: BridgeContextMenuEvent) => void): (() => void) => {
            context_menu_subs_ref.current.add(cb);
            return () => {
                context_menu_subs_ref.current.delete(cb);
            };
        },
        [],
    );

    const onTextTapped = useCallback(
        (cb: (e: BridgeTextTapEvent) => void): (() => void) => {
            text_tap_subs_ref.current.add(cb);
            return () => {
                text_tap_subs_ref.current.delete(cb);
            };
        },
        [],
    );

    const openInlineEdit = useCallback(
        (line: InlineEditOpen): void => {
            post({ source: "schn-editor", type: "inline_edit_open", ...line });
        },
        [post],
    );

    const onInlineEditCommit = useCallback(
        (cb: (e: BridgeInlineEditEvent) => void): (() => void) => {
            inline_edit_subs_ref.current.add(cb);
            return () => {
                inline_edit_subs_ref.current.delete(cb);
            };
        },
        [],
    );

    const onInlineEditEnd = useCallback(
        (cb: (e: { reverted: boolean }) => void): (() => void) => {
            inline_end_subs_ref.current.add(cb);
            return () => {
                inline_end_subs_ref.current.delete(cb);
            };
        },
        [],
    );

    const postPageConfigUpdate = useCallback(
        (page: PreviewPageConfig): void => {
            post({
                source: "schn-editor",
                type: "page_config_update",
                payload: page,
            });
        },
        [post],
    );

    const postRuntimeUpdate = useCallback(
        (runtime: RuntimeContext): void => {
            post({
                source: "schn-editor",
                type: "runtime_update",
                payload: runtime,
            });
        },
        [post],
    );

    const postBrandKitUpdate = useCallback(
        (kit: BrandKit): void => {
            post({ source: "schn-editor", type: "brand_kit_update", payload: kit });
        },
        [post],
    );

    const postGlobalsUpdate = useCallback(
        (globals: GlobalSections): void => {
            post({ source: "schn-editor", type: "globals_update", payload: globals });
        },
        [post],
    );

    const openPage = useCallback(
        (next_url: string): void => {
            // `replace`, so the browser's Back leaves the editor instead of
            // walking back through the pages looked at.
            iframeRef.current?.contentWindow?.location.replace(next_url);
            setState(UNHEARD);
        },
        [iframeRef],
    );

    /* ── Inbound listener ────────────────────────────────────────── */

    useEffect(() => {
        if (typeof window === "undefined") return;

        function onMessage(e: MessageEvent): void {
            // Only trust the storefront preview, and only this one: the editor
            // opens other pages of the store (a setting's customer view, the
            // section pictures) that speak the same way.
            if (e.origin !== origin_ref.current || e.source !== iframeRef.current?.contentWindow) return;
            const data = e.data as { source?: string; type?: string } | null;
            if (!data || data.source !== "schn-preview") return;
            switch (data.type) {
                case "ready": {
                    // A page just loaded: nothing is being typed on it, however
                    // the one before it was left.
                    setState((s) => ({ ...s, ready: true, inline_editing: false, unsent_words: false }));
                    break;
                }
                case "scrolled": {
                    const y = (data as { y?: number }).y ?? 0;
                    setState((s) => (s.scroll_y === y ? s : { ...s, scroll_y: y }));
                    break;
                }
                case "section_hovered": {
                    const d = data as {
                        section_id: string;
                        rect: RectLike;
                    };
                    setState((s) => ({
                        ...s,
                        hovered_section_id: d.section_id,
                        hovered_rect: toPreviewRect(d.rect),
                    }));
                    break;
                }
                case "section_unhovered": {
                    setState((s) => ({
                        ...s,
                        hovered_section_id: null,
                        hovered_rect: null,
                    }));
                    break;
                }
                case "section_clicked": {
                    const d = data as {
                        section_id: string;
                        section_type: string;
                        rect: RectLike;
                        unfilled?: boolean;
                    };
                    const evt: BridgeClickEvent = {
                        section_id: d.section_id,
                        section_type: d.section_type,
                        rect: toPreviewRect(d.rect) ?? {
                            top: 0,
                            left: 0,
                            width: 0,
                            height: 0,
                        },
                        unfilled: d.unfilled === true,
                    };
                    for (const cb of click_subs_ref.current) cb(evt);
                    // Mirror the clicked rect into rect_updates so the
                    // overlay can render immediately without a roundtrip.
                    setState((s) => ({
                        ...s,
                        rect_updates: {
                            ...s.rect_updates,
                            [d.section_id]: evt.rect,
                        },
                    }));
                    break;
                }
                case "rect_update": {
                    const d = data as {
                        section_id: string;
                        rect: RectLike | null;
                    };
                    const next = toPreviewRect(d.rect);
                    // Same rect again (the iframe re-reports while it scrolls
                    // or animates): keep the state object, so nothing that
                    // depends on it re-renders.
                    setState((s) =>
                        sameRect(s.rect_updates[d.section_id] ?? null, next)
                        && d.section_id in s.rect_updates
                            ? s
                            : {
                                  ...s,
                                  rect_updates: {
                                      ...s.rect_updates,
                                      [d.section_id]: next,
                                  },
                              },
                    );
                    break;
                }
                case "inline_edit_begin": {
                    setState((s) => ({ ...s, inline_editing: true }));
                    break;
                }
                case "text_tapped": {
                    const d = data as unknown as BridgeTextTapEvent;
                    for (const cb of text_tap_subs_ref.current) {
                        cb({ section_id: d.section_id, field_path: d.field_path, typable: d.typable !== false });
                    }
                    break;
                }
                case "inline_edit_typing": {
                    setState((s) => ({ ...s, unsent_words: true }));
                    break;
                }
                case "inline_edit_commit": {
                    const d = data as unknown as BridgeInlineEditEvent;
                    const evt: BridgeInlineEditEvent = {
                        section_id: d.section_id,
                        field_path: d.field_path,
                        values: d.values,
                    };
                    for (const cb of inline_edit_subs_ref.current) cb(evt);
                    setState((s) => ({ ...s, unsent_words: false }));
                    break;
                }
                case "inline_edit_end": {
                    const reverted = (data as { reverted?: boolean }).reverted === true;
                    for (const cb of inline_end_subs_ref.current) cb({ reverted });
                    setState((s) => ({ ...s, inline_editing: false, unsent_words: false }));
                    break;
                }
                case "all_rects": {
                    const d = data as {
                        rects?: { section_id: string; rect: RectLike }[];
                    };
                    const rects: BridgeSectionRect[] = (d.rects ?? [])
                        .map((r) => {
                            const rect = toPreviewRect(r.rect);
                            return rect ? { section_id: r.section_id, rect } : null;
                        })
                        .filter((r): r is BridgeSectionRect => r !== null);
                    setState((s) => {
                        // The rings follow the sections too: one that grew
                        // while its text was typed keeps its ring around it.
                        const moved = rects.filter(
                            (r) => r.section_id in s.rect_updates && !sameRect(s.rect_updates[r.section_id], r.rect),
                        );
                        if (moved.length === 0 && sameRectList(s.all_rects, rects)) return s;
                        const rect_updates = { ...s.rect_updates };
                        for (const r of moved) rect_updates[r.section_id] = r.rect;
                        return { ...s, all_rects: rects, rect_updates };
                    });
                    break;
                }
                case "section_context_menu": {
                    const d = data as {
                        section_id: string;
                        x: number;
                        y: number;
                    };
                    const evt: BridgeContextMenuEvent = {
                        section_id: d.section_id,
                        x: d.x,
                        y: d.y,
                    };
                    for (const cb of context_menu_subs_ref.current) cb(evt);
                    break;
                }
                case "pong": {
                    for (const cb of pong_subs_ref.current) cb();
                    break;
                }
                default: {
                    /* unknown — ignore */
                }
            }
        }

        window.addEventListener("message", onMessage);
        return () => {
            window.removeEventListener("message", onMessage);
        };
    }, [iframeRef]);

    return {
        state,
        scrollToSection,
        requestRect,
        ping,
        onSectionClicked,
        setSelectedSection,
        onTextTapped,
        openInlineEdit,
        onInlineEditCommit,
        onInlineEditEnd,
        requestAllRects,
        onContextMenu,
        postPageConfigUpdate,
        postRuntimeUpdate,
        postBrandKitUpdate,
        postGlobalsUpdate,
        openPage,
    };
}
