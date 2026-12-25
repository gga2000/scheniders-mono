import { vi } from "vitest";

/** jsdom lays nothing out: from here on every element that is measured (`useElementSize`) is this large. */
export function stubElementSize(width: number, height: number): void {
    vi.stubGlobal(
        "ResizeObserver",
        class {
            constructor(private readonly tell: (entries: { contentRect: { width: number; height: number } }[]) => void) {}
            observe() {
                this.tell([{ contentRect: { width, height } }]);
            }
            unobserve() {}
            disconnect() {}
        },
    );
}
