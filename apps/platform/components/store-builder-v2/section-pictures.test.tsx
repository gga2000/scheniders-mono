import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionPictures, usePictureState } from "./section-pictures";

const SOURCE = { storefrontUrl: "http://localhost:3001", slug: "shop", token: "tok" };

function Card({ id }: { id: string }): React.ReactElement {
    return (
        <div>
            <div data-section-picture-of="cta_banner" data-picture-id={id} data-testid={id}>
                {usePictureState(id)}
            </div>
        </div>
    );
}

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
        vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(960);
        vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1200);
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("keeps the library's drawings when there is no store to ask", () => {
        render(
            <SectionPictures locale="ar" watch="">
                <Card id="one" />
            </SectionPictures>,
        );
        expect(screen.getByTestId("one").textContent).toBe("library");
        expect(screen.queryByTestId("section-pictures-frame")).toBeNull();
    });

    it("asks the store for each card's section and marks what it drew", () => {
        render(
            <SectionPictures source={SOURCE} locale="ar" watch="">
                <Card id="one" />
                <Card id="two" />
            </SectionPictures>,
        );
        const win = (screen.getByTestId("section-pictures-frame") as HTMLIFrameElement).contentWindow as Window;
        const post = vi.fn();
        win.postMessage = post;
        const say = (data: object): void =>
            act(() => {
                window.dispatchEvent(
                    new MessageEvent("message", {
                        origin: "http://localhost:3001",
                        source: win,
                        data: { source: "schn-preview", ...data },
                    }),
                );
            });
        expect(screen.getByTestId("one").textContent).toBe("waiting");
        say({ type: "pictures_ready" });
        const items = post.mock.calls.at(-1)?.[0].items;
        expect(items.map((i: { id: string }) => i.id)).toEqual(["one", "two"]);
        expect(items[0].section.type).toBe("cta_banner");
        say({ type: "picture_drawn", id: "one", drawn: true });
        say({ type: "picture_drawn", id: "two", drawn: false });
        expect(screen.getByTestId("one").textContent).toBe("drawn");
        expect(screen.getByTestId("two").textContent).toBe("none");
    });

    it("falls back to the library's drawings when the store does not open", () => {
        vi.useFakeTimers();
        render(
            <SectionPictures source={SOURCE} locale="ar" watch="">
                <Card id="one" />
            </SectionPictures>,
        );
        act(() => void vi.advanceTimersByTime(16_000));
        expect(screen.getByTestId("one").textContent).toBe("library");
    });
});
