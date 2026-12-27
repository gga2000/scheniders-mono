/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import type { PageId, Breakpoint, LocaleCode, StoreConfigV2 } from "@scheniders/shared";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";

// Plans phase 2: these tests run on a plan that opens every store tool.
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }),
}));

// The hook touches the live supabase client at import time, which in turn
// reads NEXT_PUBLIC_SUPABASE_URL via the env loader. Stub the supabase
// module so we never reach env validation in the test environment.
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: () => ({
            update: () => ({ eq: () => Promise.resolve({ error: null }) }),
            select: () => ({
                eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }),
            }),
        }),
    },
}));

// The storefront URL hook reaches react-query + supabase; stub it to a fixed value.
vi.mock("@/hooks/use-storefront-url", () => ({
    useStorefrontUrl: () => "http://localhost:3001/s/test-store",
    useStorefrontUrlState: () => ({ url: "http://localhost:3001/s/test-store", resolved: true }),
}));
vi.mock("@/hooks/use-editor-co-editors", () => ({
    useEditorCoEditors: () => ({ others: [], otherTab: false }),
}));
// The shop's products, which the shell reads through react-query.
const shop = vi.hoisted(() => ({ products: [] as object[] }));
vi.mock("@/hooks/use-builder-resources", () => ({
    useBuilderProducts: () => ({ data: shop.products }),
    useBuilderCategories: () => ({ data: [] }),
    useBuilderAttributes: () => ({ data: [] }),
}));
// The pass to the preview: the first one, until a test renews it.
const pass = vi.hoisted(() => ({ current: null as string | null }));
vi.mock("@/hooks/use-preview-token", () => ({
    usePreviewToken: (_tenantId: string, first: string) => pass.current ?? first,
}));

// User preferences reach useAuth (needs AuthProvider); stub to in-memory.
// Tests run with no saved preference → editor opens in Simple mode, same
// as a first-time user.
vi.mock("@/hooks/use-user-preferences", () => ({
    useUserPreferences: () => ({
        getPreference: () => null,
        setPreference: () => undefined,
        clearPreference: () => undefined,
        clearAllPreferences: () => undefined,
        userId: null,
    }),
    PREFERENCE_KEYS: {
        EDITOR_MODE: "editorMode",
        EDITOR_MODE_INTRO_SEEN: "editorModeIntroSeen",
    },
}));

/* ─────────────────────────────────────────────────────────────────── */
/* Bridge mock — capture postMessage calls without a real iframe       */
/* ─────────────────────────────────────────────────────────────────── */

// Shared spies the tests can read directly. The mock factory must not
// reference these via closure (vitest hoists `vi.mock`), so we attach
// them to globalThis and resolve at call time inside the factory.
interface MockBridgeSpies {
    state: { ready: boolean; inline_editing?: boolean; unsent_words?: boolean };
    postPageConfigUpdate: ReturnType<typeof vi.fn>;
    postRuntimeUpdate: ReturnType<typeof vi.fn>;
    postBrandKitUpdate: ReturnType<typeof vi.fn>;
    postGlobalsUpdate: ReturnType<typeof vi.fn>;
    openPage: ReturnType<typeof vi.fn>;
    scrollToSection: ReturnType<typeof vi.fn>;
    requestRect: ReturnType<typeof vi.fn>;
    ping: ReturnType<typeof vi.fn>;
    onSectionClicked: ReturnType<typeof vi.fn>;
    setSelectedSection: ReturnType<typeof vi.fn>;
    onInlineEditCommit: ReturnType<typeof vi.fn>;
    onInlineEditEnd: ReturnType<typeof vi.fn>;
    onTextTapped: ReturnType<typeof vi.fn>;
    openInlineEdit: ReturnType<typeof vi.fn>;
    requestAllRects: ReturnType<typeof vi.fn>;
    onContextMenu: ReturnType<typeof vi.fn>;
}

declare global {
     
    var __editorShellBridge: MockBridgeSpies | undefined;
}

// The names of the frames the shell showed, null for none.
const frames = vi.hoisted(() => ({ heard: [] as (string | null)[] }));
const framesHeard = () => frames.heard;

vi.mock("@/hooks/use-iframe-bridge", () => ({
    useIframeBridge: (_ref: unknown, _origin: string, frame: string | null) => {
        frames.heard.push(frame);
        const g = globalThis as { __editorShellBridge?: MockBridgeSpies };
        if (!g.__editorShellBridge) {
            g.__editorShellBridge = {
                state: { ready: false, inline_editing: false },
                postPageConfigUpdate: vi.fn(),
                postRuntimeUpdate: vi.fn(),
                postBrandKitUpdate: vi.fn(),
                postGlobalsUpdate: vi.fn(),
                openPage: vi.fn(),
                scrollToSection: vi.fn(),
                requestRect: vi.fn(),
                ping: vi.fn().mockResolvedValue(undefined),
                onSectionClicked: vi.fn(() => () => {}),
                setSelectedSection: vi.fn(),
                onInlineEditCommit: vi.fn(() => () => {}),
                onInlineEditEnd: vi.fn(() => () => {}),
                onTextTapped: vi.fn(() => () => {}),
                openInlineEdit: vi.fn(),
                requestAllRects: vi.fn(),
                onContextMenu: vi.fn(() => () => {}),
            };
        }
        // Editor reads `bridge.state.ready` + the post methods.
        return {
            state: {
                ...g.__editorShellBridge.state,
                inline_editing: g.__editorShellBridge.state.inline_editing ?? false,
                unsent_words: g.__editorShellBridge.state.unsent_words ?? false,
                scroll_y: 0,
                hovered_section_id: null,
                hovered_rect: null,
                rect_updates: {},
                all_rects: [],
            },
            scrollToSection: g.__editorShellBridge.scrollToSection,
            requestRect: g.__editorShellBridge.requestRect,
            ping: g.__editorShellBridge.ping,
            onSectionClicked: g.__editorShellBridge.onSectionClicked,
            setSelectedSection: g.__editorShellBridge.setSelectedSection,
            onInlineEditCommit: g.__editorShellBridge.onInlineEditCommit,
            onInlineEditEnd: g.__editorShellBridge.onInlineEditEnd,
            onTextTapped: g.__editorShellBridge.onTextTapped,
            openInlineEdit: g.__editorShellBridge.openInlineEdit,
            requestAllRects: g.__editorShellBridge.requestAllRects,
            onContextMenu: g.__editorShellBridge.onContextMenu,
            postPageConfigUpdate: g.__editorShellBridge.postPageConfigUpdate,
            postRuntimeUpdate: g.__editorShellBridge.postRuntimeUpdate,
            postBrandKitUpdate: g.__editorShellBridge.postBrandKitUpdate,
            postGlobalsUpdate: g.__editorShellBridge.postGlobalsUpdate,
            openPage: g.__editorShellBridge.openPage,
        };
    },
}));

function getBridgeSpies(): MockBridgeSpies {
    const g = globalThis as { __editorShellBridge?: MockBridgeSpies };
    if (!g.__editorShellBridge) {
        throw new Error("bridge mock not initialized — render the shell first");
    }
    return g.__editorShellBridge;
}

import { EditorShell, type EditorShellProps } from "./editor-shell";
// The shell downloads the settings screens on demand; read here once so no test waits for them.
import "./system-screen-router";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";

/* ─────────────────────────────────────────────────────────────────── */
/* Mock builder factory                                                 */
/* ─────────────────────────────────────────────────────────────────── */

function makeBuilder(overrides: Partial<UseStoreBuilderV2Return> = {}): UseStoreBuilderV2Return {
    const config: StoreConfigV2 = emptyStoreConfigV2();
    const noop = () => {};
    const asyncNoop = async () => {};
    const state: UseStoreBuilderV2Return = {
        config,
        setConfig: noop,
        patchField: noop,
        active_page: "home" as PageId,
        set_active_page: noop,
        active_custom_page_id: null,
        set_active_custom_page_id: noop,
        active_custom_page: null,
        active_breakpoint: "desktop" as Breakpoint,
        set_active_breakpoint: noop,
        active_locale: "en" as LocaleCode,
        set_active_locale: noop,
        save_state: "idle",
        last_saved_at: null,
        has_unpublished_changes: false,
        save_draft: asyncNoop,
        publish_conflict: false,
        publish_error: null,
        is_publishing: false,
        publish: async () => true,
        revert_to_published: asyncNoop,
        undo: noop,
        redo: noop,
        can_undo: false,
        can_redo: false,
        undo_description: null,
        redo_description: null,
        applyConfig: noop,
        recoverable_backup: null,
        restore_backup: noop,
        dismiss_backup: noop,
        createNamedSnapshot: async () => ({
            id: "v0",
            label: "noop",
            created_at: new Date().toISOString(),
            created_by: "",
            author_name: "",
        }),
        listVersions: async () => [],
        getVersionConfig: async () => null,
        restoreVersion: async () => {},
        listSchedules: async () => [],
        createSchedule: async () => ({
            id: "s0",
            label: "noop",
            starts_at_iso: new Date().toISOString(),
            timezone: "Asia/Baghdad",
            targets: [],
            status: "scheduled",
            created_at: new Date().toISOString(),
        }),
        updateSchedule: async () => {},
        cancelSchedule: async () => {},
        deleteSchedule: async () => {},
        createSegment: (input) => ({ ...input, id: "seg_test" }),
        updateSegment: () => {},
        deleteSegment: () => {},
        findSegmentReferences: () => [],
        createExperiment: (input) => ({ ...input, id: "exp_test" }),
        updateExperiment: () => {},
        deleteExperiment: () => {},
        findExperimentReferences: () => [],
        fetchExperimentStats: async (experimentId) => ({
            experiment_id: experimentId,
            per_arm: {},
            significance: {},
        }),
        ...overrides,
    };
    return state;
}

const TENANT = {
    id: "tenant-123",
    slug: "test-store",
    business_name: "Test Store",
};

beforeEach(() => {
    // Reset the global bridge spy bag so each test starts clean.
    (globalThis as { __editorShellBridge?: unknown }).__editorShellBridge = undefined;
    frames.heard = [];
    pass.current = null;
    vi.clearAllMocks();
});

afterEach(() => {
    cleanup();
    useGuideSetup.setState({ step: null, openRequest: null });
    shop.products = [];
});

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                                */
/* ─────────────────────────────────────────────────────────────────── */

describe("EditorShell", () => {
    it("renders the page tree", () => {
        const builder = makeBuilder();
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );
        expect(screen.getByTestId("page-tree")).toBeTruthy();
        expect(screen.getByTestId("page-tree-item-home")).toBeTruthy();
        // Simple mode folds commerce pages behind «كل الصفحات» (S3-03).
        fireEvent.click(screen.getByTestId("page-tree-all-pages-toggle"));
        expect(screen.getByTestId("page-tree-item-cart")).toBeTruthy();
    });

    it("calls set_active_page when a tree item is clicked", () => {
        const setActivePage = vi.fn();
        const builder = makeBuilder({ set_active_page: setActivePage });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );
        fireEvent.click(screen.getByTestId("page-tree-all-pages-toggle"));
        fireEvent.click(screen.getByTestId("page-tree-item-cart"));
        expect(setActivePage).toHaveBeenCalledWith("cart");
    });

    it("sizes the preview iframe to mobile width (390px) when active_breakpoint is mobile", () => {
        const builder = makeBuilder({ active_breakpoint: "mobile" });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        // BUG1: the in-canvas preview is now a cross-origin iframe whose
        // wrapper carries the device width, giving the page its OWN layout
        // viewport so media queries reflow. (LivePreview's width-only <div>
        // did not.) Assert the wrapper width tracks the active breakpoint.
        const viewport = screen.getByTestId(
            "preview-frame-viewport",
        ) as HTMLDivElement;
        expect(viewport.style.width).toBe("390px");
    });

    it("disables Publish when there are no unpublished changes", () => {
        const onPublish = vi.fn().mockResolvedValue(undefined);
        const builder = makeBuilder({
            has_unpublished_changes: false,
            publish: onPublish,
        });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );
        const btn = screen.getByTestId("publish-button") as HTMLButtonElement;
        expect(btn.disabled).toBe(true);
        fireEvent.click(btn);
        expect(onPublish).not.toHaveBeenCalled();
    });

    it("enables Publish when there are unpublished changes (and no blocking health checks)", () => {
        // Build a config without `blocks_publish` failures so the
        // launch-checklist gate doesn't disable Publish.
        const cfg = emptyStoreConfigV2();
        cfg.brand_kit.identity = {
            ...cfg.brand_kit.identity,
            name: "Test",
            og_image_url: "https://x/og.jpg",
        };
        cfg.globals.analytics_pixels = {
            id: "pix",
            type: "analytics_pixels",
            enabled: true,
            base: { meta_pixel_id: "123" },
        };
        for (const id of ["policy_privacy", "policy_shipping", "policy_returns", "policy_terms"] as const) {
            const p = cfg.pages.find((p) => p.page_id === id);
            if (p) p.sections = [{ id: `${id}-1`, type: "about_block", enabled: true, base: { body: "x" } }];
        }
        // Also give Home content + meta to ensure failure check `home_meta_title` passes
        // (not strictly needed since it's not blocking, but keeps the score sensible).
        const home = cfg.pages.find((p) => p.page_id === "home");
        if (home) {
            home.sections = [{ id: "h1", type: "hero_image", enabled: true, base: { title: "x", image_url: "https://x" } }];
            home.meta = { title: { en: "Home" }, description: { en: "Home desc" } };
        }

        const builder = makeBuilder({ has_unpublished_changes: true, config: cfg });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={cfg}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        const btn = screen.getByTestId("publish-button") as HTMLButtonElement;
        expect(btn.disabled).toBe(false);
    });

    it("does NOT disable Publish when health has blocking failures (sheet surfaces them instead)", async () => {
        // Empty config has multiple `blocks_publish` ad_compliance failures.
        // Builder v2 no longer blocks publish on health — clicking Publish
        // opens the PublishConfirmSheet so the merchant can fix or
        // publish anyway. The button should be enabled and the tooltip is a
        // non-blocking advisory that matches the enabled button (BUG41).
        const onPublish = vi.fn().mockResolvedValue(undefined);
        const builder = makeBuilder({
            has_unpublished_changes: true,
            publish: onPublish,
        });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        const btn = screen.getByTestId("publish-button") as HTMLButtonElement;
        expect(btn.disabled).toBe(false);
        await vi.waitFor(() => expect(btn.getAttribute("title") ?? "").toMatch(/checks to fix first \(you can still publish\)/));
        // Click does NOT publish directly — the sheet should open.
        fireEvent.click(btn);
        expect(onPublish).not.toHaveBeenCalled();
        expect(await screen.findByTestId("publish-confirm-sheet")).toBeTruthy();
    });

    it("on the setup guide's last step, Publish hands the shop to the guide's card instead of the sheet", async () => {
        const onPublish = vi.fn().mockResolvedValue(true);
        const cfg = emptyStoreConfigV2();
        cfg.brand_kit.identity = { ...cfg.brand_kit.identity, name: " Perfume House ", logo_url: "https://cdn.example/logo.png" };
        const builder = makeBuilder({ has_unpublished_changes: true, publish: onPublish, config: cfg });
        useGuideSetup.setState({ step: "open" });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={cfg}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        fireEvent.click(screen.getByTestId("publish-button"));
        expect(screen.queryByTestId("publish-confirm-sheet")).toBeNull();
        const request = useGuideSetup.getState().openRequest;
        expect(request).toMatchObject({ name: "Perfume House", logoUrl: "https://cdn.example/logo.png" });
        expect(onPublish).not.toHaveBeenCalled();
        await act(async () => {
            expect(await request?.publish()).toBe(true);
        });
        expect(onPublish).toHaveBeenCalledTimes(1);
        // The guide's finish card is the one celebration: the editor's stays shut.
        expect(screen.queryByTestId("publish-success-dialog")).toBeNull();
    });

    it("drops a pending guide publish when the editor closes", () => {
        useGuideSetup.setState({ step: "open" });
        const builder = makeBuilder({ has_unpublished_changes: true });
        const { unmount } = render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        fireEvent.click(screen.getByTestId("publish-button"));
        expect(useGuideSetup.getState().openRequest).not.toBeNull();
        unmount();
        expect(useGuideSetup.getState().openRequest).toBeNull();
    });

    /* ── Live preview postMessage plumbing ──────────────────────── */

    it("posts page_config_update + runtime_update once the bridge is ready", async () => {
        // Pre-seed the bridge as ready so the effect fires on first mount.
        (globalThis as { __editorShellBridge?: MockBridgeSpies }).__editorShellBridge = {
            state: { ready: true, inline_editing: false },
            postPageConfigUpdate: vi.fn(),
            postRuntimeUpdate: vi.fn(),
            postBrandKitUpdate: vi.fn(),
            postGlobalsUpdate: vi.fn(),
            openPage: vi.fn(),
            scrollToSection: vi.fn(),
            requestRect: vi.fn(),
            ping: vi.fn().mockResolvedValue(undefined),
            onSectionClicked: vi.fn(() => () => {}),
            setSelectedSection: vi.fn(),
            onInlineEditCommit: vi.fn(() => () => {}),
            onInlineEditEnd: vi.fn(() => () => {}),
            onTextTapped: vi.fn(() => () => {}),
            openInlineEdit: vi.fn(),
            requestAllRects: vi.fn(),
            onContextMenu: vi.fn(() => () => {}),
        };

        const builder = makeBuilder();
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );

        // Effect is debounced ~100ms; wait it out.
        await act(async () => {
            await new Promise((r) => setTimeout(r, 200));
        });

        const spies = getBridgeSpies();
        expect(spies.postPageConfigUpdate).toHaveBeenCalled();
        expect(spies.postRuntimeUpdate).toHaveBeenCalled();

        const runtime = spies.postRuntimeUpdate.mock.calls[0][0];
        expect(runtime.page_id).toBe("home");
        expect(runtime.breakpoint).toBe("desktop");
        expect(runtime.locale).toBe("en");
    });

    it("sends the page nothing to redraw while a line is typed on it, header and footer included", async () => {
        const shell = (): React.ReactElement => (
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={makeBuilder()}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />
        );
        const { rerender } = render(shell());
        const spies = getBridgeSpies();
        spies.state = { ready: true, inline_editing: true };
        rerender(shell());
        await act(async () => {
            await new Promise((r) => setTimeout(r, 200));
        });
        expect(spies.postBrandKitUpdate).toHaveBeenCalled();
        expect(spies.postPageConfigUpdate).not.toHaveBeenCalled();
        expect(spies.postGlobalsUpdate).not.toHaveBeenCalled();
    });

    it("does not post live-render updates when the bridge is not ready", async () => {
        // Default mock state.ready === false.
        const builder = makeBuilder();
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );

        await act(async () => {
            await new Promise((r) => setTimeout(r, 200));
        });

        const spies = getBridgeSpies();
        expect(spies.postPageConfigUpdate).not.toHaveBeenCalled();
        expect(spies.postRuntimeUpdate).not.toHaveBeenCalled();
    });

    it("posts a runtime_update with the new breakpoint when active_breakpoint changes", async () => {
        (globalThis as { __editorShellBridge?: MockBridgeSpies }).__editorShellBridge = {
            state: { ready: true, inline_editing: false },
            postPageConfigUpdate: vi.fn(),
            postRuntimeUpdate: vi.fn(),
            postBrandKitUpdate: vi.fn(),
            postGlobalsUpdate: vi.fn(),
            openPage: vi.fn(),
            scrollToSection: vi.fn(),
            requestRect: vi.fn(),
            ping: vi.fn().mockResolvedValue(undefined),
            onSectionClicked: vi.fn(() => () => {}),
            setSelectedSection: vi.fn(),
            onInlineEditCommit: vi.fn(() => () => {}),
            onInlineEditEnd: vi.fn(() => () => {}),
            onTextTapped: vi.fn(() => () => {}),
            openInlineEdit: vi.fn(),
            requestAllRects: vi.fn(),
            onContextMenu: vi.fn(() => () => {}),
        };

        let currentBreakpoint: Breakpoint = "desktop";
        const setActiveBreakpoint = vi.fn((b: Breakpoint) => {
            currentBreakpoint = b;
        });
        const builder = makeBuilder({
            get active_breakpoint() {
                return currentBreakpoint;
            },
            set_active_breakpoint: setActiveBreakpoint,
        } as Partial<UseStoreBuilderV2Return>);

        const { rerender } = render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );

        await act(async () => {
            await new Promise((r) => setTimeout(r, 200));
        });

        const spies = getBridgeSpies();
        spies.postRuntimeUpdate.mockClear();
        spies.postPageConfigUpdate.mockClear();

        // Simulate breakpoint change.
        currentBreakpoint = "mobile";
        rerender(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={{
                    ...builder,
                    active_breakpoint: "mobile" as Breakpoint,
                }}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );

        await act(async () => {
            await new Promise((r) => setTimeout(r, 200));
        });

        expect(spies.postRuntimeUpdate).toHaveBeenCalled();
        const lastRuntime = spies.postRuntimeUpdate.mock.calls[
            spies.postRuntimeUpdate.mock.calls.length - 1
        ][0];
        expect(lastRuntime.breakpoint).toBe("mobile");
    });

    /* ── Undo/redo toolbar buttons ───────────────────────────────── */

    it("renders Undo + Redo buttons next to the breakpoint toggle", () => {
        const builder = makeBuilder();
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );
        expect(screen.getByTestId("undo-button")).toBeTruthy();
        expect(screen.getByTestId("redo-button")).toBeTruthy();
        const undoBtn = screen.getByTestId("undo-button") as HTMLButtonElement;
        const redoBtn = screen.getByTestId("redo-button") as HTMLButtonElement;
        expect(undoBtn.disabled).toBe(true);
        expect(redoBtn.disabled).toBe(true);
    });

    it("calls builder.undo()/redo() when the buttons are clicked", () => {
        const undo = vi.fn();
        const redo = vi.fn();
        const builder = makeBuilder({
            undo,
            redo,
            can_undo: true,
            can_redo: true,
            undo_description: "Deleted Hero section",
            redo_description: "Edited Hero title",
        });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );
        fireEvent.click(screen.getByTestId("undo-button"));
        expect(undo).toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("redo-button"));
        expect(redo).toHaveBeenCalled();
    });

    it("uses the stored history description in the undo/redo tooltips", () => {
        const builder = makeBuilder({
            can_undo: true,
            can_redo: true,
            undo_description: "Deleted Hero section",
            redo_description: "Edited Hero title",
        });
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
            />,
        );
        const undoBtn = screen.getByTestId("undo-button") as HTMLButtonElement;
        const redoBtn = screen.getByTestId("redo-button") as HTMLButtonElement;
        expect(undoBtn.getAttribute("title")).toBe(
            "Undo: Deleted Hero section",
        );
        expect(redoBtn.getAttribute("title")).toBe(
            "Redo: Edited Hero title",
        );
    });

    describe("the canvas's frame", () => {
        const STORE = "http://localhost:3001/s/test-store";
        const src = () => screen.getByTestId("preview-frame-iframe").getAttribute("src") ?? "";
        const shell = (builder: UseStoreBuilderV2Return, props: Partial<EditorShellProps> = {}) => (
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride={STORE}
                {...props}
            />
        );

        it("moves to another page once, by its own address, and not for the page it opened on", () => {
            const builder = makeBuilder();
            const { rerender } = render(shell(builder));
            expect(src()).toContain("/_preview/test-store/home");
            expect(getBridgeSpies().openPage).not.toHaveBeenCalled();

            rerender(shell({ ...builder, active_page: "cart" as PageId }));
            rerender(shell({ ...builder, active_page: "cart" as PageId, active_locale: "ar" }));
            // The page id is a PATH segment (the storefront route is
            // /_preview/[tenant]/[page_id]), not a `?page=` query.
            expect(getBridgeSpies().openPage).toHaveBeenCalledTimes(1);
            expect(getBridgeSpies().openPage.mock.calls[0][0]).toContain("/_preview/test-store/cart");
        });

        it("a setting that closes gives back the page at hand, not the one the editor opened on", async () => {
            const builder = makeBuilder();
            const { rerender } = render(shell(builder, { initialSystemScreen: "loyalty" }));
            await act(async () => undefined);
            expect(screen.queryByTestId("preview-frame-iframe")).toBeNull();
            expect(framesHeard().at(-1)).toBeNull();

            // The rail closes the setting and picks the page in one go.
            const set_active_page = vi.fn();
            rerender(shell({ ...builder, active_page: "cart" as PageId, set_active_page }));
            fireEvent.click(screen.getByTestId("page-tree-item-cart"));
            expect(src()).toContain("/_preview/test-store/cart");
            expect(getBridgeSpies().openPage).not.toHaveBeenCalled();
            // The bridge is told it is another frame, so all is sent again.
            expect(framesHeard().at(-1)).not.toBeNull();
        });

        it("a renewed pass does not reload the page being worked on, and the next page opens with it", () => {
            const builder = makeBuilder();
            const { rerender } = render(shell(builder, { previewToken: "first" }));
            const opened = src();
            expect(opened).toContain("token=first");
            pass.current = "second";
            rerender(shell(builder, { previewToken: "first" }));
            expect(src()).toBe(opened);
            rerender(shell({ ...builder, active_page: "cart" as PageId }, { previewToken: "first" }));
            expect(getBridgeSpies().openPage.mock.calls[0][0]).toContain("token=second");
        });

        it("opens the product page on the product the merchant picks, and offers none on their own page", () => {
            shop.products = ["iron", "kettle"].map((id) => ({ id, name: id, slug: id, image_url: null, price: 1000, is_visible: true }));
            const builder = makeBuilder({ active_page: "product" });
            const { rerender } = render(shell(builder));
            fireEvent.click(screen.getByTestId("canvas-subject-open"));
            fireEvent.click(screen.getByText("kettle"));
            expect(getBridgeSpies().openPage).toHaveBeenCalledTimes(1);
            expect(getBridgeSpies().openPage.mock.calls[0][0]).toContain("/_preview/test-store/product");
            expect(getBridgeSpies().openPage.mock.calls[0][0]).toContain("product_slug=kettle");

            // Their own page opened next keeps active_page at product.
            const custom = { id: "cp1", slug: "our-story", title: { en: "Our story" }, sections: [] };
            rerender(shell({ ...builder, active_custom_page_id: "cp1", active_custom_page: custom }));
            expect(screen.queryByTestId("canvas-subject-open")).toBeNull();
        });
    });

    /* ── Phase 2d: responsive layout switch ─────────────────────── */

    function setViewportWidth(px: number): void {
        Object.defineProperty(window, "innerWidth", {
            configurable: true,
            writable: true,
            value: px,
        });
        // Polyfill matchMedia for jsdom — useIsMobileEditor calls it.
        if (!window.matchMedia) {
            window.matchMedia = ((query: string) => {
                const m = /\(max-width:\s*(\d+)px\)/.exec(query);
                const limit = m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
                return {
                    media: query,
                    matches: window.innerWidth <= limit,
                    onchange: null,
                    addEventListener: () => {},
                    removeEventListener: () => {},
                    addListener: () => {},
                    removeListener: () => {},
                    dispatchEvent: () => true,
                } as MediaQueryList;
            }) as unknown as typeof window.matchMedia;
        }
        window.dispatchEvent(new Event("resize"));
    }

    it("renders the desktop 3-pane shell at ≥1024px (page-tree, canvas, inspector all present)", async () => {
        setViewportWidth(1440);
        const builder = makeBuilder();
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        // Wait for the post-mount effect tick so the hook has reconciled
        // its initial false → false (or false → true) state.
        await act(async () => {
            await new Promise((r) => setTimeout(r, 30));
        });
        expect(screen.getByTestId("page-tree")).toBeTruthy();
        expect(screen.getByTestId("inspector-rail")).toBeTruthy();
        // The desktop main is present, mobile shell is not.
        expect(screen.queryByTestId("mobile-editor-shell")).toBeNull();
        expect(screen.getByTestId("editor-shell-main")).toBeTruthy();
    });

    it("scrolls the canvas to a section when its row is opened in the inspector", async () => {
        setViewportWidth(1440);
        // jsdom has no layout, so scrollIntoView is missing.
        Element.prototype.scrollIntoView = vi.fn();
        const cfg = emptyStoreConfigV2();
        const home = cfg.pages.find((p) => p.page_id === "home");
        if (home) {
            home.sections = [
                { id: "h1", type: "hero_image", enabled: true, base: { title: "x", image_url: "https://x" } },
                { id: "h2", type: "promo_banner", enabled: true, base: {} },
            ];
        }
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={cfg}
                hasPublished
                builderOverride={makeBuilder({ config: cfg })}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        await act(async () => {
            await new Promise((r) => setTimeout(r, 30));
        });
        const bridge = getBridgeSpies();
        fireEvent.click(screen.getByTestId("section-row-h2-chevron"));
        expect(bridge.scrollToSection).toHaveBeenCalledWith("h2");
        expect(bridge.requestRect).toHaveBeenCalledWith("h2");
        bridge.scrollToSection.mockClear();
        // Closing the row leaves the canvas where it is.
        fireEvent.click(screen.getByTestId("section-row-h2-chevron"));
        expect(bridge.scrollToSection).not.toHaveBeenCalled();
    });

    describe("a section to fill", () => {
        const cfg = emptyStoreConfigV2();
        const home = cfg.pages.findIndex((p) => p.page_id === "home");
        cfg.pages[home].sections = [
            { id: "h1", type: "faq_accordion", enabled: true, base: { heading_i18n: { en: "Questions" }, items: [] } },
        ];
        function Shell(): React.ReactElement {
            const [config, setConfig] = useState(cfg);
            return (
                <EditorShell
                    tenant={TENANT}
                    initialConfig={cfg}
                    hasPublished
                    builderOverride={makeBuilder({ config, setConfig })}
                    storefrontUrlOverride="http://localhost:3001/s/test-store"
                    initialSystemScreen={null}
                />
            );
        }
        const open = async (): Promise<void> => {
            setViewportWidth(1440);
            Element.prototype.scrollIntoView = vi.fn();
            render(<Shell />);
            await act(async () => {
                await new Promise((r) => setTimeout(r, 30));
            });
            // Another tab is open: the section's form brings its own back.
            fireEvent.click(screen.getByTestId("inspector-tab-health"));
        };

        it("opens its form when tapped on the page while it is still empty", async () => {
            await open();
            const tapped = getBridgeSpies().onSectionClicked.mock.calls.at(-1)?.[0] as (e: object) => void;
            const at = { section_id: "h1", section_type: "faq_accordion", rect: { top: 0, left: 0, width: 1, height: 1 } };
            act(() => tapped({ ...at, unfilled: false }));
            expect(screen.queryByTestId("section-edit-panel-base")).toBeNull();
            act(() => tapped({ ...at, unfilled: true }));
            expect(screen.getByTestId("section-edit-panel-base")).toBeTruthy();
        });

        it("is gone to, selected and opened when it is added", async () => {
            await open();
            fireEvent.click(screen.getByTestId("inspector-tab-blocks"));
            fireEvent.click(screen.getByTestId("section-list-add"));
            fireEvent.click(await screen.findByTestId("section-picker-card-faq_accordion"));
            const { scrollToSection, setSelectedSection } = getBridgeSpies();
            const added = scrollToSection.mock.calls.at(-1)?.[0] as string;
            expect(added).toMatch(/.+/);
            expect(added).not.toBe("h1");
            expect(screen.getByTestId(`section-row-${added}`)).toBeTruthy();
            expect(screen.getByTestId("section-edit-panel-base")).toBeTruthy();
            expect(setSelectedSection).not.toHaveBeenCalledWith("h1");
        });
    });

    it("shows about a phone's whole screen on a low window, and never smaller than reads well", async () => {
        setViewportWidth(1440);
        let height = 700;
        vi.spyOn(HTMLIFrameElement.prototype, "getBoundingClientRect").mockImplementation(
            () => new DOMRect(0, 0, 390, height),
        );
        vi.spyOn(HTMLDivElement.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, 900, height));
        const scale = (): number => Number(screen.getByTestId("preview-frame").dataset.zoom);
        const shell = (active_breakpoint: Breakpoint): React.ReactElement => (
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={makeBuilder({ active_breakpoint })}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />
        );
        const at = async (h: number): Promise<number> => {
            height = h;
            await act(async () => {
                window.dispatchEvent(new Event("resize"));
            });
            return scale();
        };
        const { rerender } = render(shell("mobile"));
        expect(await at(700)).toBeCloseTo(700 / 844);
        expect(await at(500)).toBe(0.8);
        expect(await at(900)).toBe(1);
        // A computer's page fits by its width alone.
        rerender(shell("desktop"));
        expect(await at(500)).toBeCloseTo((900 - 34) / 1280);
        vi.restoreAllMocks();
    });

    it("opens the field in the form for a tapped line that cannot be typed on the page", async () => {
        setViewportWidth(1440);
        const scrolled: HTMLElement[] = [];
        Element.prototype.scrollIntoView = function (this: HTMLElement) {
            scrolled.push(this);
        };
        const cfg = emptyStoreConfigV2();
        const home = cfg.pages.find((p) => p.page_id === "home");
        if (!home) throw new Error("no home page");
        home.sections = [
            { id: "h1", type: "faq_accordion", enabled: true, base: { heading_i18n: { en: "Questions" }, items: [] } },
            { id: "h2", type: "promo_banner", enabled: true, base: {} },
        ];
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={cfg}
                hasPublished
                builderOverride={makeBuilder({ config: cfg })}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        const spies = getBridgeSpies();
        const tap = async (typable: boolean): Promise<void> => {
            const heard = spies.onTextTapped.mock.calls.at(-1)?.[0] as (e: {
                section_id: string;
                field_path: string;
                typable: boolean;
            }) => void;
            act(() => heard({ section_id: "h1", field_path: "heading_i18n", typable }));
            await act(async () => {
                await new Promise((r) => setTimeout(r, 50));
            });
        };
        // Another tab is open: the tap brings the form back.
        fireEvent.click(screen.getByTestId("inspector-tab-health"));

        await tap(true);
        expect(spies.openInlineEdit).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("section-edit-panel-base")).toBeNull();

        await tap(false);
        expect(spies.openInlineEdit).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("section-edit-panel-base")).toBeTruthy();
        expect(scrolled.some((el) => /^auto-form-(?:\w+\.)*heading_i18n(?:-|$)/.test(el.dataset.testid ?? ""))).toBe(true);
    });

    describe("words typed on the page", () => {
        const base = { heading_i18n: { en: "Questions", ar: "أسئلة" }, items: [] };
        const cfg = emptyStoreConfigV2();
        const home = cfg.pages.findIndex((p) => p.page_id === "home");
        cfg.pages[home].sections = [{ id: "h1", type: "faq_accordion", enabled: true, base }];
        const line = { section_id: "h1", field_path: "heading_i18n" };
        const patchField = vi.fn();
        const undo = vi.fn();
        const shell = (page: PageId): React.ReactElement => (
            <EditorShell
                tenant={TENANT}
                initialConfig={cfg}
                hasPublished
                builderOverride={makeBuilder({ config: cfg, patchField, undo, active_page: page })}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />
        );
        const say = (from: "onTextTapped" | "onInlineEditCommit" | "onInlineEditEnd", e: object): void => {
            const heard = getBridgeSpies()[from].mock.calls.at(-1)?.[0] as (e: object) => void;
            act(() => heard(e));
        };

        it("are saved in the line they were typed on, even when another page was opened meanwhile", () => {
            setViewportWidth(1440);
            const { rerender } = render(shell("home"));
            say("onTextTapped", { ...line, typable: true });
            expect(getBridgeSpies().openInlineEdit).toHaveBeenCalledWith(
                expect.objectContaining({ ...line, values: base.heading_i18n, scale: expect.any(Number) as number }),
            );
            rerender(shell("cart"));
            say("onInlineEditCommit", { ...line, values: { en: "Asked often" } });
            expect(patchField.mock.calls).toEqual([
                [["pages", home, "sections", 0, "base", "heading_i18n"], { en: "Asked often", ar: "أسئلة" }],
            ]);
            say("onInlineEditEnd", { reverted: false });
            expect(patchField).toHaveBeenCalledTimes(1);
        });

        it("are taken back by Escape: the section holds what it held when the line was opened", () => {
            setViewportWidth(1440);
            render(shell("home"));
            say("onTextTapped", { ...line, typable: true });
            // Escape before anything was saved changes nothing.
            say("onInlineEditEnd", { reverted: true });
            expect(patchField).not.toHaveBeenCalled();

            say("onTextTapped", { ...line, typable: true });
            say("onInlineEditCommit", { ...line, values: { en: "Asked often" } });
            say("onInlineEditEnd", { reverted: true });
            expect(patchField.mock.calls.at(-1)).toEqual([["pages", home, "sections", 0, "base"], base]);
        });

        it("make the browser ask before the tab is closed while the last ones are on their way", () => {
            const { rerender } = render(shell("home"));
            const closing = (): boolean => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
            expect(closing()).toBe(false);
            getBridgeSpies().state = { ready: true, inline_editing: true, unsent_words: true };
            rerender(shell("home"));
            expect(closing()).toBe(true);
            getBridgeSpies().state = { ready: true, inline_editing: true, unsent_words: false };
            rerender(shell("home"));
            expect(closing()).toBe(false);
        });

        it("can be published before they arrive", async () => {
            setViewportWidth(1440);
            const { rerender } = render(shell("home"));
            const publish = (): HTMLButtonElement => screen.getByTestId<HTMLButtonElement>("publish-button");
            expect(publish().disabled).toBe(true);

            getBridgeSpies().state = { ready: true, inline_editing: true, unsent_words: true };
            rerender(shell("home"));
            fireEvent.click(publish());
            expect(await screen.findByTestId("publish-confirm-sheet")).toBeTruthy();
        });

        it("are what the undo arrow takes back, also when it is pressed before they arrive", () => {
            setViewportWidth(1440);
            const { rerender } = render(shell("home"));
            const arrow = (): HTMLButtonElement => screen.getByTestId<HTMLButtonElement>("undo-button");
            expect(arrow().disabled).toBe(true);

            getBridgeSpies().state = { ready: true, inline_editing: true, unsent_words: true };
            rerender(shell("home"));
            fireEvent.click(arrow());
            expect(undo).not.toHaveBeenCalled();

            getBridgeSpies().state = { ready: true, inline_editing: false, unsent_words: false };
            rerender(shell("home"));
            expect(undo).toHaveBeenCalledTimes(1);
        });
    });

    it("opens the footer's form at its layout from each store-health fix that names the footer", async () => {
        // The store has a number and the default footer, whose lockup shows
        // none, so store health asks for a footer layout with a phone line.
        // Its fix opens the footer's own form there, as a click on the
        // footer in the preview does, from the health tab, the publish
        // sheet and the Command Center link alike. Simple mode, as a
        // first-time merchant has it.
        setViewportWidth(1440);
        const cfg = emptyStoreConfigV2();
        cfg.commerce = { ...cfg.commerce, whatsapp_number: "07712345678" };
        const scrolled: HTMLElement[] = [];
        Element.prototype.scrollIntoView = function (this: HTMLElement) {
            scrolled.push(this);
        };
        const open = async (deepLink: { initialSectionId?: string; initialFieldKey?: string }) => {
            scrolled.length = 0;
            const view = render(
                <EditorShell
                    tenant={TENANT}
                    initialConfig={cfg}
                    hasPublished
                    builderOverride={makeBuilder({ config: cfg, has_unpublished_changes: true })}
                    storefrontUrlOverride="http://localhost:3001/s/test-store"
                    initialSystemScreen={null}
                    {...deepLink}
                />,
            );
            await act(async () => {
                await new Promise((r) => setTimeout(r, 30));
            });
            return view;
        };
        const expectFooterFormAtLayout = async () => {
            await act(async () => {
                await new Promise((r) => setTimeout(r, 50));
            });
            expect(screen.getByTestId("sitewide-editor-footer")).toBeTruthy();
            expect(
                scrolled.some((el) => /^auto-form-(?:\w+\.)*layout(?:-|$)/.test(el.dataset.testid ?? "")),
            ).toBe(true);
        };

        // The health tab.
        const fromHealth = await open({});
        fireEvent.click(screen.getByTestId("inspector-tab-health"));
        fireEvent.click(await screen.findByTestId("health-fix-contact_phone_set"));
        await expectFooterFormAtLayout();
        expect(getBridgeSpies().scrollToSection).toHaveBeenCalledWith("__default_footer__");
        fromHealth.unmount();

        // The publish sheet.
        const fromPublish = await open({});
        fireEvent.click(screen.getByTestId("publish-button"));
        fireEvent.click(await screen.findByTestId("publish-confirm-sheet-fix-contact_phone_set"));
        await expectFooterFormAtLayout();
        fromPublish.unmount();

        // The Command Center's link to the fix.
        await open({ initialSectionId: "__default_footer__", initialFieldKey: "layout" });
        await expectFooterFormAtLayout();
    });

    it("reviews a policy section only on a policy page, not on a custom page opened after one", async () => {
        setViewportWidth(1440);
        Element.prototype.scrollIntoView = vi.fn();
        const section = {
            id: "pc1",
            type: "policy_content",
            enabled: true,
            base: { heading_i18n: { en: "About orders" }, body_md_i18n: { en: "Our own words." } },
        };
        const cfg = emptyStoreConfigV2();
        const shipping = cfg.pages.find((p) => p.page_id === "policy_shipping");
        if (!shipping) throw new Error("no shipping page");
        shipping.sections = [structuredClone(section)];
        const custom = { id: "cp1", slug: "orders", title: { en: "Orders" }, sections: [structuredClone(section)] };
        cfg.custom_pages = [custom];
        const open = async (overrides: Partial<UseStoreBuilderV2Return>) => {
            const view = render(
                <EditorShell
                    tenant={TENANT}
                    initialConfig={cfg}
                    hasPublished
                    builderOverride={makeBuilder({ config: cfg, active_page: "policy_shipping", ...overrides })}
                    storefrontUrlOverride="http://localhost:3001/s/test-store"
                    initialSystemScreen={null}
                />,
            );
            await act(async () => {
                await new Promise((r) => setTimeout(r, 30));
            });
            fireEvent.click(screen.getByTestId("section-row-pc1-chevron"));
            return view;
        };

        // On the shipping page the card says the text is the merchant's own.
        const onPolicy = await open({});
        expect(screen.getByTestId("policy-review-card").getAttribute("data-state")).toBe("own");
        onPolicy.unmount();

        // The custom page opened next keeps active_page at policy_shipping;
        // its section is no policy page's: no card, its text in the form.
        await open({ active_custom_page_id: "cp1", active_custom_page: custom });
        expect(screen.queryByTestId("policy-review-card")).toBeNull();
        expect(screen.getByDisplayValue("Our own words.")).toBeTruthy();
    });

    it("offers a page of the merchant's own what the home page is offered", async () => {
        setViewportWidth(1440);
        const cfg = emptyStoreConfigV2();
        const custom = { id: "cp1", slug: "our-story", title: { en: "Our story" }, sections: [] };
        cfg.custom_pages = [custom];
        const open = async (overrides: Partial<UseStoreBuilderV2Return>) => {
            const view = render(
                <EditorShell
                    tenant={TENANT}
                    initialConfig={cfg}
                    hasPublished
                    builderOverride={makeBuilder({ config: cfg, active_page: "product", ...overrides })}
                    storefrontUrlOverride="http://localhost:3001/s/test-store"
                    initialSystemScreen={null}
                />,
            );
            await act(async () => {
                await new Promise((r) => setTimeout(r, 30));
            });
            fireEvent.click(screen.getByTestId("section-list-add"));
            await screen.findByTestId("section-picker-grid");
            return view;
        };

        const onProduct = await open({});
        expect(screen.getByTestId("section-picker-card-product_reviews")).toBeTruthy();
        expect(screen.queryByTestId("section-picker-card-hero_image")).toBeNull();
        expect(screen.queryByTestId("canvas-empty-template")).toBeNull();
        onProduct.unmount();

        // The custom page opened next keeps active_page at product.
        await open({ active_custom_page_id: "cp1", active_custom_page: custom });
        expect(screen.getByTestId("section-picker-card-hero_image")).toBeTruthy();
        expect(screen.queryByTestId("section-picker-card-product_reviews")).toBeNull();
        expect(screen.getByTestId("canvas-empty-template")).toBeTruthy();
    });

    it("on an empty page the store fills, says shoppers see the default and adds it to the page", async () => {
        setViewportWidth(1440);
        const cfg = emptyStoreConfigV2();
        const setConfig = vi.fn();
        const open = async (page: PageId) => {
            const view = render(
                <EditorShell
                    tenant={TENANT}
                    initialConfig={cfg}
                    hasPublished
                    builderOverride={makeBuilder({ config: cfg, active_page: page, setConfig })}
                    storefrontUrlOverride="http://localhost:3001/s/test-store"
                    initialSystemScreen={null}
                />,
            );
            await act(async () => {
                await new Promise((r) => setTimeout(r, 30));
            });
            return view;
        };

        // The thank-you page shows shoppers the order confirmation: the card
        // says so, and its button puts that section on the page.
        const thankYou = await open("checkout_success");
        expect(screen.getByTestId("canvas-empty-state").textContent).toContain("Shoppers see the default here");
        expect(screen.queryByTestId("canvas-empty-add-block")).toBeNull();
        fireEvent.click(screen.getByTestId("canvas-empty-add-defaults"));
        expect(setConfig).toHaveBeenCalledTimes(1);
        const update = setConfig.mock.calls[0]?.[0] as (prev: StoreConfigV2) => StoreConfigV2;
        const added = update(cfg).pages.find((p) => p.page_id === "checkout_success")?.sections ?? [];
        expect(added.map((s) => s.type)).toEqual(["order_confirmation"]);
        // A section of its own, with the words the preview showed.
        expect(added[0]?.id).not.toBe("checkout_success-default-order_confirmation");
        expect(added[0]?.base.heading_i18n).toEqual({ ar: "شكراً على طلبك", en: "Thank you for your order" });
        thankYou.unmount();

        // An empty home page is blank on the store: the card says it is empty.
        await open("home");
        expect(screen.getByTestId("canvas-empty-state").textContent).toContain("This page is empty");
        expect(screen.queryByTestId("canvas-empty-add-defaults")).toBeNull();
        expect(screen.getByTestId("canvas-empty-add-block")).toBeTruthy();
    });

    it("renders the mobile bottom-bar layout at ≤768px and hides the inspector by default", async () => {
        setViewportWidth(390);
        const builder = makeBuilder();
        render(
            <EditorShell
                tenant={TENANT}
                initialConfig={emptyStoreConfigV2()}
                hasPublished
                builderOverride={builder}
                storefrontUrlOverride="http://localhost:3001/s/test-store"
                initialSystemScreen={null}
            />,
        );
        await act(async () => {
            await new Promise((r) => setTimeout(r, 30));
        });
        expect(screen.getByTestId("mobile-editor-shell")).toBeTruthy();
        expect(screen.getByTestId("mobile-editor-bottombar")).toBeTruthy();
        expect(screen.getByTestId("mobile-editor-fab")).toBeTruthy();
        // Inspector rail must not be rendered until the merchant opens
        // the inspector drawer.
        expect(screen.queryByTestId("inspector-rail")).toBeNull();
        // Desktop main grid is not rendered.
        expect(screen.queryByTestId("editor-shell-main")).toBeNull();
    });

    it("opens the setup screens on a phone, and keeps the dense ones for a computer (Fermi B11)", async () => {
        setViewportWidth(390);
        const cases = [
            { screen: "brand_kit", shows: "brand-kit-editor" },
            { screen: "shipping", shows: "shipping-screen" },
            { screen: "versions", shows: "mobile-desktop-only-stub" },
        ] as const;
        for (const c of cases) {
            const { unmount } = render(
                <EditorShell
                    tenant={TENANT}
                    initialConfig={emptyStoreConfigV2()}
                    hasPublished
                    builderOverride={makeBuilder()}
                    storefrontUrlOverride="http://localhost:3001/s/test-store"
                    initialSystemScreen={c.screen}
                />,
            );
            await act(async () => {
                await new Promise((r) => setTimeout(r, 30));
            });
            expect(await screen.findByTestId(c.shows)).toBeTruthy();
            expect(screen.queryByTestId("editor-shell-main")).toBeNull();
            unmount();
        }
    });
});
