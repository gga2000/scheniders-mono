// @vitest-environment jsdom
// A picked file's preview is let go once, when dropped or when the screen closes.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";
import { useObjectUrls } from "./use-object-urls";

const revoke = vi.fn();
let made = 0;

beforeEach(() => {
    made = 0;
    revoke.mockReset();
    // jsdom has no object URLs.
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: () => `blob:${++made}` });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: (url: string) => revoke(url) });
});
afterEach(cleanup);

describe("useObjectUrls", () => {
    it("keeps previews while the screen draws again, and lets go of all when it closes", () => {
        const { result, rerender, unmount } = renderHook(() => useObjectUrls());
        const first = result.current.create(new Blob());
        const second = result.current.create(new Blob());
        rerender();
        expect(revoke).not.toHaveBeenCalled();
        unmount();
        expect(revoke.mock.calls.flat()).toEqual([first, second]);
    });

    it("lets one go once", () => {
        const { result, unmount } = renderHook(() => useObjectUrls());
        const url = result.current.create(new Blob());
        result.current.release(url);
        result.current.release(url);
        unmount();
        expect(revoke).toHaveBeenCalledTimes(1);
    });
});
