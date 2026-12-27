"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Users } from "lucide-react";
import {
    DndContext,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
    type DragStartEvent,
} from "@dnd-kit/core";
import type {
    BrandKit,
    Breakpoint,
    CheckResult,
    PageId,
    PageMeta,
    RuntimeContext,
    SectionInstance,
    StoreConfigV2,
    TrackerChannels,
} from "@scheniders/shared";
import type {
    Product as SectionProduct,
    Category as SectionCategory,
} from "@scheniders/sections";
import { withDefaultSections } from "@scheniders/sections";
import {
    useStoreBuilderV2,
    type UseStoreBuilderV2Return,
} from "@/hooks/use-store-builder-v2";
import {
    useIframeBridge,
    type PreviewPageConfig,
} from "@/hooks/use-iframe-bridge";
import { useStorefrontUrlState } from "@/hooks/use-storefront-url";
import { showUndoToast } from "./undo-toast";
import { useEditorCoEditors } from "@/hooks/use-editor-co-editors";
import { healthContextFor, policyFactsFor, type TenantContactFields } from "@/lib/health-context";
import { getManifestEntry, sectionDisplayName } from "@/lib/sections-manifest";
import { PageTree, getPageLabel, type SettingsSectionId } from "./page-tree";
import { PreviewModal } from "./preview-modal";
import {
    PreviewOverlay,
    type PreviewOverlayAction,
    type PreviewOverlayContextMenu,
} from "./preview-overlay";
import type { LivePreviewContextMenuAction } from "./live-preview-context-menu";
import {
    EMPTY_PREVIEW_AS,
    type PreviewAsState,
} from "./preview-as-controls";
import { BREAKPOINT_WIDTH_PX, PreviewFrame } from "./preview-frame";
import { CanvasSubjectPicker } from "./canvas-subject";
import { sectionTypesInUse } from "./setting-plan";
import { useSectionPresets } from "@/hooks/use-section-presets";
import { templatesForPage } from "@/lib/page-templates";
import { InspectorRail, type InspectorTab } from "./inspector-rail";
import { cn } from "@/lib/utils";
import { OPEN_EDITOR_SCREEN_EVENT, isGuideEditorScreen } from "@/lib/merchant-guide/steps";
import { EditorLocaleProvider } from "@/lib/editor-locale-context";
import { EditorModeProvider, type EditorMode } from "@/lib/editor-mode-context";
import { useGuideSetup, useGuideSetupActive } from "@/components/merchant-guide/guide-setup-store";
import { EditorLinkTargetsProvider } from "@/lib/editor-link-targets-context";
import { EditorStoreLocalesProvider } from "@/lib/editor-store-locales-context";
import { EditorPolicyProvider, type EditorPolicyContextValue } from "@/lib/editor-policy-context";
import { EditorPreviewProvider } from "@/lib/editor-preview-context";
import { EditorShippedSettingsProvider, type ShippedSettings } from "@/lib/editor-shipped-settings-context";
import { inStoreLook, storeLookId } from "@/lib/store-look";
import { useUserPreferences, PREFERENCE_KEYS } from "@/hooks/use-user-preferences";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { runHealthChecks, blockingChecks } from "@scheniders/shared/health-rules";
import { formFieldOf, inlineEditTarget, putBackPatch, typedLinePatch } from "@/lib/inline-edit-target";
import {
    SUPPORTED_LOCALES,
    activePageSections,
    withActivePageSections,
    withActivePageMeta,
    starterPhotosToSwap,
    type EditTarget,
    type StarterPhotoSpot,
} from "@scheniders/shared";
import { useIsMobileEditor } from "@/hooks/use-is-mobile-editor";
import { usePreviewToken } from "@/hooks/use-preview-token";
import { useUndoAfterTyping } from "@/hooks/use-undo-after-typing";
import {
    MobileEditorShell,
    MobileDesktopOnlyStub,
} from "./mobile-editor-shell";
import { SectionEditPanel } from "./section-edit-panel";
import { CanvasTextHint } from "./canvas-text-hint";
import {
    sitewideInstance,
    sitewideLabel,
    slotForSectionId,
    type SitewideSlot,
} from "./sitewide-parts";
import { LazyPart, useLazyPart, warmPart } from "@/components/layout/lazy-part";
import { reportError } from "@/lib/report-error";
import { EditorToolbar } from "./editor-toolbar";
import {
    DraftRecoveryBanner,
    FirstRunBanner,
    ModeElevatedToast,
    ModeIntroPopover,
    PublishSuccessDialog,
    StarterPhotosBanner,
    WelcomeCard,
} from "./editor-banners";
import {
    DEV_PREVIEW_TOKEN,
    buildPreviewUrl,
    canvasPageKey,
    type CanvasSubject,
    deepCloneJson,
    generateSectionId,
    originOf,
} from "@/lib/editor-shell-utils";

/* ─────────────────────────────────────────────────────────────────── */
/* Tenant prop (what the page passes in)                                */
/* ─────────────────────────────────────────────────────────────────── */

/** A tenant passed without its tracker numbers: the preview shows the
 *  lines a store with no number shows. */
/** Every settings screen (~145 kB): downloaded when the first one opens. */
const loadSystemScreens = () => import("./system-screen-router").then((m) => m.SystemScreenRouter);
/** The two windows to choose from, a section and a whole page: downloaded when one first opens. */
const loadSectionPicker = () => import("./section-picker").then((m) => m.SectionPicker);
const loadPageTemplatePicker = () => import("./page-template-picker").then((m) => m.PageTemplatePicker);
/** The merchant's words for each store check: downloaded once a check has something to say. */
const loadCheckWords = () => import("@/lib/health-check-copy").then((m) => m.checkCopyMessage);
/** What goes live with the next publish: downloaded once there is something to publish. */
const loadPublishSheet = () => import("./publish-confirm-sheet").then((m) => m.PublishConfirmSheet);

const NO_TRACKING_CHANNELS: Pick<TrackerChannels, "call" | "whatsapp"> = { call: null, whatsapp: null };

/** The height of a common phone's screen, beside its 390 px width. */
const PHONE_HEIGHT_PX = 844;

export interface EditorShellTenant {
    id: string;
    slug: string;
    business_name: string;
    /** The numbers the storefront's order tracker reaches the store on:
     *  `call` fills `{contact}` and rings, `whatsapp` opens WhatsApp. */
    tracking_channels?: Pick<TrackerChannels, "call" | "whatsapp">;
    /**
     * Tenant-row contact fields the storefront falls back to for its
     * WhatsApp and call numbers (Settings/signup). Health reads them so it
     * never flags a number the store is already showing.
     */
    contact_fields?: TenantContactFields;
}

export interface EditorShellProps {
    tenant: EditorShellTenant;
    initialConfig: StoreConfigV2;
    /**
     * Last-published config (or null if the store has never been
     * published). Used to drive the "Changes since last publish" diff
     * inside `PublishConfirmSheet`. When null, the sheet shows
     * "First publish — everything is new." copy.
     */
    publishedConfig?: StoreConfigV2 | null;
    hasPublished: boolean;
    initiallyDirty?: boolean;
    /** BUG25: published rev at hydration — publish rejects on a stale base. */
    initialRev?: number;
    /** Draft/live revision at hydration: a stale editor merges before it saves or publishes. */
    initialSyncRev?: number;
    /**
     * Short-lived HMAC-signed preview token for the iframe, scoped to this
     * tenant (lib/editor-preview-token.ts); renewed while the editor is
     * open. Optional so tests can omit it (a dev fallback token is used in
     * that case).
     */
    previewToken?: string;
    /** Real catalog data for the inline preview. Empty arrays render empty
     * states; passing them makes product/category sections look real. */
    previewProducts?: SectionProduct[];
    previewCategories?: SectionCategory[];
    /** Test-only — inject a pre-built hook return to bypass live state. */
    builderOverride?: UseStoreBuilderV2Return;
    /** Test-only — override the storefront URL (no live query). */
    storefrontUrlOverride?: string;
    /**
     * Optional callback fired when the merchant clicks "Edit" on a
     * section row. Agent H wires this to open the section edit panel;
     * for now the default just logs.
     */
    onEditSection?: (id: string) => void;
    /**
     * Test-only override for the initial system screen. When omitted,
     * first-time tenants land on the health screen and returning ones
     * land on the live preview.
     */
    initialSystemScreen?: SettingsSectionId | null;
    /**
     * Deep-link target (from the Command Center "Fix"/"Edit" links). On mount
     * the editor switches to this page and, if given, selects + opens the
     * section for editing. See BUG36.
     */
    initialPageId?: PageId | null;
    initialSectionId?: string | null;
    /** With `initialSectionId`: the field to bring into view (health fixes). */
    initialFieldKey?: string | null;
    /** The product the canvas shows on the product page (from its editor). */
    initialProductId?: string | null;
    /**
     * Deep-link the Inspector rail to a specific tab on mount (e.g. the
     * Command Center "SEO" tile opens the per-page SEO tab). Defaults to
     * "blocks". SEO/Health are inspector tabs, not full-screen system
     * screens, so they travel via this prop rather than `?screen=`.
     */
    initialInspectorTab?: InspectorTab | null;
    /**
     * True when the merchant just arrived from the onboarding wizard
     * (?welcome=1) — shows the one-time Arabic welcome card instead of
     * the plain first-run banner.
     */
    initialWelcome?: boolean;
    /** Open the section picker on load (health fix deep-link). */
    initialOpenPicker?: boolean;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Shell                                                                */
/* ─────────────────────────────────────────────────────────────────── */

export function EditorShell(props: EditorShellProps): React.ReactElement {
    const {
        tenant,
        initialConfig,
        publishedConfig,
        hasPublished,
        initiallyDirty,
        initialRev,
        initialSyncRev,
        previewToken,
        previewProducts,
        previewCategories,
        builderOverride,
        storefrontUrlOverride,
        onEditSection,
        initialSystemScreen,
        initialPageId,
        initialSectionId,
        initialFieldKey,
        initialProductId,
        initialInspectorTab,
        initialWelcome,
        initialOpenPicker,
    } = props;

    const activePreviewToken = usePreviewToken(tenant.id, previewToken ?? DEV_PREVIEW_TOKEN);

    // Always call hooks (Rules of Hooks). The override path simply ignores
    // the live builder/url and is intended only for tests.
    const liveBuilder = useStoreBuilderV2({
        tenantId: tenant.id,
        slug: tenant.slug,
        initialConfig,
        hasPublished,
        initiallyDirty,
        initialRev,
        initialSyncRev,
    });
    const liveStorefront = useStorefrontUrlState(tenant.slug, tenant.id);
    const liveStorefrontUrl = liveStorefront.url;
    // An override (tests, stories) is final; the live URL is final once the
    // custom-domain lookup settles, so the iframe never loads a dead host.
    const storefrontResolved = storefrontUrlOverride !== undefined || liveStorefront.resolved;
    const co_editors = useEditorCoEditors(tenant.id);

    const builder = builderOverride ?? liveBuilder;
    const storefrontUrl = storefrontUrlOverride ?? liveStorefrontUrl;

    // Which system screen (if any) replaces the live preview frame.
    // First-time tenants previously landed on the Health screen. With
    // Builder v2 the Inspector rail's Health tab plus the FirstRunBanner
    // surface launch readiness inline, so we open the canvas by default.
    const isFirstTimeTenant = useMemo<boolean>(() => {
        if (!hasPublished) return true;
        const home = initialConfig.pages.find((p) => p.page_id === "home");
        return (home?.sections.length ?? 0) === 0;
    }, [hasPublished, initialConfig]);
    const [system_screen, set_system_screen] = useState<SettingsSectionId | null>(
        initialSystemScreen !== undefined ? initialSystemScreen : null,
    );

    // The merchant guide opens the shop-details screen without reloading the
    // editor (lib/merchant-guide/steps.ts).
    useEffect(() => {
        const onOpen = (event: Event): void => {
            if (!(event instanceof CustomEvent)) return;
            const screen: unknown = event.detail;
            if (isGuideEditorScreen(screen)) set_system_screen(screen);
        };
        window.addEventListener(OPEN_EDITOR_SCREEN_EVENT, onOpen);
        return () => window.removeEventListener(OPEN_EDITOR_SCREEN_EVENT, onOpen);
    }, []);

    // Inspector rail tab (Blocks / Style / SEO / Health). A Command Center
    // deep-link (?tab=) can preselect a tab on mount.
    const [inspector_tab, set_inspector_tab] = useState<InspectorTab>(
        initialInspectorTab ?? "blocks",
    );

    /* ── Simple ⇄ Advanced editor mode ─────────────────────────────── */
    // A per-USER view preference (never data). SSR + first paint always
    // render Simple — the saved preference hydrates after mount, which is
    // safe because Simple is the default for everyone anyway.
    const { getPreference, setPreference, userId } = useUserPreferences();
    const [editor_mode, set_editor_mode_state] = useState<EditorMode>("simple");
    // Deep links can target Advanced-only surfaces (Health fix-actions,
    // Command Center tiles). Honor the intent by elevating for this visit
    // (session-only — the preference is NOT overwritten).
    const deepLinkNeedsAdvanced =
        (initialSystemScreen != null && initialSystemScreen !== "brand_kit") ||
        initialInspectorTab === "seo";
    const [mode_elevated_toast, set_mode_elevated_toast] = useState<boolean>(false);
    // Preferences are USER-scoped; at mount the auth user is often still
    // resolving, so the key reads as `anonymous` and misses the saved
    // value. Re-hydrate whenever userId lands — but never override a
    // choice the merchant made in this session.
    const modeTouchedRef = useRef<boolean>(false);
    const deepLinkElevatedRef = useRef<boolean>(false);
    useEffect(() => {
        if (modeTouchedRef.current) return;
        const saved = getPreference<EditorMode>(PREFERENCE_KEYS.EDITOR_MODE);
        if (saved === "advanced") {
            set_editor_mode_state("advanced");
        } else if (deepLinkNeedsAdvanced && !deepLinkElevatedRef.current) {
            deepLinkElevatedRef.current = true;
            set_editor_mode_state("advanced");
            set_mode_elevated_toast(true);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate on auth landing only
    }, [userId]);
    // The editor's text follows the chosen language, so the page's `lang`
    // must too (screen readers, hyphenation, fonts). Put back on leave.
    // Only `lang` changes: the app stays LTR in every locale.
    useEffect(() => {
        const root = document.documentElement;
        const before = root.lang;
        root.lang = builder.active_locale;
        return () => {
            root.lang = before;
        };
    }, [builder.active_locale]);

    // One-time "what is Advanced?" intro, shown on the first MANUAL switch.
    const [mode_intro_open, set_mode_intro_open] = useState<boolean>(false);

    /* ── Post-wizard welcome card (2.2) ────────────────────────────── */
    // Shown once per tenant when arriving from the wizard (?welcome=1).
    // While open it replaces the first-run banner — one voice at a time.
    const welcomeStorageKey = `schneiders.builder.welcome.dismissed.${tenant.id}`;
    const [welcome_open, set_welcome_open] = useState<boolean>(false);
    useEffect(() => {
        if (!initialWelcome || typeof window === "undefined") return;
        try {
            if (window.localStorage.getItem(welcomeStorageKey) === "true") return;
        } catch {
            /* storage unavailable — still show once this session */
        }
        set_welcome_open(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only
    }, []);
    const dismiss_welcome = useCallback((): void => {
        set_welcome_open(false);
        try {
            if (typeof window !== "undefined") {
                window.localStorage.setItem(welcomeStorageKey, "true");
            }
        } catch {
            /* ignore */
        }
    }, [welcomeStorageKey]);
    const set_editor_mode = useCallback(
        (next: EditorMode): void => {
            modeTouchedRef.current = true;
            set_editor_mode_state(next);
            setPreference(PREFERENCE_KEYS.EDITOR_MODE, next, 0);
            if (next === "advanced") {
                const seen = getPreference<boolean>(
                    PREFERENCE_KEYS.EDITOR_MODE_INTRO_SEEN,
                );
                if (!seen) set_mode_intro_open(true);
            } else {
                // The intro explains Advanced; leaving Advanced closes it
                // (it is not marked seen, so it shows on the next switch).
                set_mode_intro_open(false);
            }
        },
        [getPreference, setPreference],
    );
    const dismiss_mode_intro = useCallback((): void => {
        set_mode_intro_open(false);
        setPreference(PREFERENCE_KEYS.EDITOR_MODE_INTRO_SEEN, true, 0);
    }, [setPreference]);
    // Moving on to a page or a screen answers the intro too; left open, it
    // sat on top of every screen's title.
    const leave_mode_intro = useCallback((): void => {
        if (mode_intro_open) dismiss_mode_intro();
    }, [mode_intro_open, dismiss_mode_intro]);
    // A new shop doing the basics with the setup guide stays in Simple, sees
    // only the screens the basics need, and gets one voice: the guide.
    const setupMode = useGuideSetupActive();
    const effective_mode: EditorMode = setupMode ? "simple" : editor_mode;
    // Simple hides the tablet breakpoint — never leave the canvas stuck on
    // a breakpoint the toolbar can no longer represent.
    useEffect(() => {
        if (effective_mode === "simple" && builder.active_breakpoint === "tablet") {
            builder.set_active_breakpoint("mobile");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- react to mode flips only
    }, [effective_mode]);
    const editorModeCtx = useMemo(
        () => ({ mode: effective_mode, setMode: set_editor_mode }),
        [effective_mode, set_editor_mode],
    );

    // O3: live-activity badges on the Advanced settings buttons, so a
    // running experiment / scheduled change is discoverable from the rail.
    const settingBadges = useMemo<Partial<Record<SettingsSectionId, number>>>(() => {
        const running = builder.config.experiments.filter(
            (e) => e.status === "running",
        ).length;
        return {
            experiments: running,
            // An audience with no rules reaches no one, so it is not live.
            segments: builder.config.segments.filter((sg) => sg.rules.length > 0).length,
            scheduled: builder.config.schedules.length,
        };
    }, [builder.config.experiments, builder.config.segments, builder.config.schedules]);

    // Publish confirm sheet state.
    const [publish_sheet_open, set_publish_sheet_open] = useState<boolean>(false);
    // Post-publish celebration dialog — opened after a successful publish.
    const [publish_success_open, set_publish_success_open] = useState<boolean>(false);
    // True once a publish landed THIS session (keeps the launch-checklist
    // "publish" step honest without a reload).
    const [published_session, set_published_session] = useState<boolean>(false);

    // Section picker open state.
    const [picker_open, set_picker_open] = useState<boolean>(initialOpenPicker === true);
    // When the picker opens via the canvas-side `+` button, stash the
    // insertion index so the dropped section lands at that position.
    // `null` means "append to the end" (the existing default).
    const [picker_insert_at, set_picker_insert_at] = useState<number | null>(
        null,
    );

    // Page-template picker open state.
    const [template_picker_open, set_template_picker_open] = useState<boolean>(false);

    // Section presets (per-tenant library, surfaced in the picker + kebab).
    const sectionPresets = useSectionPresets(tenant.id);
    // Section types the store already shows: on Start they stay addable
    // beside the 20 basic ones (plans phase 2, round 4).
    const sectionTypesOnStore = useMemo(() => sectionTypesInUse(builder.config), [builder.config]);
    const starterPhotoSpots = useMemo(() => starterPhotosToSwap(builder.config), [builder.config]);

    // Currently editing section (null = show the section list panel).
    const [editing_section_id, set_editing_section_id] = useState<string | null>(null);
    /** A field the open section's form should scroll to once (health fix). */
    const [focus_field, set_focus_field] = useState<string | null>(null);
    const clearFocusField = useCallback((): void => set_focus_field(null), []);

    // Currently selected section (click-to-edit overlay highlight).
    const [selected_section_id, set_selected_section_id] = useState<string | null>(null);

    // Open right-click context menu over the iframe preview (null = closed).
    const [preview_context_menu, set_preview_context_menu] =
        useState<PreviewOverlayContextMenu | null>(null);

    // "Preview as" simulator state — drives runtime context to test variants.
    const [preview_as, set_preview_as] = useState<PreviewAsState>(EMPTY_PREVIEW_AS);

    /* ── The canvas's frame ───────────────────────────────────────── */

    // Phone-first shell below 1024px (MobileEditorShell), three panes above.
    const isMobile = useIsMobileEditor();

    // `storefrontUrl` (from useStorefrontUrl) is window-dependent: it resolves
    // to the prod subdomain during SSR (no window) but to localhost:3001 on the
    // client in dev. Emitting it directly makes the iframe `src` (and the Open
    // link) hydrate-mismatch — React keeps the SSR (prod) value and "won't
    // patch it up", so the local-dev preview loads prod + the bridge origin
    // never matches. Gate every storefront URL behind a client-mount flag so
    // SSR and the first client render agree on a placeholder, then swap in the
    // real (client-resolved) URL post-mount.
    const [client_mounted, set_client_mounted] = useState<boolean>(false);
    useEffect(() => {
        set_client_mounted(true);
    }, []);

    /** The product or the category the canvas shows, on the pages that have one. */
    const [canvas_subject, set_canvas_subject] = useState<CanvasSubject>(
        initialProductId ? { product: initialProductId } : {},
    );
    const canvas_page = canvasPageKey(builder.active_page, canvas_subject);

    /** The page at hand: the canvas opens on it, and "Open" shows it in a tab. */
    const previewUrl = useMemo(
        () =>
            client_mounted
                ? buildPreviewUrl(
                      storefrontUrl,
                      tenant.slug,
                      builder.active_page,
                      builder.active_breakpoint,
                      builder.active_locale,
                      activePreviewToken,
                      canvas_subject,
                  )
                : "",
        [
            client_mounted,
            storefrontUrl,
            tenant.slug,
            builder.active_page,
            builder.active_breakpoint,
            builder.active_locale,
            activePreviewToken,
            canvas_subject,
        ],
    );

    // A settings screen takes the canvas away, and the phone layout has its
    // own: each opens a new frame, on the page at hand. While that frame
    // stays, its address does too. What changes later (words, language, width)
    // reaches it by message, and a renewed pass must not reload it.
    const frame_key =
        client_mounted && storefrontResolved && system_screen === null
            ? `${isMobile ? "phone" : "desktop"} ${storefrontUrl}`
            : null;
    const [frame, set_frame] = useState<{ key: string | null; page: string; url: string }>({
        key: null,
        page: canvas_page,
        url: "about:blank",
    });
    if (frame.key !== frame_key) {
        set_frame({ key: frame_key, page: canvas_page, url: frame_key === null ? "about:blank" : previewUrl });
    }

    /* ── Iframe bridge + overlay plumbing ─────────────────────────── */

    const iframe_ref = useRef<HTMLIFrameElement | null>(null);
    const preview_container_ref = useRef<HTMLDivElement | null>(null);
    // True while a spacing-drag is streaming transient configs to the iframe —
    // pauses config-push so the committed config doesn't overwrite the preview.
    const spacing_dragging_ref = useRef<boolean>(false);
    // Trust exactly the origin the preview iframe is loaded from — the
    // tenant's own storefront host, which differs per store.
    const preview_origin = useMemo(() => originOf(storefrontUrl), [storefrontUrl]);
    const bridge = useIframeBridge(iframe_ref, preview_origin, frame.key);
    // `bridge` is a new object on every bridge state change (rects stream in
    // many times a second while the preview scrolls or animates). Effects
    // that post to the iframe depend on these stable callbacks and the
    // specific state fields instead, so their debounce timers are not reset
    // by unrelated rect traffic (that starved live edits for seconds).
    const bridge_ready = bridge.state.ready;
    const bridge_inline_editing = bridge.state.inline_editing;
    const bridge_scroll_y = bridge.state.scroll_y;
    const {
        postPageConfigUpdate,
        postRuntimeUpdate,
        openPage,
        requestAllRects,
        scrollToSection,
        setSelectedSection: postSelectedSection,
    } = bridge;
    const [iframe_bounds, set_iframe_bounds] = useState<DOMRect | null>(null);

    // The page that decides which sections, templates and tabs are offered. A
    // page of the merchant's own holds what the home page can: `active_page`
    // stays at the system page opened before it, and says nothing about it.
    const library_page_id: PageId = builder.active_custom_page ? "home" : builder.active_page;

    // BUG29: pages with no valid templates (category, product, cart…)
    // must not offer "start from a template" — the picker would be empty.
    const hasTemplatesForActivePage = useMemo(
        () => templatesForPage(library_page_id).length > 0,
        [library_page_id],
    );

    /* ── Canvas zoom (A1) ─────────────────────────────────────────── */
    // Default "fit": the page renders at its real device width (desktop
    // 1280) and shrinks to the canvas. The number is the frame's actual
    // on-screen scale, shared by the frame and the click overlay.
    const [zoom_setting, set_zoom_setting] = useState<"fit" | 0.5 | 0.75 | 1>("fit");
    const [canvas_width, set_canvas_width] = useState<number>(0);
    // The frame fills the canvas's height at any zoom.
    const frame_height = iframe_bounds?.height ?? 0;
    const canvas_zoom = useMemo<number>(() => {
        if (zoom_setting !== "fit") return zoom_setting;
        const deviceW = BREAKPOINT_WIDTH_PX[builder.active_breakpoint];
        if (canvas_width <= 0) return 1;
        // 32px = the frame's padding (p-4 both sides); 2px = its border,
        // which sits outside the logical width (box-content).
        const by_width = Math.min(1, (canvas_width - 34) / deviceW);
        if (builder.active_breakpoint !== "mobile" || frame_height <= 0) return by_width;
        // On a low window the phone shrinks a little, so it shows about what
        // a real one does; any smaller and its words are hard to read.
        return Math.min(by_width, Math.max(0.8, frame_height / PHONE_HEIGHT_PX));
    }, [zoom_setting, builder.active_breakpoint, canvas_width, frame_height]);

    // Track the iframe's bounding rect so the overlay can position itself
    // in the editor viewport. We use a ResizeObserver on the iframe plus
    // resize listener on window to keep this fresh.
    useEffect(() => {
        if (typeof window === "undefined") return;
        const iframe = iframe_ref.current;
        const container = preview_container_ref.current;
        if (!iframe || !container) return;
        const update = (): void => {
            const r = iframe.getBoundingClientRect();
            const c = container.getBoundingClientRect();
            // Translate to coords relative to the overlay's parent (the
            // preview container), so the overlay can use absolute pos.
            set_iframe_bounds(
                new DOMRect(r.left - c.left, r.top - c.top, r.width, r.height),
            );
            set_canvas_width(c.width);
        };
        update();
        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            ro = new ResizeObserver(update);
            ro.observe(iframe);
            ro.observe(container);
        }
        window.addEventListener("resize", update);
        // At a fixed zoom wider than the canvas the frame scrolls sideways;
        // scroll doesn't bubble, so listen in the capture phase.
        container.addEventListener("scroll", update, true);
        return () => {
            ro?.disconnect();
            window.removeEventListener("resize", update);
            container.removeEventListener("scroll", update, true);
        };
    }, [frame, builder.active_breakpoint]);

    // UX-09: switching breakpoint resizes the iframe and reflows its content,
    // but the overlay's rects (selection ring, floating toolbar, insert gaps)
    // were measured at the previous width — the ring visibly overflows the new
    // frame. Re-request fresh rects after the reflow settles (two rAFs lets
    // the iframe finish its own layout pass before we measure).
    useEffect(() => {
        if (typeof window === "undefined") return;
        let raf1 = 0;
        let raf2 = 0;
        raf1 = window.requestAnimationFrame(() => {
            raf2 = window.requestAnimationFrame(() => {
                bridge.requestAllRects();
                if (selected_section_id) bridge.requestRect(selected_section_id);
            });
        });
        return () => {
            window.cancelAnimationFrame(raf1);
            window.cancelAnimationFrame(raf2);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- re-measure only on breakpoint flips; selected id is read fresh
    }, [builder.active_breakpoint, bridge]);

    // Subscribe to iframe clicks → mark selected.
    // Site-wide part (top bar / header / footer) open in the Blocks tab.
    const [editing_global, set_editing_global] = useState<SitewideSlot | null>(null);
    const globals_ref = useRef(builder.config.globals);
    useEffect(() => {
        globals_ref.current = builder.config.globals;
    }, [builder.config.globals]);
    const handleGlobalChange = useCallback(
        (slot: SitewideSlot, next: SectionInstance): void => {
            builder.setConfig(
                (prev) => ({ ...prev, globals: { ...prev.globals, [slot]: next } }),
                t(STRINGS.history.edit_section, builder.active_locale),
            );
        },
        [builder],
    );

    useEffect(() => {
        return bridge.onSectionClicked((e) => {
            // A click on the top bar / header / footer opens its site-wide
            // form instead of selecting a page section.
            const slot = slotForSectionId(globals_ref.current, e.section_id);
            if (slot) {
                set_inspector_tab("blocks");
                set_editing_global(slot);
            } else {
                set_editing_global(null);
            }
            set_selected_section_id(e.section_id);
            // When another section's fields are open, follow the click so the
            // panel never shows section A's fields while B is selected. A
            // section still empty asks to be filled: its fields open at once.
            if (e.unfilled) set_inspector_tab("blocks");
            set_editing_section_id((curr) => (curr !== null || e.unfilled ? e.section_id : curr));
        });
    }, [bridge]);

    // Subscribe to iframe right-clicks → select the section + open the menu at
    // the iframe-local coords the bridge reported.
    useEffect(() => {
        return bridge.onContextMenu((e) => {
            set_selected_section_id(e.section_id);
            // The top bar, header and footer can't be duplicated, moved or
            // deleted, so they get no menu; right-click opens their form.
            if (slotForSectionId(globals_ref.current, e.section_id)) return;
            set_preview_context_menu({
                section_id: e.section_id,
                x: e.x,
                y: e.y,
            });
        });
    }, [bridge]);

    // Ask the iframe for every section's rect so the overlay can place the
    // insert-`+` gaps. Re-request (debounced) whenever the section list,
    // page, or breakpoint changes, and on scroll.
    useEffect(() => {
        if (!bridge_ready) return;
        const t = setTimeout(() => requestAllRects(), 150);
        return () => clearTimeout(t);
    }, [
        bridge_ready,
        bridge_scroll_y,
        requestAllRects,
        builder.config,
        builder.active_page,
        builder.active_breakpoint,
    ]);

    // Mirror the editor's selection into the iframe so the bridge knows which
    // section's text is inline-editable and which to outline. Deduped via a
    // ref so we don't re-post on every render; a page that just opened has
    // been told nothing yet.
    const last_posted_selection_ref = useRef<string | null | undefined>(
        undefined,
    );
    useEffect(() => {
        if (!bridge_ready) {
            last_posted_selection_ref.current = undefined;
            return;
        }
        if (last_posted_selection_ref.current === selected_section_id) return;
        last_posted_selection_ref.current = selected_section_id;
        postSelectedSection(selected_section_id);
    }, [selected_section_id, bridge_ready, postSelectedSection]);

    // The page the canvas is currently authoring — a system PageId or a
    // custom page (E4). All section/meta mutations + the iframe preview key
    // off this.
    const editTarget = useMemo<EditTarget>(
        () =>
            builder.active_custom_page_id
                ? { kind: "custom", id: builder.active_custom_page_id }
                : { kind: "system", page_id: builder.active_page },
        [builder.active_custom_page_id, builder.active_page],
    );

    // The active edit target as a PageConfig for the iframe live-renderer.
    // Custom pages are sent with their slug as `page_id` (the renderer treats
    // it as opaque; page-conditioned variants never match a custom slug).
    const activePageConfig = useMemo<PreviewPageConfig | null>(() => {
        if (editTarget.kind === "custom") {
            const cp = builder.active_custom_page;
            return cp
                ? { page_id: cp.slug, sections: cp.sections, meta: cp.meta }
                : null;
        }
        return (
            builder.config.pages.find(
                (p) => p.page_id === editTarget.page_id,
            ) ?? null
        );
    }, [editTarget, builder.config.pages, builder.active_custom_page]);

    const custom_page = builder.active_custom_page;
    const page_label = custom_page
        ? custom_page.title?.[builder.active_locale] || custom_page.title?.en || custom_page.slug
        : getPageLabel(builder.active_page, builder.active_locale);

    // Runtime `page_id` for the iframe — the custom slug when authoring one.
    const activeRuntimePageId: PageId | (string & {}) =
        editTarget.kind === "custom"
            ? (builder.active_custom_page?.slug ?? builder.active_page)
            : builder.active_page;

    /* ── Live preview: push config + runtime to the iframe ─────────── */
    //
    // Webflow / Framer pattern: the editor owns the in-memory config and
    // streams it into the iframe via postMessage. The iframe-side
    // `SchneidersPreviewLiveRenderer` swaps state on each message — no
    // reload required. We debounce (~100ms) so fast typing doesn't
    // hammer postMessage, and we only push when the bridge has emitted
    // `ready` (otherwise the iframe handler isn't mounted yet).
    useEffect(() => {
        if (!bridge_ready) return;
        // While an inline edit is in flight the contenteditable in the iframe
        // is authoritative — pushing a config update would re-render the
        // section and reset the caret. We resume (and push the latest config)
        // when `inline_editing` flips back to false, since it's in the deps.
        if (bridge_inline_editing) return;
        // While a spacing-drag streams transient configs, don't clobber them
        // with the committed config (resumes on the commit's setConfig).
        if (spacing_dragging_ref.current) return;
        const handle = setTimeout(() => {
            if (activePageConfig) {
                postPageConfigUpdate(activePageConfig);
            }
            const runtime: RuntimeContext = {
                page_id: activeRuntimePageId,
                breakpoint: builder.active_breakpoint,
                locale: builder.active_locale,
                audience_segments: preview_as.segments,
                ab_test_arms: preview_as.ab_arms,
                governorate: preview_as.governorate,
                product_id: undefined,
                category_id: undefined,
                now: new Date(),
            };
            postRuntimeUpdate(runtime);
        }, 100);
        return () => clearTimeout(handle);
    }, [
        activePageConfig,
        activeRuntimePageId,
        builder.active_breakpoint,
        builder.active_locale,
        preview_as,
        bridge_ready,
        bridge_inline_editing,
        postPageConfigUpdate,
        postRuntimeUpdate,
    ]);

    // Brand kit → preview, live. The iframe renders the SAVED draft's kit;
    // push the current one whenever it changes or the frame (re)connects,
    // so colour/font edits show before the autosave lands.
    const postBrandKitUpdate = bridge.postBrandKitUpdate;
    useEffect(() => {
        if (!bridge_ready) return;
        const handle = setTimeout(() => {
            postBrandKitUpdate(builder.config.brand_kit);
        }, 100);
        return () => clearTimeout(handle);
    }, [builder.config.brand_kit, bridge_ready, postBrandKitUpdate]);

    // Site-wide sections (promo bar, header, footer) → preview, live, same
    // rule as the brand kit: the frame starts from the saved draft.
    const postGlobalsUpdate = bridge.postGlobalsUpdate;
    useEffect(() => {
        if (!bridge_ready) return;
        // A header or footer line being typed on the page is the page's until
        // it is done: sending it back would write over the other language.
        if (bridge_inline_editing) return;
        const handle = setTimeout(() => {
            postGlobalsUpdate(builder.config.globals);
        }, 100);
        return () => clearTimeout(handle);
    }, [builder.config.globals, bridge_ready, bridge_inline_editing, postGlobalsUpdate]);

    /* ── Page navigation: full reload of the iframe ───────────────── */
    //
    // Another `active_page`, or another product or category on it, needs that
    // page's own server data, so the frame opens its address. Live updates
    // resume once the new page says it is ready.
    const page_in_frame_ref = useRef<string>(frame.page);
    useEffect(() => {
        page_in_frame_ref.current = frame.page;
    }, [frame]);
    useEffect(() => {
        if (frame.key === null || page_in_frame_ref.current === canvas_page) return;
        page_in_frame_ref.current = canvas_page;
        openPage(previewUrl);
    }, [frame, canvas_page, previewUrl, openPage]);

    const handleSelectSetting = useCallback(
        (id: SettingsSectionId): void => {
            leave_mode_intro();
            // Health is hosted inside the Inspector rail's Health tab.
            // Clicking "Health" in the page tree just switches the rail
            // tab — no full-screen replacement.
            if (id === "health") {
                set_system_screen(null);
                set_inspector_tab("health");
                return;
            }
            // Brand Kit retains the existing full-screen path for now —
            // the Inspector's Style tab is a quicker alternative but the
            // full editor is richer.
            if (
                id === "brand_kit" ||
                id === "versions" ||
                id === "scheduled" ||
                id === "segments" ||
                id === "experiments" ||
                id === "i18n" ||
                id === "shipping" ||
                id === "discounts" ||
                id === "bundles" ||
                id === "cart_recovery" ||
                id === "pixels" ||
                id === "loyalty" ||
                id === "order_status" ||
                id === "free_gift" ||
                id === "delivery_times" ||
                id === "kids_sizes" ||
                id === "booking" ||
                id === "finding" ||
                id === "single_product" ||
                id === "template_updates" ||
                id === "custom_pages" ||
                id === "nav" ||
                id === "redirects"
            ) {
                set_system_screen(id);
            } else {
                // All SettingsSectionId members are handled above; this guard
                // turns a future unhandled id into a compile error instead of a
                // silent no-op.
                const _exhaustive: never = id;
                void _exhaustive;
            }
        },
        [leave_mode_intro],
    );

    const handleCloseSystemScreen = useCallback((): void => {
        set_system_screen(null);
    }, []);

    const handleSelectPage = useCallback(
        (page: Parameters<typeof builder.set_active_page>[0]): void => {
            leave_mode_intro();
            set_system_screen(null);
            builder.set_active_page(page);
        },
        [builder, leave_mode_intro],
    );

    // Author a custom page's sections in the canvas (E4). Exits any system
    // screen + clears the section selection so the canvas opens fresh.
    const handleSelectCustomPage = useCallback(
        (id: string): void => {
            set_system_screen(null);
            set_selected_section_id(null);
            set_editing_section_id(null);
            builder.set_active_custom_page_id(id);
        },
        [builder],
    );

    const handleBrandKitChange = useCallback(
        (next: BrandKit): void => {
            builder.setConfig(
                (prev) => ({ ...prev, brand_kit: next }),
                t(STRINGS.history.edit_brand_kit, builder.active_locale),
            );
        },
        [builder],
    );

    /* ── Section list <-> config plumbing ─────────────────────────── */

    const activeSections = useMemo<SectionInstance[]>(
        () => activePageSections(builder.config, editTarget),
        [builder.config, editTarget],
    );
    const active_section_ids = useMemo(() => activeSections.map((s) => s.id), [activeSections]);
    const onProductPage = editTarget.kind === "system" && editTarget.page_id === "product";

    // A system page the store fills by itself while it has no sections (a
    // policy page, the thank-you page): the preview shows those sections as
    // stand-ins nobody can select or edit, since they are not in the config.
    // The empty-page card says so and adds them to the page, where the
    // merchant changes them.
    const defaultSections = useMemo<SectionInstance[]>(
        () =>
            editTarget.kind === "system" && activeSections.length === 0
                ? withDefaultSections({ page_id: editTarget.page_id, sections: [] }).sections
                : [],
        [editTarget, activeSections.length],
    );

    /** Per-page counts → badge in the tree. */
    const sectionCounts = useMemo<Partial<Record<PageId, number>>>(() => {
        const out: Partial<Record<PageId, number>> = {};
        for (const p of builder.config.pages) {
            out[p.page_id] = p.sections.length;
        }
        return out;
    }, [builder.config.pages]);

    const handleSectionsChange = useCallback(
        (next: SectionInstance[]): void => {
            // UX2-12: readable undo history — infer the operation from the
            // shape of the change (all add/delete/reorder/edit flows funnel
            // through here, including the mobile shell and context menu).
            const prevSections = activePageSections(builder.config, editTarget);
            const desc =
                next.length > prevSections.length
                    ? STRINGS.history.add_section
                    : next.length < prevSections.length
                      ? STRINGS.history.delete_section
                      : prevSections.some((s, i) => next[i]?.id !== s.id)
                        ? STRINGS.history.reorder_sections
                        : STRINGS.history.edit_section;
            builder.setConfig(
                (prev) => withActivePageSections(prev, editTarget, () => next),
                t(desc, builder.active_locale),
            );
        },
        [builder, editTarget],
    );

    // The active page's SEO meta (E1) + its update handler.
    const activePageMeta = useMemo(
        () =>
            editTarget.kind === "custom"
                ? builder.active_custom_page?.meta
                : builder.config.pages.find(
                      (p) => p.page_id === editTarget.page_id,
                  )?.meta,
        [editTarget, builder.config.pages, builder.active_custom_page],
    );
    const handlePageMetaChange = useCallback(
        (next: PageMeta): void => {
            builder.setConfig(
                (prev) => withActivePageMeta(prev, editTarget, next),
                t(STRINGS.history.edit_page_seo, builder.active_locale),
            );
        },
        [builder, editTarget],
    );

    /** The look the store wears, which a section joining it takes too. */
    const look_id = useMemo(() => storeLookId(builder.config), [builder.config]);
    const handleAddSection = useCallback(
        (added: SectionInstance, insertAt?: number): void => {
            const instance = inStoreLook(added, look_id);
            const next =
                typeof insertAt === "number" && insertAt >= 0
                    ? (() => {
                          const arr = activeSections.slice();
                          const clamped = Math.min(insertAt, arr.length);
                          arr.splice(clamped, 0, instance);
                          return arr;
                      })()
                    : [...activeSections, instance];
            handleSectionsChange(next);
            // Its form opens, and the list and the canvas go to it.
            set_inspector_tab("blocks");
            set_editing_section_id(instance.id);
            set_selected_section_id(instance.id);
            scrollToSection(instance.id);
            onEditSection?.(instance.id);
        },
        [activeSections, look_id, handleSectionsChange, onEditSection, scrollToSection],
    );

    /* ── Spacing handle commit ─────────────────────────────────── */

    const handleSectionSpacingChange = useCallback(
        (section_id: string, bottom_px: number): void => {
            // Drag committed → resume config-push (the setConfig below re-fires
            // the effect, which posts the committed config to the iframe).
            spacing_dragging_ref.current = false;
            builder.setConfig(
                (prev) =>
                    withActivePageSections(prev, editTarget, (sections) => {
                        const sec_idx = sections.findIndex(
                            (s) => s.id === section_id,
                        );
                        if (sec_idx < 0) return sections;
                        const next = sections.slice();
                        next[sec_idx] = {
                            ...next[sec_idx],
                            spacing: {
                                ...(next[sec_idx].spacing ?? {}),
                                bottom_px,
                            },
                        };
                        return next;
                    }),
                t(STRINGS.history.resize_spacing, builder.active_locale),
            );
        },
        [builder, editTarget],
    );

    // Live spacing-drag feedback: stream a transient page config (selected
    // section's bottom spacing only) to the iframe without committing — the
    // iframe reflows in place; the commit happens on mouseup.
    const handleSpacingPreview = useCallback(
        (section_id: string, bottom_px: number): void => {
            spacing_dragging_ref.current = true;
            if (!activePageConfig) return;
            const nextPage: PreviewPageConfig = {
                ...activePageConfig,
                sections: activePageConfig.sections.map((s) =>
                    s.id === section_id
                        ? { ...s, spacing: { ...(s.spacing ?? {}), bottom_px } }
                        : s,
                ),
            };
            postPageConfigUpdate(nextPage);
        },
        [activePageConfig, postPageConfigUpdate],
    );

    /* ── DnD: picker card → preview insertion ─────────────────── */

    const pointer_sensor = useSensor(PointerSensor, {
        // 10px so existing click handlers aren't hijacked.
        activationConstraint: { distance: 10 },
    });
    const dnd_sensors = useSensors(pointer_sensor);

    // The drag-active value drove LivePreview's canvas drop-zones, which move
    // onto the iframe overlay in step 5; the DnD handlers keep the setter
    // wired meanwhile so re-enabling it is a one-line change.
    const [, set_picker_drag_active] = useState<boolean>(false);
    const dragged_manifest_type_ref = useRef<string | null>(null);

    const handleDndDragStart = useCallback((e: DragStartEvent): void => {
        const data = e.active.data.current as
            | { sectionType?: string; manifestType?: string }
            | undefined;
        const t = data?.manifestType ?? data?.sectionType ?? null;
        if (!t) return;
        dragged_manifest_type_ref.current = t;
        set_picker_drag_active(true);
    }, []);

    const handleDndDragCancel = useCallback((): void => {
        dragged_manifest_type_ref.current = null;
        set_picker_drag_active(false);
    }, []);

    const handleDndDragEnd = useCallback(
        (e: DragEndEvent): void => {
            const t = dragged_manifest_type_ref.current;
            dragged_manifest_type_ref.current = null;
            set_picker_drag_active(false);
            if (!t) return;
            const overData = e.over?.data.current as
                | { insertAt?: number }
                | undefined;
            if (!e.over || typeof overData?.insertAt !== "number") return;
            const entry = getManifestEntry(t);
            if (!entry) return;
            // Build the instance the same way the picker would.
            const instance: SectionInstance = {
                id:
                    typeof crypto !== "undefined" &&
                    typeof crypto.randomUUID === "function"
                        ? crypto.randomUUID()
                        : `sec_${Date.now().toString(36)}_${Math.random()
                              .toString(36)
                              .slice(2, 10)}`,
                type: entry.type,
                enabled: true,
                base: JSON.parse(JSON.stringify(entry.defaultProps)) as Record<
                    string,
                    unknown
                >,
                label: "",
            };
            handleAddSection(instance, overData.insertAt);
            // Close the picker on successful drop.
            set_picker_open(false);
        },
        [handleAddSection],
    );

    /** Open a section's form: a page section's in the section list, the
     *  top bar's, header's or footer's in its site-wide form, as a click on
     *  it in the preview does. A store-health fix and a Command Center link
     *  open their section through this too. */
    const handleEditSection = useCallback(
        (id: string): void => {
            const slot = slotForSectionId(globals_ref.current, id);
            if (slot) {
                set_inspector_tab("blocks");
                set_editing_global(slot);
                return;
            }
            // An open site-wide form takes the section list's place.
            set_editing_global(null);
            set_editing_section_id(id);
            onEditSection?.(id);
        },
        [onEditSection],
    );

    /** Open (or close) a site-wide part's form from the inspector strip.
     *  Opening also selects it in the preview and scrolls there, like a
     *  page section row does. */
    const handleEditGlobal = useCallback(
        (slot: SitewideSlot | null): void => {
            set_editing_global(slot);
            if (!slot) return;
            const id = sitewideInstance(globals_ref.current, slot)?.id;
            if (!id) return;
            set_selected_section_id(id);
            bridge.scrollToSection(id);
            bridge.requestRect(id);
        },
        [bridge],
    );

    const handleApplyTemplate = useCallback(
        (sections: SectionInstance[]): void => {
            // Replace the current page's sections wholesale. The picker
            // warned the merchant; the toast lets them put the old ones back.
            const previous = activePageSections(builder.config, editTarget);
            handleSectionsChange(sections.map((s) => inStoreLook(s, look_id)));
            set_editing_section_id(null);
            set_selected_section_id(null);
            if (previous.length === 0) return;
            showUndoToast({
                title: t(STRINGS.page_template.toast_applied, builder.active_locale),
                hint: t(STRINGS.page_template.toast_applied_hint, builder.active_locale),
                restoreLabel: t(STRINGS.page_template.toast_restore, builder.active_locale),
                onRestore: () => handleSectionsChange(previous),
            });
        },
        [handleSectionsChange, builder.config, builder.active_locale, editTarget, look_id],
    );

    const handleSaveSectionAsPreset = useCallback(
        async (id: string, presetName: string): Promise<void> => {
            const section = activeSections.find((s) => s.id === id);
            if (!section) return;
            await sectionPresets.create(presetName, section);
        },
        [activeSections, sectionPresets],
    );

    const handleDeletePreset = useCallback(
        async (id: string): Promise<void> => {
            await sectionPresets.remove(id);
        },
        [sectionPresets],
    );

    /** Toggle inline expansion of a section row inside the Inspector.
     *  Opening a row also selects that section and scrolls the canvas to
     *  it, so the merchant always sees the section whose fields they edit. */
    const handleToggleExpanded = useCallback(
        (id: string): void => {
            const opening = editing_section_id !== id;
            set_editing_section_id(opening ? id : null);
            if (opening) {
                set_selected_section_id(id);
                bridge.scrollToSection(id);
                bridge.requestRect(id);
            }
            onEditSection?.(id);
        },
        [bridge, editing_section_id, onEditSection],
    );

    /* ── Overlay → config mutations ────────────────────────────── */

    const handleOverlayDelete = useCallback(
        (id: string): void => {
            handleSectionsChange(activeSections.filter((s) => s.id !== id));
            set_selected_section_id((curr) => (curr === id ? null : curr));
            if (editing_section_id === id) set_editing_section_id(null);
        },
        [activeSections, editing_section_id, handleSectionsChange],
    );

    /* ── Writing on the page itself ───────────────────────────────── */
    //
    // A line tapped in the preview opens there with its words, and what is
    // typed comes back here, to be saved as one field (`patchField`) rather
    // than the whole 50–100KB config on a slow network.
    //
    // The open line is remembered with its page: the last words arrive after
    // the click that ended the typing, which may have opened another page.
    const open_line_ref = useRef<{
        target: EditTarget;
        section_id: string;
        /** The section as stored when the line was opened, for Escape. */
        stored: Record<string, unknown>;
        saved: boolean;
    } | null>(null);
    const { onTextTapped, openInlineEdit, onInlineEditCommit, onInlineEditEnd } = bridge;
    const { config: shop_config, patchField, active_locale: page_locale } = builder;
    useEffect(() => {
        return onTextTapped(({ section_id, field_path, typable }) => {
            const line = typable ? inlineEditTarget(shop_config, editTarget, section_id, field_path) : null;
            if (!line) {
                // Not a line to type on the page (inlineEditTarget says
                // when), so the tap opens its field in the form.
                set_inspector_tab("blocks");
                handleEditSection(section_id);
                set_focus_field(formFieldOf(field_path));
                return;
            }
            open_line_ref.current = { target: editTarget, section_id, stored: line.stored, saved: false };
            const others = SUPPORTED_LOCALES.filter(
                (l) =>
                    l !== page_locale &&
                    (l === shop_config.default_locale || (shop_config.enabled_locales ?? []).includes(l)),
            );
            openInlineEdit({
                section_id,
                field_path,
                locale: page_locale,
                locales: [page_locale, ...others],
                values: line.values,
                labels: {
                    done: t(STRINGS.canvas_text.done, page_locale),
                    undo: t(STRINGS.canvas_text.put_back, page_locale),
                },
                scale: canvas_zoom,
            });
        });
    }, [onTextTapped, openInlineEdit, handleEditSection, shop_config, page_locale, editTarget, canvas_zoom]);

    useEffect(() => {
        return onInlineEditCommit((typed) => {
            const open = open_line_ref.current;
            const patch = typedLinePatch(shop_config, open?.target ?? editTarget, typed);
            if (!patch) return;
            if (open) open.saved = true;
            patchField(patch.path, patch.value);
        });
    }, [onInlineEditCommit, patchField, shop_config, editTarget]);

    useEffect(() => {
        return onInlineEditEnd(({ reverted }) => {
            const open = open_line_ref.current;
            open_line_ref.current = null;
            if (!reverted || !open?.saved) return;
            const patch = putBackPatch(shop_config, open.target, open.section_id, open.stored);
            if (patch) patchField(patch.path, patch.value);
        });
    }, [onInlineEditEnd, patchField, shop_config]);

    // Words typed on the page come over after a pause. The undo arrow waits for
    // them, Publish counts them as a change, and closing the tab before that
    // would lose them, so the browser asks first.
    const unsent_words = bridge.state.unsent_words;
    const history = useUndoAfterTyping(builder, unsent_words);
    useEffect(() => {
        if (!unsent_words) return;
        const ask = (e: BeforeUnloadEvent): void => {
            e.preventDefault();
            // Older browsers ask only when this is set.
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", ask);
        return () => window.removeEventListener("beforeunload", ask);
    }, [unsent_words]);

    const handleAddVariant = useCallback(
        (section_id: string): void => {
            set_editing_section_id(section_id);
            onEditSection?.(section_id);
        },
        [onEditSection],
    );

    const handleOverlayAction = useCallback(
        (action: PreviewOverlayAction): void => {
            const idx = activeSections.findIndex((s) => s.id === action.section_id);
            if (idx < 0) return;
            if (action.kind === "duplicate") {
                const source = activeSections[idx];
                const clone: SectionInstance = {
                    ...source,
                    id: generateSectionId(),
                    base: deepCloneJson(source.base),
                    variants: source.variants
                        ? source.variants.map((v) => ({
                              ...v,
                              override: deepCloneJson(v.override),
                          }))
                        : undefined,
                };
                const next = [...activeSections];
                next.splice(idx + 1, 0, clone);
                handleSectionsChange(next);
                return;
            }
            if (action.kind === "up") {
                if (idx === 0) return;
                const next = [...activeSections];
                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                handleSectionsChange(next);
                return;
            }
            if (action.kind === "down") {
                if (idx >= activeSections.length - 1) return;
                const next = [...activeSections];
                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                handleSectionsChange(next);
                return;
            }
        },
        [activeSections, handleSectionsChange],
    );

    /* ── Preview context-menu actions ──────────────────────────── */

    const closePreviewContextMenu = useCallback((): void => {
        set_preview_context_menu(null);
    }, []);

    const handlePreviewContextMenuAction = useCallback(
        (action: LivePreviewContextMenuAction): void => {
            const id = preview_context_menu?.section_id;
            set_preview_context_menu(null);
            if (!id) return;
            switch (action) {
                case "edit":
                    handleEditSection(id);
                    break;
                case "duplicate":
                    handleOverlayAction({ kind: "duplicate", section_id: id });
                    break;
                case "up":
                    handleOverlayAction({ kind: "up", section_id: id });
                    break;
                case "down":
                    handleOverlayAction({ kind: "down", section_id: id });
                    break;
                case "add_variant":
                    handleAddVariant(id);
                    break;
                case "delete":
                    handleOverlayDelete(id);
                    break;
            }
        },
        [
            preview_context_menu,
            handleEditSection,
            handleOverlayAction,
            handleAddVariant,
            handleOverlayDelete,
        ],
    );

    /* ── Section selection scroll-sync helpers ─────────────────── */

    const section_row_refs = useRef<Map<string, HTMLElement | null>>(new Map());
    const registerSectionRow = useCallback(
        (id: string, el: HTMLElement | null): void => {
            if (el === null) section_row_refs.current.delete(id);
            else section_row_refs.current.set(id, el);
        },
        [],
    );

    // Scroll the section-list row into view whenever the in-iframe
    // selection changes.
    useEffect(() => {
        if (!selected_section_id) return;
        const el = section_row_refs.current.get(selected_section_id);
        el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, [selected_section_id]);

    const handleSelectFromList = useCallback(
        (id: string): void => {
            set_selected_section_id(id);
            bridge.scrollToSection(id);
            bridge.requestRect(id);
        },
        [bridge],
    );

    // Resolve a friendly label for the selected section (for the toolbar).
    // Site-wide part (top bar / header / footer) the selection points at.
    const selected_slot = useMemo<SitewideSlot | null>(
        () => slotForSectionId(builder.config.globals, selected_section_id),
        [builder.config.globals, selected_section_id],
    );

    const selected_section_label = useMemo<string | null>(() => {
        if (!selected_section_id) return null;
        if (selected_slot) return sitewideLabel(selected_slot, builder.active_locale);
        const s = activeSections.find((x) => x.id === selected_section_id);
        if (!s) return null;
        if (s.label?.trim()) return s.label;
        const manifest = getManifestEntry(s.type);
        return manifest ? sectionDisplayName(manifest, builder.active_locale) : s.type;
    }, [activeSections, selected_section_id, selected_slot, builder.active_locale]);

    // Current bottom spacing of the selected section — seeds the drag handle.
    const selected_spacing_bottom_px = useMemo<number>(() => {
        if (!selected_section_id) return 0;
        const s = activeSections.find((x) => x.id === selected_section_id);
        return s?.spacing?.bottom_px ?? 0;
    }, [activeSections, selected_section_id]);

    // Build the `_preview` URL for any device — the PreviewModal swaps the
    // breakpoint while keeping the current page/locale/token.
    const makePreviewUrl = useCallback(
        (bp: Breakpoint): string =>
            buildPreviewUrl(
                storefrontUrl,
                tenant.slug,
                builder.active_page,
                bp,
                builder.active_locale,
                activePreviewToken,
                canvas_subject,
            ),
        [
            storefrontUrl,
            tenant.slug,
            builder.active_page,
            builder.active_locale,
            activePreviewToken,
            canvas_subject,
        ],
    );
    const [preview_modal_open, set_preview_modal_open] = useState(false);

    const healthContext = useMemo(
        () =>
            tenant.contact_fields
                ? healthContextFor(tenant.contact_fields, builder.config)
                : undefined,
        [tenant.contact_fields, builder.config],
    );
    const healthReport = useMemo(
        () => runHealthChecks(builder.config, healthContext),
        [builder.config, healthContext],
    );
    // The facts the policy pages are written from, for the policy section's
    // review card (the same the storefront reads, from the config edited).
    // The page is the one being edited: opening a custom page keeps
    // `active_page` at the system page opened before it, and a custom page
    // is never a policy page (the storefront renders it under its slug).
    const policyContext = useMemo<EditorPolicyContextValue>(
        () => ({
            pageId: editTarget.kind === "custom" ? null : editTarget.page_id,
            facts: policyFactsFor(tenant, builder.config),
        }),
        [editTarget, tenant, builder.config],
    );
    // The templates are heavy and only a reset needs them, so they load then.
    const shippedSettings = useCallback<ShippedSettings>(
        async (section_id) => {
            const { shippedBase } = await import("@/lib/store-templates/upgrade");
            return shippedBase(builder.config, section_id);
        },
        [builder.config],
    );
    const healthBlocking = useMemo(
        () => blockingChecks(healthReport),
        [healthReport],
    );
    // The publish sheet lists every open check, the same set Store Health
    // and the hub count, so it never says "nothing to fix" while they don't.
    const healthOpen = useMemo(
        () => healthReport.checks.filter((c) => c.status !== "pass"),
        [healthReport],
    );
    // Health no longer blocks publish — surfaced via PublishConfirmSheet.
    const publishDisabled = !builder.has_unpublished_changes && !unsent_words;
    useEffect(() => {
        if (!publishDisabled) warmPart(loadPublishSheet);
    }, [publishDisabled]);
    // The setup guide's delivery prices walk ends once the new prices are live.
    const setGuideUnpublished = useGuideSetup((s) => s.setEditorUnpublished);
    useEffect(() => {
        setGuideUnpublished(builder.has_unpublished_changes);
    }, [builder.has_unpublished_changes, setGuideUnpublished]);
    useEffect(() => () => setGuideUnpublished(null), [setGuideUnpublished]);
    const publishBusy = builder.is_publishing;
    // Health does NOT block publishing — these warnings are surfaced
    // (non-blocking) in the PublishConfirmSheet. The tooltip copy must say so,
    // otherwise it contradicts the enabled Publish button.
    const { part: checkWords } = useLazyPart(loadCheckWords, healthBlocking.length > 0, reportError);
    const publishBlockedReason = useMemo<string | null>(() => {
        if (healthBlocking.length === 0 || !checkWords) return null;
        // Localized merchant copy per check (UX2-05) — shared with the
        // Health screen and publish sheet via lib/health-check-copy.
        const messages = healthBlocking
            .slice(0, 3)
            .map((c) => checkWords(c.id, c.message ?? c.id, builder.active_locale, c.status, c.reason));
        const more =
            healthBlocking.length > 3
                ? tFormat(STRINGS.publish.blocked_tooltip_more, builder.active_locale, {
                      n: healthBlocking.length - 3,
                  })
                : "";
        return (
            tFormat(STRINGS.publish.blocked_tooltip, builder.active_locale, {
                n: healthBlocking.length,
                // Arabic and Kurdish take the Arabic semicolon; English its own.
                list: messages.join(builder.active_locale === "en" ? "; " : "؛ "),
            }) + more
        );
    }, [healthBlocking, checkWords, builder.active_locale]);

    // The setup guide's pill sits at the canvas's bottom-left corner, where the
    // zoom pill is: lift it above the zoom pill while that pill is on screen.
    const setGuideBottomInset = useGuideSetup((s) => s.setBottomInset);
    const zoomPillRef = useCallback(
        (el: HTMLDivElement | null) => {
            setGuideBottomInset(el ? Math.ceil(window.innerHeight - el.getBoundingClientRect().top) : 0);
        },
        [setGuideBottomInset],
    );

    // Render-prop used by the mobile inspector drawer to lazily mount
    // SectionEditPanel for the currently-edited section. Hoisted here so
    // we reuse the shell's `activeSections` slice + `onChange` plumbing.
    const renderMobileEditPanel = useCallback(
        (sectionId: string): React.ReactNode => {
            const section = activeSections.find((s) => s.id === sectionId);
            if (!section) return null;
            return (
                <SectionEditPanel
                    instance={section}
                    onChange={(next) => {
                        const idx = activeSections.findIndex(
                            (s) => s.id === sectionId,
                        );
                        if (idx < 0) return;
                        const arr = activeSections.slice();
                        arr[idx] = next;
                        handleSectionsChange(arr);
                    }}
                    onClose={() => set_editing_section_id(null)}
                    tenantId={tenant.id}
                    experiments={builder.config.experiments}
                    segments={builder.config.segments}
                    activeLocale={builder.active_locale}
                    activeBreakpoint={builder.active_breakpoint}
                    inline
                    focusField={section.id === editing_section_id ? focus_field : null}
                    onFocusFieldDone={clearFocusField}
                />
            );
        },
        [
            activeSections,
            builder.active_locale,
            builder.config.experiments,
            builder.config.segments,
            handleSectionsChange,
            tenant.id,
            editing_section_id,
            focus_field,
            clearFocusField,
        ],
    );

    // Publish ALWAYS opens the confirm sheet — no silent ship.
    // When there are no blocking health checks the sheet still surfaces
    // the "what's changing" diff so the merchant sees what they're
    // about to push live, plus an "All clear" empty state for the
    // health list. When checks block, the sheet routes the merchant to
    // each Fix deep-link via PublishConfirmSheet's fix_action prop.
    // A new shop on the setup guide's last step opens from the guide's own
    // card, which shows what goes live, instead of this sheet of tips (Ali,
    // 29 Nov). The card publishes through a ref, so it always ships the
    // config as it is when the merchant presses «افتح المحل».
    const guideStep = useGuideSetup((s) => s.step);
    const setGuideOpenRequest = useGuideSetup((s) => s.setOpenRequest);
    const publishRef = useRef(builder.publish);
    useEffect(() => {
        publishRef.current = builder.publish;
    }, [builder.publish]);
    useEffect(() => () => setGuideOpenRequest(null), [setGuideOpenRequest]);
    const handleOpenPublishSheet = useCallback((): void => {
        if (guideStep === "open") {
            const identity = builder.config.brand_kit?.identity;
            setGuideOpenRequest({
                name: identity?.name?.trim() ?? "",
                logoUrl: identity?.logo_url?.trim() ?? "",
                publish: async () => {
                    const ok = await publishRef.current();
                    if (ok) set_published_session(true);
                    return ok;
                },
            });
            return;
        }
        set_publish_sheet_open(true);
    }, [guideStep, builder.config, setGuideOpenRequest]);

    const handlePublishAnyway = useCallback(async (): Promise<void> => {
        // Keep the sheet open until we know the publish landed — on failure it
        // stays open so the Publish button doubles as Retry (the sheet surfaces
        // the error via builder.save_state).
        const ok = await builder.publish();
        if (ok) {
            set_publish_sheet_open(false);
            set_publish_success_open(true);
            set_published_session(true);
        }
    }, [builder]);

    const handlePublishJumpToFix = useCallback(
        (fix: NonNullable<CheckResult["fix_action"]>): void => {
            set_publish_sheet_open(false);
            const go = fix.go_to;
            if (go.kind === "settings") {
                if (go.key === "health") {
                    set_system_screen(null);
                    set_inspector_tab("health");
                } else {
                    set_system_screen(go.key);
                }
                return;
            }
            if (go.kind === "page") {
                set_system_screen(null);
                builder.set_active_page(go.page_id);
                if (go.tab === "seo") set_inspector_tab("seo");
                return;
            }
            if (go.kind === "section") {
                set_system_screen(null);
                builder.set_active_page(go.page_id);
                set_selected_section_id(go.section_id);
                handleEditSection(go.section_id);
                set_focus_field(go.field ?? null);
                bridge.scrollToSection(go.section_id);
                return;
            }
            if (go.kind === "external") {
                if (typeof window !== "undefined") {
                    window.open(go.href, "_blank", "noopener,noreferrer");
                }
            }
        },
        [builder, bridge, handleEditSection],
    );

    const handleSwapStarterPhoto = useCallback(
        (spot: StarterPhotoSpot): void => {
            handlePublishJumpToFix({
                label: "",
                go_to: { kind: "section", page_id: spot.page_id, section_id: spot.section_id, field: spot.field },
            });
        },
        [handlePublishJumpToFix],
    );

    // Apply a Command Center deep-link (?page=/&section=) once on mount, so a
    // "Fix"/"Edit" click lands on the exact page/section instead of the default.
    const deepLinkAppliedRef = useRef(false);
    useEffect(() => {
        if (deepLinkAppliedRef.current) return;
        deepLinkAppliedRef.current = true;
        if (initialPageId) builder.set_active_page(initialPageId);
        if (initialSectionId) {
            set_selected_section_id(initialSectionId);
            handleEditSection(initialSectionId);
            set_focus_field(initialFieldKey ?? null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the deep link applies once on mount
    }, []);

    // The open settings screen, shared by the desktop canvas and the phone view.
    const store_preview = useMemo(
        () =>
            client_mounted && storefrontResolved
                ? { storefrontUrl, slug: tenant.slug, token: activePreviewToken }
                : undefined,
        [client_mounted, storefrontResolved, storefrontUrl, tenant.slug, activePreviewToken],
    );

    const publishSheet = (
        <LazyPart
            load={loadPublishSheet}
            when={publish_sheet_open}
            props={{
                open: publish_sheet_open,
                openChecks: healthOpen,
                onClose: () => set_publish_sheet_open(false),
                onPublishAnyway: handlePublishAnyway,
                onJumpToFix: handlePublishJumpToFix,
                busy: publishBusy,
                error: builder.publish_error,
                config: builder.config,
                publishedConfig: publishedConfig ?? null,
            }}
            onFail={() => set_publish_sheet_open(false)}
        />
    );

    const systemScreenView =
        system_screen === null ? null : (
            <LazyPart
                load={loadSystemScreens}
                when
                props={{
                    screen: system_screen,
                    builder,
                    tenantId: tenant.id,
                    trackingChannels: tenant.tracking_channels ?? NO_TRACKING_CHANNELS,
                    preview: store_preview,
                    onClose: handleCloseSystemScreen,
                    onBrandKitChange: handleBrandKitChange,
                    onSelectCustomPage: handleSelectCustomPage,
                    onI18nSelectPage: (page) => {
                        set_system_screen(null);
                        builder.set_active_page(page);
                    },
                    onI18nSelectSection: (page, section_id) => {
                        set_system_screen(null);
                        builder.set_active_page(page);
                        set_selected_section_id(section_id);
                        set_editing_section_id(section_id);
                    },
                }}
                onFail={handleCloseSystemScreen}
            />
        );

    // The setup screens open on phones too, so a new shop can finish its
    // basics there (shop name and logo, delivery prices). Both lay out in
    // one column below 1024px.
    const PHONE_SETTINGS: readonly SettingsSectionId[] = ["brand_kit", "shipping"];
    // Pages handled by desktop-only stubs on mobile (don't try to render
    // dense screens at 390px).
    const DESKTOP_ONLY_SETTINGS: readonly SettingsSectionId[] = [
        "experiments",
        "segments",
        "scheduled",
        "versions",
        "i18n",
        "discounts",
        "bundles",
        "cart_recovery",
        "pixels",
        "loyalty",
        "order_status",
        "free_gift",
        "delivery_times",
        "kids_sizes",
        "booking",
        "finding",
        "single_product",
        "template_updates",
        "custom_pages",
        "nav",
        "redirects",
    ] as const;

    if (isMobile) {
        return (
            <EditorLocaleProvider value={builder.active_locale}>
            <EditorModeProvider value={editorModeCtx}>
            <EditorLinkTargetsProvider customPages={builder.config.custom_pages} sections={selected_slot ? undefined : activeSections} locale={builder.active_locale}>
            <EditorStoreLocalesProvider
                defaultLocale={builder.config.default_locale}
                enabledLocales={builder.config.enabled_locales}
            >
            <EditorPolicyProvider value={policyContext}>
            <EditorShippedSettingsProvider value={shippedSettings}>
            <EditorPreviewProvider sections={activeSections} onProductPage={onProductPage} rects={bridge.state.all_rects}>
            <DndContext
                sensors={dnd_sensors}
                onDragStart={handleDndDragStart}
                onDragEnd={handleDndDragEnd}
                onDragCancel={handleDndDragCancel}
            >
                {builder.recoverable_backup && (
                    <DraftRecoveryBanner
                        backup={builder.recoverable_backup}
                        onRestore={builder.restore_backup}
                        onDismiss={builder.dismiss_backup}
                    />
                )}
                {system_screen && PHONE_SETTINGS.includes(system_screen) ? (
                    <div
                        data-testid="editor-shell-v2"
                        className="flex h-full flex-col bg-background"
                    >
                        {systemScreenView}
                    </div>
                ) : system_screen && DESKTOP_ONLY_SETTINGS.includes(system_screen) ? (
                    <div
                        data-testid="editor-shell-v2"
                        className="flex h-full flex-col bg-background"
                    >
                        <MobileDesktopOnlyStub
                            settingId={system_screen}
                            onClose={handleCloseSystemScreen}
                        />
                    </div>
                ) : (
                    <MobileEditorShell
                        tenant={tenant}
                        builder={builder}
                        history={history}
                        activeSections={activeSections}
                        sectionCounts={sectionCounts}
                        onSectionsChange={handleSectionsChange}
                        onAddSectionFab={() => {
                            set_picker_insert_at(null);
                            set_picker_open(true);
                        }}
                        onStartFromTemplate={() => set_template_picker_open(true)}
                        onSaveAsPreset={(id, name) => {
                            void handleSaveSectionAsPreset(id, name);
                        }}
                        selectedSectionId={selected_section_id}
                        onSelectSection={set_selected_section_id}
                        editingSectionId={editing_section_id}
                        onToggleExpanded={handleToggleExpanded}
                        onSelectPage={handleSelectPage}
                        onSelectSetting={handleSelectSetting}
                        onJumpToSection={(page, section_id) => {
                            set_system_screen(null);
                            builder.set_active_page(page);
                            set_selected_section_id(section_id);
                            set_editing_section_id(section_id);
                        }}
                        previewProducts={previewProducts}
                        previewCategories={previewCategories}
                        previewAs={preview_as}
                        onChangePreviewAs={set_preview_as}
                        onAddVariant={handleAddVariant}
                        onOverlayDelete={handleOverlayDelete}
                        onOverlayAction={(kind, section_id) =>
                            handleOverlayAction({ kind, section_id })
                        }
                        onSpacingChange={handleSectionSpacingChange}
                        onEditSectionFromCanvas={handleEditSection}
                        onPublish={handleOpenPublishSheet}
                        publishDisabled={publishDisabled}
                        publishBusy={publishBusy}
                        publishBlockedReason={publishBlockedReason}
                        isFirstTimeTenant={isFirstTimeTenant}
                        onAddAtIndex={(insertAt) => {
                            set_picker_insert_at(insertAt);
                            set_picker_open(true);
                        }}
                        renderEditPanel={renderMobileEditPanel}
                        renderPreview={(onEditRequest) => (
                            <div
                                ref={preview_container_ref}
                                className="relative flex flex-1 overflow-hidden"
                            >
                                <PreviewFrame
                                    ref={iframe_ref}
                                    url={frame.url}
                                    breakpoint="mobile"
                                />
                                <PreviewOverlay
                                    bridge={bridge}
                                    selected_section_id={selected_section_id}
                                    selected_section_label={selected_section_label}
                                    selected_is_sitewide={selected_slot !== null}
                                    onEditRequest={onEditRequest}
                                    onDeleteRequest={handleOverlayDelete}
                                    onAction={handleOverlayAction}
                                    iframeBounds={iframe_bounds}
                                    contextMenu={preview_context_menu}
                                    onContextMenuClose={closePreviewContextMenu}
                                    onContextMenuAction={handlePreviewContextMenuAction}
                                />
                            </div>
                        )}
                        brandKit={builder.config.brand_kit}
                        onChangeBrandKit={handleBrandKitChange}
                        experiments={builder.config.experiments}
                        segments={builder.config.segments}
                        config={builder.config}
                    />
                )}

                {/* Section picker overlay (full-screen on mobile via its own breakpoints) */}
                <LazyPart
                    load={loadSectionPicker}
                    when={picker_open}
                    props={{
                        open: picker_open,
                        onClose: () => {
                            set_picker_open(false);
                            set_picker_insert_at(null);
                        },
                        pageId: library_page_id,
                        pageLabel: page_label,
                        storefrontUrl,
                        preview: store_preview,
                        lookId: look_id,
                        onAdd: (instance) => {
                            handleAddSection(instance, picker_insert_at ?? undefined);
                            set_picker_insert_at(null);
                        },
                        presets: sectionPresets.presets,
                        typesInUse: sectionTypesOnStore,
                        onDeletePreset: (id) => {
                            void handleDeletePreset(id);
                        },
                    }}
                    onFail={() => {
                        set_picker_open(false);
                        set_picker_insert_at(null);
                    }}
                />

                <LazyPart
                    load={loadPageTemplatePicker}
                    when={template_picker_open}
                    props={{
                        open: template_picker_open,
                        activePageId: library_page_id,
                        onClose: () => set_template_picker_open(false),
                        currentSectionCount: activeSections.length,
                        onApply: handleApplyTemplate,
                    }}
                    onFail={() => set_template_picker_open(false)}
                />

                {publishSheet}

                <PublishSuccessDialog
                    open={publish_success_open}
                    onClose={() => set_publish_success_open(false)}
                    storeUrl={storefrontUrl}
                />

                <span className="sr-only" data-testid="editor-shell-business-name">
                    {tenant.business_name}
                </span>
            </DndContext>
            </EditorPreviewProvider>
            </EditorShippedSettingsProvider>
            </EditorPolicyProvider>
            </EditorStoreLocalesProvider>
</EditorLinkTargetsProvider>
            </EditorModeProvider>
            </EditorLocaleProvider>
        );
    }

    return (
        <EditorLocaleProvider value={builder.active_locale}>
        <EditorModeProvider value={editorModeCtx}>
        <EditorLinkTargetsProvider customPages={builder.config.custom_pages} sections={selected_slot ? undefined : activeSections} locale={builder.active_locale}>
            <EditorStoreLocalesProvider
                defaultLocale={builder.config.default_locale}
                enabledLocales={builder.config.enabled_locales}
            >
        <EditorPolicyProvider value={policyContext}>
        <EditorShippedSettingsProvider value={shippedSettings}>
        <EditorPreviewProvider sections={activeSections} onProductPage={onProductPage} rects={bridge.state.all_rects}>
        <DndContext
            sensors={dnd_sensors}
            onDragStart={handleDndDragStart}
            onDragEnd={handleDndDragEnd}
            onDragCancel={handleDndDragCancel}
        >
        <div
            data-testid="editor-shell-v2"
            className="sb-bidi flex h-full flex-col bg-background"
        >
            {builder.recoverable_backup && (
                <DraftRecoveryBanner
                    backup={builder.recoverable_backup}
                    onRestore={builder.restore_backup}
                    onDismiss={builder.dismiss_backup}
                />
            )}
            {preview_modal_open && (
                <PreviewModal
                    onClose={() => set_preview_modal_open(false)}
                    initialBreakpoint={builder.active_breakpoint}
                    makeUrl={makePreviewUrl}
                />
            )}
            <EditorToolbar
                tenantName={tenant.business_name}
                builder={builder}
                history={history}
                editorMode={effective_mode}
                onChangeMode={set_editor_mode}
                hideModeToggle={setupMode}
                previewAs={preview_as}
                onChangePreviewAs={set_preview_as}
                previewUrl={previewUrl}
                onOpenPreviewModal={() => set_preview_modal_open(true)}
                onOpenI18nScreen={() => set_system_screen("i18n")}
                onPublish={handleOpenPublishSheet}
                publishDisabled={publishDisabled}
                publishBusy={publishBusy}
                publishBlockedReason={publishBlockedReason}
                modeIntro={
                    // One-time Advanced-mode intro (first manual switch).
                    // Held back while a picker dialog is open (the presets
                    // empty state can switch modes) so it never opens under
                    // the dialog; it shows once the dialog closes.
                    mode_intro_open && !picker_open && !template_picker_open ? (
                        <ModeIntroPopover
                            locale={builder.active_locale}
                            onDismiss={dismiss_mode_intro}
                        />
                    ) : null
                }
            />

            {/* BUG25: another editor published since we loaded — publishing was
                rejected to avoid clobbering their work; prompt a reload. */}
            {builder.publish_conflict && (
                <div
                    role="alert"
                    data-testid="publish-conflict-banner"
                    className="flex items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-5 py-2.5 text-sm text-amber-900"
                >
                    <span>{t(STRINGS.publish.conflict_message, builder.active_locale)}</span>
                    <button
                        type="button"
                        onClick={() => {
                            if (typeof window !== "undefined") window.location.reload();
                        }}
                        className="shrink-0 rounded-full bg-amber-900 px-3 py-1 text-xs font-semibold text-amber-50 transition-opacity hover:opacity-90"
                    >
                        {t(STRINGS.publish.conflict_reload, builder.active_locale)}
                    </button>
                </div>
            )}

            {(co_editors.others.length > 0 || co_editors.otherTab) && (
                <div
                    role="status"
                    data-testid="co-editor-banner"
                    className="flex items-center gap-2 border-b border-amber-300 bg-amber-50 px-5 py-2 text-sm text-amber-900"
                >
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                        {co_editors.others.length > 0
                            ? tFormat(STRINGS.publish.co_editor_people, builder.active_locale, {
                                  names: co_editors.others.join(
                                      builder.active_locale === "en" ? ", " : "، ",
                                  ),
                              })
                            : t(STRINGS.publish.co_editor_tab, builder.active_locale)}
                    </span>
                </div>
            )}

            {/* Post-wizard welcome (one card, three facts, one CTA) */}
            {welcome_open && !setupMode && (
                <WelcomeCard
                    locale={builder.active_locale}
                    onDismiss={dismiss_welcome}
                />
            )}

            {/* Deep link forced Advanced for this visit */}
            {mode_elevated_toast && !setupMode && (
                <ModeElevatedToast
                    locale={builder.active_locale}
                    onDone={() => set_mode_elevated_toast(false)}
                />
            )}

            {/* Main */}
            <div className="flex flex-1 overflow-hidden">
                <PageTree
                    active={builder.active_page}
                    onSelect={handleSelectPage}
                    onSelectSetting={handleSelectSetting}
                    sectionCounts={sectionCounts}
                    customPages={builder.config.custom_pages}
                    activeCustomPageId={builder.active_custom_page_id}
                    onSelectCustomPage={handleSelectCustomPage}
                    onManageCustomPages={() => handleSelectSetting("custom_pages")}
                    activeSettingId={system_screen}
                    settingBadges={settingBadges}
                    setupMode={setupMode}
                />
                <main
                    data-testid="editor-shell-main"
                    className={cn(
                        "flex flex-1 overflow-hidden",
                        system_screen !== null && "flex-col",
                    )}
                >
                    {systemScreenView !== null ? (
                        systemScreenView
                    ) : (
                        <>
                            <div
                                ref={preview_container_ref}
                                className="sb-canvas relative flex flex-1 flex-col overflow-hidden"
                            >
                                <StarterPhotosBanner
                                    tenantId={tenant.id}
                                    spots={setupMode ? [] : starterPhotoSpots}
                                    onSwap={handleSwapStarterPhoto}
                                />
                                <FirstRunBanner
                                    tenantId={tenant.id}
                                    visible={isFirstTimeTenant && !welcome_open && !setupMode}
                                    isHome={
                                        builder.active_page === "home" &&
                                        !builder.active_custom_page_id
                                    }
                                    pageLabel={page_label}
                                />
                                <div className="relative flex flex-1 overflow-hidden">
                                    <PreviewFrame
                                        ref={iframe_ref}
                                        url={frame.url}
                                        breakpoint={builder.active_breakpoint}
                                        zoom={canvas_zoom}
                                        rtl={
                                            builder.active_locale === "ar" ||
                                            builder.active_locale === "ku"
                                        }
                                    />
                                </div>
                                {/* Zoom pill (A1) — bottom-left over the canvas */}
                                <div
                                    ref={zoomPillRef}
                                    data-testid="canvas-zoom-pill"
                                    role="radiogroup"
                                    aria-label={t(STRINGS.toolbar.zoom_group, builder.active_locale)}
                                    className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-0.5 rounded-full border border-(--card-border) bg-(--card-bg)/90 p-1 shadow-(--card-shadow) backdrop-blur-sm"
                                >
                                    {([
                                        ["fit", t(STRINGS.toolbar.zoom_fit, builder.active_locale)],
                                        [0.5, "50%"],
                                        [0.75, "75%"],
                                        [1, "100%"],
                                    ] as const).map(([val, label]) => (
                                        <button
                                            key={String(val)}
                                            type="button"
                                            role="radio"
                                            aria-checked={zoom_setting === val}
                                            data-testid={`canvas-zoom-${val}`}
                                            onClick={() => set_zoom_setting(val)}
                                            className={cn(
                                                "rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors",
                                                zoom_setting === val
                                                    ? "bg-foreground text-background"
                                                    : "text-muted-foreground hover:text-foreground",
                                            )}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                {editTarget.kind === "system" && (
                                    <CanvasSubjectPicker
                                        page={editTarget.page_id}
                                        value={canvas_subject}
                                        onChange={set_canvas_subject}
                                    />
                                )}
                                {bridge_ready && activeSections.length > 0 && !setupMode ? (
                                    <CanvasTextHint locale={builder.active_locale} typing={bridge_inline_editing} />
                                ) : null}
                                {/* Click-to-edit overlay — positioned over the
                                    iframe via bounds relative to the canvas
                                    (preview_container_ref). Rings + section
                                    toolbar; inline-edit / insert / spacing-drag
                                    / context-menu land in steps 4-6. */}
                                <PreviewOverlay
                                    bridge={bridge}
                                    selected_section_id={selected_section_id}
                                    selected_section_label={selected_section_label}
                                    selected_is_sitewide={selected_slot !== null}
                                    onEditRequest={handleEditSection}
                                    onDeleteRequest={handleOverlayDelete}
                                    onAction={handleOverlayAction}
                                    iframeBounds={iframe_bounds}
                                    contextMenu={preview_context_menu}
                                    onContextMenuClose={closePreviewContextMenu}
                                    onContextMenuAction={
                                        handlePreviewContextMenuAction
                                    }
                                    page_section_ids={active_section_ids}
                                    onAddAt={(insertAt) => {
                                        set_picker_insert_at(insertAt);
                                        set_picker_open(true);
                                    }}
                                    selectedSpacingBottomPx={
                                        selected_spacing_bottom_px
                                    }
                                    onSpacingPreview={handleSpacingPreview}
                                    onSpacingChange={handleSectionSpacingChange}
                                    zoom={canvas_zoom}
                                />
                                {/* Empty-page card ON the canvas — the rail's
                                    template shelf isn't where a first-timer is
                                    looking; a blank white canvas reads broken. */}
                                {activeSections.length === 0 && (
                                    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
                                        <div
                                            data-testid="canvas-empty-state"
                                            className="pointer-events-auto w-full max-w-sm rounded-2xl border border-(--card-border) bg-(--card-bg)/95 p-6 text-center shadow-(--card-shadow-hover) backdrop-blur-sm"
                                        >
                                            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                                                <Plus className="h-5 w-5 text-foreground" aria-hidden="true" />
                                            </div>
                                            <h3 className="text-sm font-semibold text-foreground">
                                                {t(
                                                    defaultSections.length > 0
                                                        ? STRINGS.section_list.canvas_default_title
                                                        : STRINGS.section_list.canvas_empty_title,
                                                    builder.active_locale,
                                                )}
                                            </h3>
                                            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                                {t(
                                                    defaultSections.length > 0
                                                        ? STRINGS.section_list.canvas_default_hint
                                                        : hasTemplatesForActivePage
                                                          ? STRINGS.section_list.canvas_empty_hint
                                                          : STRINGS.section_list.canvas_empty_hint_no_templates,
                                                    builder.active_locale,
                                                )}
                                            </p>
                                            <div className="mt-4 flex flex-col gap-2">
                                                {defaultSections.length > 0 ? (
                                                    <button
                                                        type="button"
                                                        data-testid="canvas-empty-add-defaults"
                                                        onClick={() =>
                                                            handleSectionsChange(
                                                                defaultSections.map((s) => ({
                                                                    ...s,
                                                                    id: generateSectionId(),
                                                                    base: deepCloneJson(s.base),
                                                                })),
                                                            )
                                                        }
                                                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                                        {t(STRINGS.section_list.canvas_default_add, builder.active_locale)}
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        data-testid="canvas-empty-add-block"
                                                        onClick={() => {
                                                            set_picker_insert_at(null);
                                                            set_picker_open(true);
                                                        }}
                                                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                                        {t(STRINGS.section_list.empty_first_button, builder.active_locale)}
                                                    </button>
                                                )}
                                                {hasTemplatesForActivePage && (
                                                    <button
                                                        type="button"
                                                        data-testid="canvas-empty-template"
                                                        onClick={() => set_template_picker_open(true)}
                                                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-(--card-border) bg-(--background-soft) px-3 text-sm font-medium text-foreground transition-colors hover:border-(--border-hover)"
                                                    >
                                                        {t(STRINGS.section_list.empty_template_button, builder.active_locale)}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <InspectorRail
                                focusField={focus_field}
                                onFocusFieldDone={clearFocusField}
                                activeTab={inspector_tab}
                                onChangeTab={set_inspector_tab}
                                globals={builder.config.globals}
                                onChangeGlobal={handleGlobalChange}
                                editingGlobal={editing_global}
                                onEditGlobal={handleEditGlobal}
                                pageId={library_page_id}
                                customPageSlug={builder.active_custom_page?.slug}
                                livePage={activeRuntimePageId}
                                pageLabel={page_label}
                                sections={activeSections}
                                onChangeSections={handleSectionsChange}
                                onAddSection={() => {
                                    set_picker_insert_at(null);
                                    set_picker_open(true);
                                }}
                                selectedSectionId={selected_section_id}
                                onSelectSection={handleSelectFromList}
                                registerRowRef={registerSectionRow}
                                onStartFromTemplate={() =>
                                    set_template_picker_open(true)
                                }
                                onSaveAsPreset={(id, name) => {
                                    void handleSaveSectionAsPreset(id, name);
                                }}
                                expandedSectionId={editing_section_id}
                                onToggleExpanded={handleToggleExpanded}
                                tenantId={tenant.id}
                                activeLocale={builder.active_locale}
                                activeBreakpoint={builder.active_breakpoint}
                                experiments={builder.config.experiments}
                                segments={builder.config.segments}
                                brandKit={builder.config.brand_kit}
                                onChangeBrandKit={handleBrandKitChange}
                                pageMeta={activePageMeta}
                                onChangePageMeta={handlePageMetaChange}
                                storefrontUrl={storefrontUrl}
                                config={builder.config}
                                healthContext={healthContext}
                                tenantName={tenant.business_name}
                                hasPublished={hasPublished || published_session}
                                onJumpToSetting={handleSelectSetting}
                                onJumpToPage={(page, opts) => {
                                    set_system_screen(null);
                                    builder.set_active_page(page);
                                    if (opts?.tab === "seo") set_inspector_tab("seo");
                                    if (opts?.open === "add_section") {
                                        set_inspector_tab("blocks");
                                        set_picker_insert_at(null);
                                        set_picker_open(true);
                                    }
                                }}
                                onJumpToSection={(page, section_id, field) => {
                                    set_system_screen(null);
                                    builder.set_active_page(page);
                                    set_selected_section_id(section_id);
                                    handleEditSection(section_id);
                                    set_focus_field(field ?? null);
                                    bridge.scrollToSection(section_id);
                                    // Leave the health tab so the section's
                                    // fields are what the merchant sees.
                                    set_inspector_tab("blocks");
                                }}
                                onSetWhatsappNumber={(value) => {
                                    builder.setConfig(
                                        (prev) => ({
                                            ...prev,
                                            commerce: {
                                                ...(prev.commerce ?? {}),
                                                whatsapp_number: value,
                                            },
                                        }),
                                        t(
                                            STRINGS.health.launch_whatsapp_history,
                                            builder.active_locale,
                                        ),
                                    );
                                }}
                                onSetDeliveryFee={(feeIqd) => {
                                    builder.setConfig(
                                        (prev) => ({
                                            ...prev,
                                            commerce: {
                                                ...(prev.commerce ?? {}),
                                                shipping: {
                                                    ...(prev.commerce?.shipping ?? {}),
                                                    default_rate: {
                                                        ...(prev.commerce?.shipping
                                                            ?.default_rate ?? {}),
                                                        fee_iqd: feeIqd,
                                                    },
                                                },
                                            },
                                        }),
                                        t(
                                            STRINGS.health.launch_delivery_history,
                                            builder.active_locale,
                                        ),
                                    );
                                }}
                            />
                        </>
                    )}
                </main>
            </div>

            {/* Section picker overlay */}
            <LazyPart
                load={loadSectionPicker}
                when={picker_open}
                props={{
                    open: picker_open,
                    onClose: () => {
                        set_picker_open(false);
                        set_picker_insert_at(null);
                    },
                    pageId: library_page_id,
                    pageLabel: page_label,
                    storefrontUrl,
                    preview: store_preview,
                    lookId: look_id,
                    onAdd: (instance) => {
                        handleAddSection(
                            instance,
                            picker_insert_at ?? undefined,
                        );
                        set_picker_insert_at(null);
                    },
                    presets: sectionPresets.presets,
                    typesInUse: sectionTypesOnStore,
                    onDeletePreset: (id) => {
                        void handleDeletePreset(id);
                    },
                }}
                onFail={() => {
                    set_picker_open(false);
                    set_picker_insert_at(null);
                }}
            />

            {/* Page-template picker overlay */}
            <LazyPart
                load={loadPageTemplatePicker}
                when={template_picker_open}
                props={{
                    open: template_picker_open,
                    activePageId: library_page_id,
                    onClose: () => set_template_picker_open(false),
                    currentSectionCount: activeSections.length,
                    onApply: handleApplyTemplate,
                }}
                onFail={() => set_template_picker_open(false)}
            />

            {/* Publish confirm sheet — opens when Publish has health warnings */}
            {publishSheet}

            {/* Post-publish celebration — the live-URL handoff moment */}
            <PublishSuccessDialog
                open={publish_success_open}
                onClose={() => set_publish_success_open(false)}
                storeUrl={storefrontUrl}
            />

            {/* Hidden business-name anchor for downstream selectors. */}
            <span className="sr-only" data-testid="editor-shell-business-name">
                {tenant.business_name}
            </span>
        </div>
        </DndContext>
        </EditorPreviewProvider>
        </EditorShippedSettingsProvider>
        </EditorPolicyProvider>
        </EditorStoreLocalesProvider>
</EditorLinkTargetsProvider>
        </EditorModeProvider>
        </EditorLocaleProvider>
    );
}
