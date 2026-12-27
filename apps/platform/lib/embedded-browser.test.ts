import { describe, expect, it } from "vitest";
import { isEmbeddedBrowser } from "./embedded-browser";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E";

describe("isEmbeddedBrowser", () => {
    it.each([
        ["Chrome on Android, which the Fermi app opens in too", `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36`],
        ["Samsung's browser", `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36`],
        ["Safari on an iPhone", `${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`],
        ["Chrome on an iPhone", `${IPHONE} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`],
        ["Chrome on a computer", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"],
        ["Firefox on a computer", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0"],
        ["a visitor who does not say", null],
    ])("offers Google in %s", (_what, userAgent) => {
        expect(isEmbeddedBrowser(userAgent)).toBe(false);
    });

    it.each([
        ["Instagram on Android", `${ANDROID}; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.0 Android`],
        ["Facebook on Android", `${ANDROID}; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]`],
        ["TikTok on Android", `${ANDROID}) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview/d8a21c6`],
        ["Instagram on an iPhone", `${IPHONE} Mobile/22B83 Instagram 360.0.0.0 (iPhone15,2; iOS 18_1)`],
        ["Facebook on an iPhone", `${IPHONE} Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0.0;FBDV/iPhone15,2]`],
        ["any other app on an iPhone", `${IPHONE} Mobile/22B83`],
    ])("does not in %s", (_what, userAgent) => {
        expect(isEmbeddedBrowser(userAgent)).toBe(true);
    });
});
