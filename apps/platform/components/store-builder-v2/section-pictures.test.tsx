import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionPictures } from "./section-pictures";

const SOURCE = { storefrontUrl: "http://localhost:3001", slug: "shop", token: "tok" };

const CARDS = (
    <>
        <button type="button" style={{ backgroundColor: "rgb(1, 2, 3)", borderTopLeftRadius: "12px" }}>
            <div data-section-picture-of="cta_banner" data-picture-id="here" style={{ borderBottom: "1px solid" }} />
        </button>
        <button type="button" style={{ backgroundColor: "rgb(1, 2, 3)", borderTopLeftRadius: "12px" }}>
            <div data-section-picture-of="pdp_buy_box" data-picture-id="elsewhere" data-dim="true" />
        </button>
    </>
);

const frame = (): HTMLIFrameElement => screen.getByTestId("section-pictures-frame");
const say = (type: string, source: MessageEventSource | null = frame().contentWindow): void =>
    act(() => {
        window.dispatchEvent(
            new MessageEvent("message", { origin: "http://localhost:3001", source, data: { source: "schn-preview", type } }),
        );
    });

describe("SectionPictures", () => {
    beforeEach(() => {
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(private readonly tell: () => void) {}
                observe(): void {
                    this.tell();
                }
                disconnect(): void {}
            },
        );
        vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(780);
        vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1200);
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
            return this.dataset.pictureId ? new DOMRect(10.4, 20.4, 240.4, 180.4) : new DOMRect(0, 0, 780, 1200);
        });
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("asks no store when there is none", () => {
        render(
            <SectionPictures locale="ar" page_id="home" watch="">
                {CARDS}
            </SectionPictures>,
        );
        expect(screen.queryByTestId("section-pictures-frame")).toBeNull();
    });

    it("says where each picture goes and on which page, once the store listens", () => {
        render(
            <SectionPictures source={SOURCE} locale="ar" page_id="home" watch="">
                {CARDS}
            </SectionPictures>,
        );
        const post = vi.spyOn(frame().contentWindow as Window, "postMessage").mockImplementation(() => {});
        // Until then the cards' own drawings are what is seen.
        expect(frame().style.opacity).toBe("0");
        say("pictures_ready", window);
        expect(post).not.toHaveBeenCalled();

        say("pictures_ready");
        expect(frame().style.opacity).toBe("1");
        const [message, to] = post.mock.calls[0] as unknown as [{ items: Record<string, unknown>[] }, string];
        expect(to).toBe("http://localhost:3001");
        // The pixels painted inside the card's lines, in the page's own scale (390 px shown at 780).
        const box = { x: 5, y: 10, w: 120.5, h: 90, r: 5.5 };
        expect(message.items).toEqual([
            { id: "here", page: "home", section: expect.objectContaining({ type: "cta_banner" }) as object, ...box },
            {
                id: "elsewhere",
                page: "product",
                section: expect.objectContaining({ type: "pdp_buy_box" }) as object,
                ...box,
                h: 90.5,
                faint_on: "rgb(1, 2, 3)",
            },
        ]);
    });

    it("draws a section in the look the store wears, as it is once added", () => {
        render(
            <SectionPictures source={SOURCE} locale="ar" page_id="home" look_id="t2_volt" watch="">
                <button type="button">
                    <div data-section-picture-of="product_grid" data-picture-id="grid" />
                </button>
            </SectionPictures>,
        );
        const post = vi.spyOn(frame().contentWindow as Window, "postMessage").mockImplementation(() => {});
        say("pictures_ready");
        const [message] = post.mock.calls[0] as unknown as [{ items: { section: { base: Record<string, unknown> } }[] }];
        expect(message.items[0].section.base.look_id).toBe("t2_volt");
    });

    it("stays on the address it opened with when the pass is renewed, and opens another language anew", () => {
        const pictures = (token: string, locale: "ar" | "ku"): React.ReactElement => (
            <SectionPictures source={{ ...SOURCE, token }} locale={locale} page_id="home" watch="">
                {CARDS}
            </SectionPictures>
        );
        const { rerender } = render(pictures("one", "ar"));
        say("pictures_ready");
        const { src } = frame();
        rerender(pictures("two", "ar"));
        expect(frame().src).toBe(src);
        expect(frame().style.opacity).toBe("1");
        rerender(pictures("two", "ku"));
        expect(frame().src).toContain("token=two");
        expect(frame().src).toContain("locale=ku");
        expect(frame().style.opacity).toBe("0");
    });
});
