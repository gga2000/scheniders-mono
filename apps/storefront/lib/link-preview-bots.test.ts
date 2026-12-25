import { describe, expect, it } from "vitest";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";
import { LINK_PREVIEW_BOTS } from "./link-preview-bots";

describe("LINK_PREVIEW_BOTS", () => {
  it("keeps every reader on Next's own list (setting the option replaces it)", () => {
    for (const name of HTML_LIMITED_BOT_UA_RE.source.split("|")) {
      expect(LINK_PREVIEW_BOTS.source.split("|")).toContain(name);
    }
  });

  it.each([
    "Mozilla/5.0 (compatible; TikTokSpider; ttspider-feedback@tiktok.com)",
    "Mozilla/5.0 (Linux; Android 5.0) (compatible; Bytespider; spider-feedback@bytedance.com)",
    "TelegramBot (like TwitterBot)",
    "Snap URL Preview Service; bot; snapchat; https://developers.snap.com/robots",
    "WhatsApp/2.23.20.0 A",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "meta-externalfetcher/1.1",
  ])("knows %s", (ua) => {
    expect(LINK_PREVIEW_BOTS.test(ua)).toBe(true);
  });

  it.each([
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 TikTok 37.2.0 BytedanceWebview/d8a21c6",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/13.20.0.40",
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36 [Pinterest/Android]",
  ])("never makes a shopper wait: %s", (ua) => {
    expect(LINK_PREVIEW_BOTS.test(ua)).toBe(false);
  });
});
