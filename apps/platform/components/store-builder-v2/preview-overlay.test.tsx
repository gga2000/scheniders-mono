/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import { PreviewOverlay } from "./preview-overlay";
import type {
    BridgeState,
    UseIframeBridgeReturn,
} from "@/hooks/use-iframe-bridge";

/* ─────────────────────────────────────────────────────────────────── */
/* Helpers                                                              */
/* ─────────────────────────────────────────────────────────────────── */

function makeBridge(state: Partial<BridgeState> = {}): UseIframeBridgeReturn {
    const full: BridgeState = {
        ready: true,
        scroll_y: 0,
        hovered_section_id: null,
        hovered_rect: null,
        rect_updates: {},
        inline_editing: false,
        unsent_words: false,
        all_rects: [],
        ...state,
    };
    return {
        state: full,
        scrollToSection: vi.fn(),
        requestRect: vi.fn(),
        ping: vi.fn().mockResolvedValue(undefined),
        onSectionClicked: vi.fn().mockReturnValue(() => {}),
        setSelectedSection: vi.fn(),
        onTextTapped: vi.fn(() => () => {}),
        openInlineEdit: vi.fn(),
        onInlineEditCommit: vi.fn().mockReturnValue(() => {}),
        onInlineEditEnd: vi.fn().mockReturnValue(() => {}),
        requestAllRects: vi.fn(),
        onContextMenu: vi.fn().mockReturnValue(() => {}),
        postPageConfigUpdate: vi.fn(),
        postRuntimeUpdate: vi.fn(),
        postBrandKitUpdate: vi.fn(),
        postGlobalsUpdate: vi.fn(),
        openPage: vi.fn(),
    };
}

const BOUNDS = new DOMRect(0, 0, 800, 600);

afterEach(() => {
    cleanup();
});

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                                */
/* ─────────────────────────────────────────────────────────────────── */

describe("PreviewOverlay", () => {
    it("renders nothing visual when no section is selected or hovered", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge()}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        // Root overlay always renders, but no rings inside.
        expect(screen.getByTestId("preview-overlay")).toBeTruthy();
        expect(screen.queryByTestId("preview-overlay-hover-ring")).toBeNull();
        expect(screen.queryByTestId("preview-overlay-selected-ring")).toBeNull();
        expect(screen.queryByTestId("preview-overlay-toolbar")).toBeNull();
    });

    it("returns null when iframeBounds is not yet known", () => {
        const { container } = render(
            <PreviewOverlay
                bridge={makeBridge()}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={null}
            />,
        );
        expect(container.querySelector("[data-testid='preview-overlay']")).toBeNull();
    });

    it("renders the hover ring when a section is hovered", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    hovered_section_id: "sec-A",
                    hovered_rect: { top: 50, left: 60, width: 200, height: 80 },
                })}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        const ring = screen.getByTestId("preview-overlay-hover-ring") as HTMLDivElement;
        expect(ring).toBeTruthy();
        // top should be (50 - 6) = 44
        expect(ring.style.top).toBe("44px");
        expect(ring.style.left).toBe("54px");
    });

    it("keeps the selected ring inside the frame for full-width and tall sections", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-W": { top: 400, left: 0, width: 800, height: 900 },
                    },
                })}
                selected_section_id="sec-W"
                selected_section_label="Wide"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        const ring = screen.getByTestId("preview-overlay-selected-ring") as HTMLDivElement;
        expect(ring.style.left).toBe("0px");
        expect(ring.style.width).toBe("800px");
        expect(ring.style.top).toBe("394px");
        expect(ring.style.height).toBe("206px"); // clipped at the frame bottom (600)
        // The cut side draws no closing edge: the section goes on below.
        expect(ring.style.borderBottomWidth).toBe("0px");
        expect(ring.style.borderTopWidth).toBe("");
    });

    it("pins the toolbar to the frame top while a tall section's top is scrolled away", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-T": { top: -300, left: 0, width: 800, height: 900 },
                    },
                })}
                selected_section_id="sec-T"
                selected_section_label="Tall"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        const toolbar = screen.getByTestId("preview-overlay-toolbar") as HTMLDivElement;
        expect(toolbar.style.top).toBe("8px");
        const ring = screen.getByTestId("preview-overlay-selected-ring") as HTMLDivElement;
        expect(ring.style.borderTopWidth).toBe("0px");
    });

    it("renders the selected ring + toolbar at the right coords", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-S": { top: 200, left: 30, width: 300, height: 100 },
                    },
                })}
                selected_section_id="sec-S"
                selected_section_label="Hero"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        const ring = screen.getByTestId("preview-overlay-selected-ring") as HTMLDivElement;
        expect(ring).toBeTruthy();
        expect(ring.style.top).toBe("194px"); // 200 - 6

        const toolbar = screen.getByTestId("preview-overlay-toolbar") as HTMLDivElement;
        expect(toolbar).toBeTruthy();
        // top should be above section: 200 - 32 - 8 = 160
        expect(toolbar.style.top).toBe("160px");
        expect(toolbar.dataset.flipBelow).toBe("false");
        expect(screen.getByTestId("preview-overlay-toolbar-label").textContent).toBe(
            "Hero",
        );
    });

    it("flips the toolbar BELOW when the section is too close to the top", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-T": { top: 20, left: 0, width: 200, height: 80 },
                    },
                })}
                selected_section_id="sec-T"
                selected_section_label="Top Section"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        const toolbar = screen.getByTestId("preview-overlay-toolbar") as HTMLDivElement;
        expect(toolbar.dataset.flipBelow).toBe("true");
        // top should be below section: 20 + 80 + 8 = 108
        expect(toolbar.style.top).toBe("108px");
    });

    it("puts the toolbar inside a tall section so it never covers the header above", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-H": { top: 70, left: 0, width: 600, height: 420 },
                    },
                })}
                selected_section_id="sec-H"
                selected_section_label="Hero"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        const toolbar = screen.getByTestId("preview-overlay-toolbar") as HTMLDivElement;
        expect(toolbar.dataset.placement).toBe("inside");
        // inside the section's top edge: 70 + 8 = 78, not above it at 30
        expect(toolbar.style.top).toBe("78px");
    });

    it("clicking Edit on the toolbar calls onEditRequest with the selected id", () => {
        const onEditRequest = vi.fn();
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-E": { top: 200, left: 0, width: 100, height: 50 },
                    },
                })}
                selected_section_id="sec-E"
                onEditRequest={onEditRequest}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        fireEvent.click(screen.getByTestId("preview-overlay-toolbar-edit"));
        expect(onEditRequest).toHaveBeenCalledWith("sec-E");
    });

    it("a site-wide part (header/footer) shows only Edit on the toolbar", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-G": { top: 200, left: 0, width: 100, height: 50 },
                    },
                })}
                selected_section_id="sec-G"
                selected_is_sitewide
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        expect(screen.getByTestId("preview-overlay-toolbar-edit")).toBeTruthy();
        for (const id of ["duplicate", "up", "down", "delete"]) {
            expect(screen.queryByTestId(`preview-overlay-toolbar-${id}`)).toBeNull();
        }
    });

    it("clicking Delete on the toolbar calls onDeleteRequest", () => {
        const onDeleteRequest = vi.fn();
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-D": { top: 200, left: 0, width: 100, height: 50 },
                    },
                })}
                selected_section_id="sec-D"
                onEditRequest={() => {}}
                onDeleteRequest={onDeleteRequest}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        fireEvent.click(screen.getByTestId("preview-overlay-toolbar-delete"));
        expect(onDeleteRequest).toHaveBeenCalledWith("sec-D");
    });

    it("clicking Duplicate / Up / Down emits onAction with the right kind", () => {
        const onAction = vi.fn();
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-X": { top: 200, left: 0, width: 100, height: 50 },
                    },
                })}
                selected_section_id="sec-X"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={onAction}
                iframeBounds={BOUNDS}
            />,
        );
        fireEvent.click(screen.getByTestId("preview-overlay-toolbar-duplicate"));
        fireEvent.click(screen.getByTestId("preview-overlay-toolbar-up"));
        fireEvent.click(screen.getByTestId("preview-overlay-toolbar-down"));
        expect(onAction).toHaveBeenNthCalledWith(1, {
            kind: "duplicate",
            section_id: "sec-X",
        });
        expect(onAction).toHaveBeenNthCalledWith(2, {
            kind: "up",
            section_id: "sec-X",
        });
        expect(onAction).toHaveBeenNthCalledWith(3, {
            kind: "down",
            section_id: "sec-X",
        });
    });

    it("hides the hover ring while the iframe is scrolling", () => {
        // Provide a non-zero scroll_y so the scrolling effect kicks in.
        // We assert immediate behavior: scroll_y change triggers `scrolling=true`.
        const { rerender } = render(
            <PreviewOverlay
                bridge={makeBridge({
                    hovered_section_id: "sec-H",
                    hovered_rect: { top: 100, left: 0, width: 50, height: 50 },
                })}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        // Hover ring visible at scroll_y=0 (initial state, effect hasn't seen a change yet).
        expect(screen.getByTestId("preview-overlay-hover-ring")).toBeTruthy();

        // Bump scroll_y → next render triggers the scrolling effect, which sets `scrolling=true`.
        rerender(
            <PreviewOverlay
                bridge={makeBridge({
                    scroll_y: 80,
                    hovered_section_id: "sec-H",
                    hovered_rect: { top: 100, left: 0, width: 50, height: 50 },
                })}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        expect(screen.queryByTestId("preview-overlay-hover-ring")).toBeNull();
    });

    it("renders the context menu at the given coords and routes actions", () => {
        const onAction = vi.fn();
        const onClose = vi.fn();
        render(
            <PreviewOverlay
                bridge={makeBridge()}
                selected_section_id="sec-CM"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
                contextMenu={{ section_id: "sec-CM", x: 40, y: 60 }}
                onContextMenuClose={onClose}
                onContextMenuAction={onAction}
            />,
        );
        expect(screen.getByTestId("live-preview-context-menu")).toBeTruthy();
        fireEvent.click(
            screen.getByTestId("live-preview-context-menu-duplicate"),
        );
        expect(onAction).toHaveBeenCalledWith("duplicate");
    });

    /** The `+` buttons, top to bottom, on a page drawn as `drawn` ([id, top, height]). */
    function gapsOn(page_section_ids: string[], drawn: [string, number, number][], onAddAt: (insertAt: number) => void) {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    all_rects: drawn.map(([section_id, top, height]) => ({ section_id, rect: { top, left: 0, width: 390, height } })),
                })}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
                page_section_ids={page_section_ids}
                onAddAt={onAddAt}
            />,
        );
        return screen.queryAllByTestId("preview-overlay-insert-gap");
    }

    it.each([
        {
            what: "one above each section and one below the last",
            page: ["a", "b"],
            drawn: [["a", 0, 100], ["b", 100, 200]],
            places: [0, 1, 2],
        },
        {
            what: "none around the top bar, the header and the footer",
            page: ["a", "b"],
            drawn: [["bar", 0, 30], ["header", 30, 70], ["a", 100, 100], ["b", 200, 200], ["footer", 400, 300]],
            places: [0, 1, 2],
        },
        {
            what: "places counted with the switched-off sections, which aren't drawn",
            page: ["off", "a", "off-too", "b", "off-last"],
            drawn: [["header", 0, 70], ["a", 70, 100], ["b", 170, 200]],
            places: [1, 3, 4],
        },
        {
            what: "one where a section draws nothing",
            page: ["a", "empty", "b"],
            drawn: [["a", 0, 100], ["empty", 100, 0], ["b", 100, 200]],
            places: [0, 2, 3],
        },
        { what: "nothing on a page without sections", page: [], drawn: [["header", 0, 70], ["footer", 70, 300]], places: [] },
    ] as { what: string; page: string[]; drawn: [string, number, number][]; places: number[] }[])("insert `+`: $what", ({ page, drawn, places }) => {
        const added: number[] = [];
        for (const gap of gapsOn(page, drawn, (at) => added.push(at))) fireEvent.click(gap);
        expect(added).toEqual(places);
    });

    it("renders no insert gaps when onAddAt is omitted", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    all_rects: [
                        {
                            section_id: "a",
                            rect: { top: 0, left: 0, width: 390, height: 100 },
                        },
                    ],
                })}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        expect(screen.queryByTestId("preview-overlay-insert-gap")).toBeNull();
    });

    it("drags the spacing handle → previews then commits the snapped value", () => {
        const onSpacingPreview = vi.fn();
        const onSpacingChange = vi.fn();
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-S": { top: 0, left: 0, width: 390, height: 100 },
                    },
                })}
                selected_section_id="sec-S"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
                selectedSpacingBottomPx={0}
                onSpacingPreview={onSpacingPreview}
                onSpacingChange={onSpacingChange}
            />,
        );
        const handle = screen.getByTestId("preview-overlay-spacing-handle");
        fireEvent.mouseDown(handle, { clientY: 100 });
        fireEvent.mouseMove(window, { clientY: 140 });
        // 40px delta snaps to the nearest 4px grid → 40.
        expect(onSpacingPreview).toHaveBeenLastCalledWith("sec-S", 40);
        fireEvent.mouseUp(window);
        expect(onSpacingChange).toHaveBeenCalledWith("sec-S", 40);
    });

    it("does not render the spacing handle without onSpacingChange", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge({
                    rect_updates: {
                        "sec-S": { top: 0, left: 0, width: 390, height: 100 },
                    },
                })}
                selected_section_id="sec-S"
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
            />,
        );
        expect(
            screen.queryByTestId("preview-overlay-spacing-handle"),
        ).toBeNull();
    });

    it("does not render the context menu when contextMenu is null", () => {
        render(
            <PreviewOverlay
                bridge={makeBridge()}
                selected_section_id={null}
                onEditRequest={() => {}}
                onDeleteRequest={() => {}}
                onAction={() => {}}
                iframeBounds={BOUNDS}
                contextMenu={null}
                onContextMenuClose={() => {}}
                onContextMenuAction={() => {}}
            />,
        );
        expect(screen.queryByTestId("live-preview-context-menu")).toBeNull();
    });
});
