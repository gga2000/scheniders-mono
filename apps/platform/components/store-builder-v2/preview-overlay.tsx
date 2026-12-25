"use client";

// =====================================================================
// PreviewOverlay — click-to-edit visual overlay
// =====================================================================
// Layered on top of the storefront preview iframe. Reads hover/selected
// rects out of `useIframeBridge` and renders dashed/solid rings around
// the corresponding section. The selected ring also gets a floating
// toolbar (Edit / Duplicate / Up / Down / Delete).
//
// The container is `pointer-events-none` so the iframe stays clickable;
// only the toolbar opts back into `pointer-events-auto`.
// =====================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactElement } from "react";
import {
    ArrowDown,
    ArrowUp,
    Copy,
    Pencil,
    Plus,
    Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { STRINGS, t } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import type {
    PreviewRect,
    UseIframeBridgeReturn,
} from "@/hooks/use-iframe-bridge";
import {
    LivePreviewContextMenu,
    type LivePreviewContextMenuAction,
} from "./live-preview-context-menu";

/* ─────────────────────────────────────────────────────────────────── */
/* Public API                                                           */
/* ─────────────────────────────────────────────────────────────────── */

export type PreviewOverlayActionKind = "duplicate" | "up" | "down";

export interface PreviewOverlayAction {
    kind: PreviewOverlayActionKind;
    section_id: string;
}

/** Open right-click menu state, in iframe-local viewport coords. */
export interface PreviewOverlayContextMenu {
    section_id: string;
    x: number;
    y: number;
}

export interface PreviewOverlayProps {
    bridge: UseIframeBridgeReturn;
    selected_section_id: string | null;
    selected_section_label?: string | null;
    /** The selection is a site-wide part (top bar, header, footer): it can
     *  only be edited, not duplicated, moved, deleted or re-spaced. */
    selected_is_sitewide?: boolean;
    onEditRequest: (section_id: string) => void;
    onDeleteRequest: (section_id: string) => void;
    onAction: (action: PreviewOverlayAction) => void;
    /** Bounds of the iframe in the editor viewport — aligns overlay coords. */
    iframeBounds: DOMRect | null;
    /** Open context menu (null when closed). Coords are iframe-local. */
    contextMenu?: PreviewOverlayContextMenu | null;
    onContextMenuClose?: () => void;
    onContextMenuAction?: (action: LivePreviewContextMenuAction) => void;
    /** Ids of the page's own sections in their order on the page, switched-off
     *  ones included: the places a new section can go are counted in it. */
    page_section_ids?: readonly string[];
    /**
     * Click a Notion-style `+` between sections. `insertAt` is the index the
     * new section should land at in `page_section_ids` (0 = before the first,
     * length = after last).
     */
    onAddAt?: (insertAt: number) => void;
    /** Current bottom spacing (px) of the selected section — seeds the drag. */
    selectedSpacingBottomPx?: number;
    /** Live drag feedback — editor posts a transient config to the iframe. */
    onSpacingPreview?: (section_id: string, bottom_px: number) => void;
    /** Drag committed — editor writes the spacing into the config (undoable). */
    onSpacingChange?: (section_id: string, bottom_px: number) => void;
    /** Visual zoom of the preview frame (A1) — geometry multiplier. */
    zoom?: number;
}

const SPACING_SNAP_PX = 4;
const SPACING_MAX_PX = 200;

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers                                                              */
/* ─────────────────────────────────────────────────────────────────── */

const SCROLL_HIDE_DEBOUNCE_MS = 120;

/* ─────────────────────────────────────────────────────────────────── */
/* Component                                                            */
/* ─────────────────────────────────────────────────────────────────── */

export function PreviewOverlay(props: PreviewOverlayProps): ReactElement | null {
    const {
        bridge,
        selected_section_id,
        selected_section_label,
        selected_is_sitewide = false,
        onEditRequest,
        onDeleteRequest,
        onAction,
        iframeBounds,
        contextMenu,
        onContextMenuClose,
        onContextMenuAction,
        page_section_ids,
        onAddAt,
        selectedSpacingBottomPx,
        onSpacingPreview,
        onSpacingChange,
        zoom = 1,
    } = props;
    const locale = useEditorLocale();

    const { state, requestRect } = bridge;

    // A1 zoom: the iframe reports rects in its LOGICAL (unscaled) pixels;
    // the overlay lives in screen space over the transform-scaled frame,
    // so every geometry we consume multiplies by the zoom factor. UI
    // chrome (rings' borders, toolbar, labels) stays unscaled.
    const scaleRect = useCallback(
        (r: PreviewRect): PreviewRect => ({
            top: r.top * zoom,
            left: r.left * zoom,
            width: r.width * zoom,
            height: r.height * zoom,
        }),
        [zoom],
    );

    // Track whether the iframe is currently scrolling — if so, hide hover
    // ring and refresh the selected rect on every scroll tick.
    const [scrolling, setScrolling] = useState<boolean>(false);
    const last_scroll_y_ref = useRef<number | null>(null);

    useEffect(() => {
        // Skip the initial mount — only react to actual scroll deltas.
        if (last_scroll_y_ref.current === null) {
            last_scroll_y_ref.current = state.scroll_y;
            return;
        }
        if (last_scroll_y_ref.current === state.scroll_y) return;
        last_scroll_y_ref.current = state.scroll_y;
        setScrolling(true);
        const t = setTimeout(
            () => setScrolling(false),
            SCROLL_HIDE_DEBOUNCE_MS,
        );
        // Re-query the selected section's rect on every scroll event so
        // the selection ring follows.
        if (selected_section_id) requestRect(selected_section_id);
        return () => clearTimeout(t);
    }, [state.scroll_y, selected_section_id, requestRect]);

    const hovered_rect: PreviewRect | null =
        state.hovered_section_id && state.hovered_section_id !== selected_section_id
            ? state.hovered_rect
                ? scaleRect(state.hovered_rect)
                : null
            : null;

    // Selected rect = latest rect_update for this section, falling back to
    // the click rect that seeded rect_updates.
    const selected_rect_raw: PreviewRect | null = selected_section_id
        ? (state.rect_updates[selected_section_id] ?? null)
        : null;
    const selected_rect: PreviewRect | null = selected_rect_raw
        ? scaleRect(selected_rect_raw)
        : null;

    // Insert-`+` gap slots derived from the sections' rects (document order):
    // one above each of the page's sections, plus one below the last. The top
    // bar, header and footer are measured too, but nothing can be added around
    // them, and a switched-off section isn't drawn: so a gap's place is looked
    // up in the page's own order, not counted from the rects. Coords are
    // iframe-local, which map directly to this container (positioned at the
    // iframe bounds).
    const insert_gaps = useMemo<{ top: number; left: number; width: number; insertAt: number }[]>(() => {
        if (!onAddAt || !page_section_ids) return [];
        const drawn = state.all_rects.flatMap(({ section_id, rect }) => {
            const index = page_section_ids.indexOf(section_id);
            return index < 0 ? [] : [{ rect, index }];
        });
        const last = drawn.at(-1);
        if (!last) return [];
        const gap = (rect: PreviewRect, top: number, insertAt: number) => ({
            top: top * zoom,
            left: rect.left * zoom,
            width: rect.width * zoom,
            insertAt,
        });
        return [
            // A section that draws nothing has its top where the next one starts:
            // one `+` there is enough.
            ...drawn.filter(({ rect }) => rect.height >= 1).map(({ rect, index }) => gap(rect, rect.top, index)),
            gap(last.rect, last.rect.top + last.rect.height, last.index + 1),
        ];
    }, [state.all_rects, page_section_ids, onAddAt, zoom]);

    const handleEdit = useCallback(() => {
        if (selected_section_id) onEditRequest(selected_section_id);
    }, [onEditRequest, selected_section_id]);

    const handleDelete = useCallback(() => {
        if (!selected_section_id) return;
        onDeleteRequest(selected_section_id);
    }, [onDeleteRequest, selected_section_id]);

    const handleAction = useCallback(
        (kind: PreviewOverlayActionKind): void => {
            if (!selected_section_id) return;
            onAction({ kind, section_id: selected_section_id });
        },
        [onAction, selected_section_id],
    );

    /* ── Spacing-drag handle ──────────────────────────────────────── */
    // The handle sits at the selected section's bottom edge. Dragging it
    // streams a transient config to the iframe (live reflow) and commits on
    // release. `current` extends the handle visually while we wait for the
    // re-measured rect to catch up.
    const [spacingDrag, setSpacingDrag] = useState<{
        section_id: string;
        startY: number;
        startBottom: number;
        current: number;
    } | null>(null);
    // Mirror of `current` so the mouseup handler reads the latest value
    // without re-installing the listeners on every mousemove.
    const spacingValueRef = useRef<number>(0);

    const beginSpacingDrag = useCallback(
        (e: React.MouseEvent): void => {
            if (!selected_section_id) return;
            e.preventDefault();
            const start = selectedSpacingBottomPx ?? 0;
            spacingValueRef.current = start;
            setSpacingDrag({
                section_id: selected_section_id,
                startY: e.clientY,
                startBottom: start,
                current: start,
            });
        },
        [selected_section_id, selectedSpacingBottomPx],
    );

    useEffect(() => {
        if (!spacingDrag) return;
        const { section_id, startY, startBottom } = spacingDrag;
        const onMove = (e: MouseEvent): void => {
            // Screen-space drag delta → logical config px (zoom-corrected).
            const raw = startBottom + (e.clientY - startY) / zoom;
            const snapped = Math.round(raw / SPACING_SNAP_PX) * SPACING_SNAP_PX;
            const clamped = Math.max(0, Math.min(SPACING_MAX_PX, snapped));
            spacingValueRef.current = clamped;
            setSpacingDrag((cur) =>
                cur && cur.current !== clamped ? { ...cur, current: clamped } : cur,
            );
            onSpacingPreview?.(section_id, clamped);
        };
        const onUp = (): void => {
            onSpacingChange?.(section_id, spacingValueRef.current);
            setSpacingDrag(null);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp, { once: true });
        return () => {
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
        };
        // Re-install only when a new drag starts, not on every value tick.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [spacingDrag?.section_id]);

    if (!iframeBounds) return null;

    return (
        <div
            data-testid="preview-overlay"
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{
                top: iframeBounds.top,
                left: iframeBounds.left,
                width: iframeBounds.width,
                height: iframeBounds.height,
            }}
        >
            {/* Insert-`+` gaps between sections — hidden while scrolling (rects
                go stale), inline-editing, or the context menu is open. */}
            {onAddAt && !scrolling && !state.inline_editing && !contextMenu
                ? insert_gaps.map((g) => (
                      <InsertGap
                          key={g.insertAt}
                          top={g.top}
                          left={g.left}
                          width={g.width}
                          onClick={() => onAddAt(g.insertAt)}
                      />
                  ))
                : null}

            {/* Hover ring (mint, dashed) — hidden during scroll */}
            {hovered_rect && !scrolling ? (
                <Ring
                    rect={hovered_rect}
                    bounds={iframeBounds}
                    kind="hover"
                    testId="preview-overlay-hover-ring"
                />
            ) : null}

            {/* Selected ring (pink, solid) + toolbar */}
            {selected_section_id && selected_rect ? (
                <>
                    <Ring
                        rect={selected_rect}
                        bounds={iframeBounds}
                        kind="selected"
                        testId="preview-overlay-selected-ring"
                    />
                    <Toolbar
                        rect={selected_rect}
                        iframe_height={iframeBounds.height}
                        section_label={selected_section_label ?? t(STRINGS.i18n_screen.section_fallback, locale)}
                        onEdit={handleEdit}
                        onDelete={handleDelete}
                        onDuplicate={() => handleAction("duplicate")}
                        onUp={() => handleAction("up")}
                        onDown={() => handleAction("down")}
                        editOnly={selected_is_sitewide}
                    />
                    {onSpacingChange && onSpacingPreview && !state.inline_editing && !selected_is_sitewide ? (
                        <SpacingHandle
                            rect={selected_rect}
                            dragValue={
                                spacingDrag &&
                                spacingDrag.section_id === selected_section_id
                                    ? spacingDrag.current
                                    : null
                            }
                            dragDelta={
                                spacingDrag &&
                                spacingDrag.section_id === selected_section_id
                                    ? spacingDrag.current - spacingDrag.startBottom
                                    : 0
                            }
                            onMouseDown={beginSpacingDrag}
                        />
                    ) : null}
                </>
            ) : null}

            {/* Right-click context menu — coords are iframe-local (logical),
                mapped into this container via the zoom factor. */}
            {contextMenu && onContextMenuClose && onContextMenuAction ? (
                <LivePreviewContextMenu
                    x={contextMenu.x * zoom}
                    y={contextMenu.y * zoom}
                    onClose={onContextMenuClose}
                    onAction={onContextMenuAction}
                />
            ) : null}
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* InsertGap — Notion-style `+` between sections                         */
/* ─────────────────────────────────────────────────────────────────── */

interface InsertGapProps {
    top: number;
    left: number;
    width: number;
    onClick: () => void;
}

/** Slim full-width hit-zone centred on a section boundary; the `+` pill and
 *  hairline only appear on hover so the canvas stays uncluttered. */
function InsertGap({ top, left, width, onClick }: InsertGapProps): ReactElement {
    const locale = useEditorLocale();
    return (
        <button
            type="button"
            data-testid="preview-overlay-insert-gap"
            aria-label={t(STRINGS.common.insert_section_here, locale)}
            onClick={onClick}
            className="group pointer-events-auto absolute flex -translate-y-1/2 items-center justify-center"
            style={{ top, left, width, height: 20 }}
        >
            <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-pink-500 opacity-0 transition-opacity group-hover:opacity-100" />
            <span className="relative inline-flex h-5 w-5 items-center justify-center rounded-full bg-pink-500 text-white opacity-0 shadow transition-opacity group-hover:opacity-100">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
        </button>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* SpacingHandle — drag the selected section's bottom spacing             */
/* ─────────────────────────────────────────────────────────────────── */

interface SpacingHandleProps {
    rect: PreviewRect;
    /** Current px value while dragging (null when idle). */
    dragValue: number | null;
    /** How far the handle has moved from the drag start (px). */
    dragDelta: number;
    onMouseDown: (e: React.MouseEvent) => void;
}

function SpacingHandle({
    rect,
    dragValue,
    dragDelta,
    onMouseDown,
}: SpacingHandleProps): ReactElement {
    const dragging = dragValue !== null;
    // Sit at the section's bottom edge; while dragging, follow the cursor by
    // the delta until the re-measured rect catches up.
    const top = rect.top + rect.height + dragDelta;
    return (
        <div
            data-testid="preview-overlay-spacing-handle"
            onMouseDown={onMouseDown}
            className="group pointer-events-auto absolute flex -translate-y-1/2 cursor-ns-resize items-center justify-center"
            style={{ top, left: rect.left, width: rect.width, height: 16 }}
        >
            <span
                className={cn(
                    "h-1 w-12 rounded-full transition-colors",
                    dragging
                        ? "bg-pink-500"
                        : "bg-pink-500/50 group-hover:bg-pink-500",
                )}
            />
            {dragging ? (
                <span
                    data-testid="preview-overlay-spacing-readout"
                    className="absolute right-1 rounded bg-pink-500 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow"
                >
                    {dragValue}px
                </span>
            ) : null}
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Ring                                                                 */
/* ─────────────────────────────────────────────────────────────────── */

interface RingProps {
    rect: PreviewRect;
    /** The preview frame's box: the ring never draws outside it. */
    bounds: { width: number; height: number };
    kind: "hover" | "selected";
    testId: string;
}

/** Breathing room between a section and its ring. */
const RING_GAP = 6;

function Ring({ rect, bounds, kind, testId }: RingProps): ReactElement {
    // Clamp to the frame so a full-width or tall section keeps its ring on
    // the canvas instead of spilling over the canvas edge and zoom controls.
    const top = Math.max(rect.top - RING_GAP, 0);
    const left = Math.max(rect.left - RING_GAP, 0);
    const right = Math.min(rect.left + rect.width + RING_GAP, bounds.width);
    const bottom = Math.min(rect.top + rect.height + RING_GAP, bounds.height);
    return (
        <div
            data-testid={testId}
            data-kind={kind}
            className={cn(
                "pointer-events-none absolute rounded-md",
                kind === "hover"
                    ? "border-2 border-dashed border-emerald-400/80"
                    : "border-2 border-solid border-pink-500",
            )}
            style={{
                top,
                left,
                width: Math.max(right - left, 0),
                height: Math.max(bottom - top, 0),
                // A side cut by the frame draws no edge: the section goes on
                // past it, so a closing line there would read as its end.
                borderTopWidth: rect.top - RING_GAP < 0 ? 0 : undefined,
                borderBottomWidth:
                    rect.top + rect.height + RING_GAP > bounds.height ? 0 : undefined,
            }}
        />
    );
}

/* ─────────────────────────────────────────────────────────────────── */
/* Toolbar                                                              */
/* ─────────────────────────────────────────────────────────────────── */

interface ToolbarProps {
    rect: PreviewRect;
    iframe_height: number;
    section_label: string;
    onEdit: () => void;
    onDelete: () => void;
    onDuplicate: () => void;
    onUp: () => void;
    onDown: () => void;
    /** Show only the edit button (site-wide parts). */
    editOnly?: boolean;
}

const TOOLBAR_HEIGHT = 32;
const TOOLBAR_GAP = 8;
/** When the section is too close to the top, flip the toolbar below. */
const FLIP_THRESHOLD = 60;
/** A section at least this tall carries the toolbar inside its own top
 *  edge, so the toolbar covers the section being edited rather than the
 *  neighbour above it (the store header's links, for the first section). */
const INSIDE_MIN_HEIGHT = 160;

function Toolbar(props: ToolbarProps): ReactElement {
    const {
        rect,
        section_label,
        onEdit,
        onDelete,
        onDuplicate,
        onUp,
        onDown,
        editOnly = false,
    } = props;
    const locale = useEditorLocale();

    const placement: "inside" | "above" | "below" =
        rect.height >= INSIDE_MIN_HEIGHT
            ? "inside"
            : rect.top < FLIP_THRESHOLD
              ? "below"
              : "above";
    const flip_below = placement === "below";
    const top =
        placement === "inside"
            ? // Pinned to the frame top while the section's own top is
              // scrolled away, so its actions stay reachable.
              Math.max(rect.top, 0) + TOOLBAR_GAP
            : placement === "below"
              ? rect.top + rect.height + TOOLBAR_GAP
              : rect.top - TOOLBAR_HEIGHT - TOOLBAR_GAP;

    return (
        <div
            data-testid="preview-overlay-toolbar"
            data-flip-below={flip_below ? "true" : "false"}
            data-placement={placement}
            className="pointer-events-auto absolute z-10 flex h-8 items-center gap-1 rounded-md border border-pink-500 bg-pink-500 px-1.5 text-white shadow-lg"
            style={{
                top,
                left: placement === "inside" ? rect.left + TOOLBAR_GAP : rect.left,
                maxWidth: Math.max(160, rect.width + 12),
            }}
        >
            <span
                className="truncate px-1 text-xs font-semibold tracking-tight"
                data-testid="preview-overlay-toolbar-label"
            >
                {section_label}
            </span>
            <span className="h-4 w-px bg-white/40" aria-hidden="true" />
            <ToolbarButton
                testId="preview-overlay-toolbar-edit"
                aria_label={t(STRINGS.common.section_edit, locale)}
                onClick={onEdit}
            >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </ToolbarButton>
            {editOnly ? null : (
                <>
                    <ToolbarButton
                        testId="preview-overlay-toolbar-duplicate"
                        aria_label={t(STRINGS.common.section_duplicate, locale)}
                        onClick={onDuplicate}
                    >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </ToolbarButton>
                    <ToolbarButton
                        testId="preview-overlay-toolbar-up"
                        aria_label={t(STRINGS.common.section_move_up, locale)}
                        onClick={onUp}
                    >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </ToolbarButton>
                    <ToolbarButton
                        testId="preview-overlay-toolbar-down"
                        aria_label={t(STRINGS.common.section_move_down, locale)}
                        onClick={onDown}
                    >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </ToolbarButton>
                    <ToolbarButton
                        testId="preview-overlay-toolbar-delete"
                        aria_label={t(STRINGS.common.section_delete, locale)}
                        onClick={onDelete}
                    >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </ToolbarButton>
                </>
            )}
        </div>
    );
}

interface ToolbarButtonProps {
    testId: string;
    aria_label: string;
    onClick: () => void;
    children: React.ReactNode;
}

function ToolbarButton({
    testId,
    aria_label,
    onClick,
    children,
}: ToolbarButtonProps): ReactElement {
    return (
        <button
            type="button"
            data-testid={testId}
            aria-label={aria_label}
            title={aria_label}
            onClick={onClick}
            className="inline-flex h-6 w-6 items-center justify-center rounded text-white transition-colors hover:bg-white/20"
        >
            {children}
        </button>
    );
}
