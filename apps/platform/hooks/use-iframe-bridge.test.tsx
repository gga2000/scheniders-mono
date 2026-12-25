/// <reference types="vitest/globals" />
// @vitest-environment jsdom

// =====================================================================
// useIframeBridge — postMessage contract tests
// =====================================================================
// Mounts the hook inside jsdom on a real iframe whose window's postMessage
// is a spy, and exercises every inbound + outbound path of the
// schn-preview / schn-editor contract.
// =====================================================================

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import React, { createRef, useRef, useImperativeHandle, forwardRef } from "react";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import {
    useIframeBridge,
    type UseIframeBridgeReturn,
} from "./use-iframe-bridge";

/* ─────────────────────────────────────────────────────────────────── */
/* Test harness                                                         */
/* ─────────────────────────────────────────────────────────────────── */

interface HarnessHandle {
    api: UseIframeBridgeReturn;
}

const Harness = forwardRef<HarnessHandle, { frame: HTMLIFrameElement; name?: string | null }>(function Harness({ frame, name = "canvas" }, ref) {
    const api = useIframeBridge(useRef(frame), STOREFRONT_ORIGIN, name);
    useImperativeHandle(ref, () => ({ api }), [api]);
    return null;
});

// The hook pins both directions to the storefront origin (EC25). With
// NEXT_PUBLIC_STOREFRONT_ORIGIN unset (as in tests) it falls back to the local
// storefront, so inbound events must carry this origin and outbound posts
// target it.
const STOREFRONT_ORIGIN = "http://localhost:3001";

let container: HTMLDivElement;
let frame: HTMLIFrameElement;
let root: Root;
let postMessage: ReturnType<typeof vi.fn>;
let harnessRef: React.RefObject<HarnessHandle | null>;

function mount(name?: string | null): void {
    act(() => {
        root.render(
            <Harness ref={harnessRef as React.RefObject<HarnessHandle>} frame={frame} name={name} />,
        );
    });
}

function unmount(): void {
    act(() => {
        root.unmount();
    });
}

function sendFrom(from: { origin?: string; source?: Window | null }, data: Record<string, unknown>): void {
    act(() => {
        window.dispatchEvent(
            new MessageEvent("message", { origin: STOREFRONT_ORIGIN, source: frame.contentWindow, ...from, data }),
        );
    });
}

function sendFromPreview(data: Record<string, unknown>): void {
    sendFrom({}, { source: "schn-preview", ...data });
}

beforeEach(() => {
    postMessage = vi.fn();
    container = document.createElement("div");
    frame = document.createElement("iframe");
    document.body.append(container, frame);
    (frame.contentWindow as Window).postMessage = postMessage as Window["postMessage"];
    root = createRoot(container);
    harnessRef = createRef<HarnessHandle | null>();
});

afterEach(() => {
    try {
        unmount();
    } catch {
        /* not mounted */
    }
    document.body.innerHTML = "";
    vi.restoreAllMocks();
});

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                                */
/* ─────────────────────────────────────────────────────────────────── */

describe("useIframeBridge", () => {
    it("initializes with default state (not ready, no hover/selection)", () => {
        mount();
        const s = harnessRef.current!.api.state;
        expect(s.ready).toBe(false);
        expect(s.scroll_y).toBe(0);
        expect(s.hovered_section_id).toBeNull();
        expect(s.hovered_rect).toBeNull();
        expect(s.rect_updates).toEqual({});
        expect(s.inline_editing).toBe(false);
    });

    it("flips ready=true on inbound `ready` message", () => {
        mount();
        sendFromPreview({ type: "ready", url: "http://localhost/_preview/x" });
        expect(harnessRef.current!.api.state.ready).toBe(true);
    });

    it("tracks hovered section + rect on `section_hovered`", () => {
        mount();
        sendFromPreview({
            type: "section_hovered",
            section_id: "sec-A",
            rect: { x: 10, y: 20, width: 100, height: 200 },
        });
        const s = harnessRef.current!.api.state;
        expect(s.hovered_section_id).toBe("sec-A");
        expect(s.hovered_rect).toEqual({
            top: 20,
            left: 10,
            width: 100,
            height: 200,
        });
    });

    it("clears hover state on `section_unhovered`", () => {
        mount();
        sendFromPreview({
            type: "section_hovered",
            section_id: "sec-A",
            rect: { x: 0, y: 0, width: 1, height: 1 },
        });
        sendFromPreview({ type: "section_unhovered" });
        const s = harnessRef.current!.api.state;
        expect(s.hovered_section_id).toBeNull();
        expect(s.hovered_rect).toBeNull();
    });

    it("notifies click subscribers + seeds rect_updates on `section_clicked`", () => {
        mount();
        const cb = vi.fn();
        let unsubscribe!: () => void;
        act(() => {
            unsubscribe = harnessRef.current!.api.onSectionClicked(cb);
        });
        sendFromPreview({
            type: "section_clicked",
            section_id: "sec-B",
            section_type: "hero_image",
            rect: { x: 5, y: 6, width: 7, height: 8 },
        });
        expect(cb).toHaveBeenCalledTimes(1);
        expect(cb.mock.calls[0][0]).toEqual({
            section_id: "sec-B",
            section_type: "hero_image",
            rect: { top: 6, left: 5, width: 7, height: 8 },
            unfilled: false,
        });
        expect(harnessRef.current!.api.state.rect_updates["sec-B"]).toEqual({
            top: 6,
            left: 5,
            width: 7,
            height: 8,
        });
        unsubscribe();
        sendFromPreview({
            type: "section_clicked",
            section_id: "sec-B",
            section_type: "hero_image",
            rect: { x: 0, y: 0, width: 1, height: 1 },
        });
        expect(cb).toHaveBeenCalledTimes(1);
    });

    it("updates scroll_y on `scrolled`", () => {
        mount();
        sendFromPreview({ type: "scrolled", y: 142 });
        expect(harnessRef.current!.api.state.scroll_y).toBe(142);
    });

    it("merges rect_updates from `rect_update`", () => {
        mount();
        sendFromPreview({
            type: "rect_update",
            section_id: "sec-C",
            rect: { x: 1, y: 2, width: 3, height: 4 },
        });
        expect(harnessRef.current!.api.state.rect_updates["sec-C"]).toEqual({
            top: 2,
            left: 1,
            width: 3,
            height: 4,
        });
    });

    it("scrollToSection posts the correct payload to the iframe", () => {
        mount();
        act(() => {
            harnessRef.current!.api.scrollToSection("sec-D");
        });
        expect(postMessage).toHaveBeenCalledWith(
            { source: "schn-editor", type: "scroll_to_section", section_id: "sec-D" },
            STOREFRONT_ORIGIN,
        );
    });

    it("requestRect posts `request_rect`", () => {
        mount();
        act(() => {
            harnessRef.current!.api.requestRect("sec-E");
        });
        expect(postMessage).toHaveBeenCalledWith(
            { source: "schn-editor", type: "request_rect", section_id: "sec-E" },
            STOREFRONT_ORIGIN,
        );
    });

    it("ping() resolves when pong returns", async () => {
        mount();
        let promise!: Promise<void>;
        act(() => {
            promise = harnessRef.current!.api.ping();
        });
        // Should have sent ping
        expect(postMessage).toHaveBeenCalledWith(
            { source: "schn-editor", type: "ping" },
            STOREFRONT_ORIGIN,
        );
        sendFromPreview({ type: "pong" });
        await expect(promise).resolves.toBeUndefined();
    });

    it("ignores messages whose source is not `schn-preview`", () => {
        mount();
        sendFrom({}, { source: "other", type: "ready", url: "x" });
        expect(harnessRef.current!.api.state.ready).toBe(false);
    });

    it("ignores inbound messages from an untrusted origin (EC25)", () => {
        mount();
        sendFrom({ origin: "https://evil.example.com" }, { source: "schn-preview", type: "ready", url: "x" });
        expect(harnessRef.current!.api.state.ready).toBe(false);
    });

    it("ignores the store's other pages open in the editor (a setting's customer view, the section pictures)", () => {
        mount();
        const other = document.createElement("iframe");
        document.body.appendChild(other);
        sendFrom({ source: other.contentWindow }, { source: "schn-preview", type: "ready", url: "x" });
        expect(harnessRef.current!.api.state.ready).toBe(false);
    });

    /* ───── Selection sync + inline edit (BUG1 affordance parity) ───── */

    it("setSelectedSection posts `set_selected_section`", () => {
        mount();
        act(() => {
            harnessRef.current!.api.setSelectedSection("sec-S");
        });
        expect(postMessage).toHaveBeenCalledWith(
            {
                source: "schn-editor",
                type: "set_selected_section",
                section_id: "sec-S",
            },
            STOREFRONT_ORIGIN,
        );
        act(() => {
            harnessRef.current!.api.setSelectedSection(null);
        });
        expect(postMessage).toHaveBeenCalledWith(
            {
                source: "schn-editor",
                type: "set_selected_section",
                section_id: null,
            },
            STOREFRONT_ORIGIN,
        );
    });

    it("follows typing on the page: open, words on their way, words here, done", () => {
        mount();
        const words = vi.fn();
        const end = vi.fn();
        let stopWords!: () => void;
        act(() => {
            stopWords = harnessRef.current!.api.onInlineEditCommit(words);
            harnessRef.current!.api.onInlineEditEnd(end);
        });
        const state = () => harnessRef.current!.api.state;

        sendFromPreview({ type: "inline_edit_begin", section_id: "sec-I" });
        expect(state()).toMatchObject({ inline_editing: true, unsent_words: false });

        sendFromPreview({ type: "inline_edit_typing" });
        expect(state()).toMatchObject({ inline_editing: true, unsent_words: true });

        const typed = { section_id: "sec-I", field_path: "headline.title", values: { ar: "هلا", en: "Hello" } };
        sendFromPreview({ type: "inline_edit_commit", ...typed });
        expect(words.mock.calls).toEqual([[typed]]);
        expect(state()).toMatchObject({ inline_editing: true, unsent_words: false });

        sendFromPreview({ type: "inline_edit_end", reverted: false });
        sendFromPreview({ type: "inline_edit_end", reverted: true });
        expect(end.mock.calls).toEqual([[{ reverted: false }], [{ reverted: true }]]);
        expect(state().inline_editing).toBe(false);

        stopWords();
        sendFromPreview({ type: "inline_edit_commit", ...typed });
        expect(words).toHaveBeenCalledTimes(1);
    });

    it("a page that loads anew is not being typed on", () => {
        mount();
        sendFromPreview({ type: "inline_edit_begin", section_id: "sec-I" });
        sendFromPreview({ type: "inline_edit_typing" });
        sendFromPreview({ type: "ready", url: "x" });
        expect(harnessRef.current!.api.state).toMatchObject({ ready: true, inline_editing: false, unsent_words: false });
    });

    /* ───── Insert/spacing rects + context menu ───── */

    it("another frame, and another page in the same one, have said nothing yet", () => {
        mount();
        const { state } = harnessRef.current!.api;
        sendFromPreview({ type: "ready" });
        sendFromPreview({ type: "scrolled", y: 400 });
        expect(harnessRef.current!.api.state).toMatchObject({ ready: true, scroll_y: 400 });
        // A settings screen took the canvas away, and gave a new one back.
        mount(null);
        mount();
        expect(harnessRef.current!.api.state).toEqual(state);

        sendFromPreview({ type: "ready" });
        const replace = vi.fn();
        Object.defineProperty(frame, "contentWindow", { value: { location: { replace } } });
        act(() => harnessRef.current!.api.openPage(`${STOREFRONT_ORIGIN}/_preview/shop/cart`));
        expect(replace).toHaveBeenCalledWith(`${STOREFRONT_ORIGIN}/_preview/shop/cart`);
        expect(harnessRef.current!.api.state.ready).toBe(false);
    });

    it("requestAllRects posts `request_all_rects`", () => {
        mount();
        act(() => {
            harnessRef.current!.api.requestAllRects();
        });
        expect(postMessage).toHaveBeenCalledWith(
            { source: "schn-editor", type: "request_all_rects" },
            STOREFRONT_ORIGIN,
        );
    });

    it("stores section rects on inbound `all_rects`", () => {
        mount();
        sendFromPreview({
            type: "all_rects",
            rects: [
                { section_id: "a", rect: { x: 0, y: 0, width: 10, height: 20 } },
                { section_id: "b", rect: { x: 0, y: 20, width: 10, height: 30 } },
            ],
        });
        const rects = harnessRef.current!.api.state.all_rects;
        expect(rects).toHaveLength(2);
        expect(rects[0]).toEqual({
            section_id: "a",
            rect: { top: 0, left: 0, width: 10, height: 20 },
        });
        expect(rects[1].section_id).toBe("b");
    });

    it("moves the selected section's ring with its new rect", () => {
        mount();
        sendFromPreview({ type: "rect_update", section_id: "a", rect: { x: 0, y: 0, width: 10, height: 20 } });
        sendFromPreview({ type: "all_rects", rects: [{ section_id: "a", rect: { x: 0, y: 0, width: 10, height: 90 } }, { section_id: "b", rect: { x: 0, y: 90, width: 10, height: 5 } }] });
        expect(harnessRef.current!.api.state.rect_updates).toEqual({ a: { top: 0, left: 0, width: 10, height: 90 } });
    });

    it("notifies context-menu subscribers on `section_context_menu`", () => {
        mount();
        const cb = vi.fn();
        let unsubscribe!: () => void;
        act(() => {
            unsubscribe = harnessRef.current!.api.onContextMenu(cb);
        });
        sendFromPreview({
            type: "section_context_menu",
            section_id: "sec-X",
            x: 50,
            y: 80,
        });
        expect(cb).toHaveBeenCalledTimes(1);
        expect(cb.mock.calls[0][0]).toEqual({
            section_id: "sec-X",
            x: 50,
            y: 80,
        });
        unsubscribe();
        sendFromPreview({
            type: "section_context_menu",
            section_id: "sec-X",
            x: 1,
            y: 2,
        });
        expect(cb).toHaveBeenCalledTimes(1);
    });
});
