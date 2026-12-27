/** Android's browser inside another app, and the apps our links are mostly pressed in. */
const APP_BROWSER = /; wv\)|FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview|TikTok|Snapchat/;
const APPLE_PHONE = /iPhone|iPad|iPod/;

/**
 * Whether the page is open inside another app, as from an ad in Instagram.
 * Google signs nobody in there ("disallowed_useragent"), so a Google button
 * would only lead to its error page. On an iPhone every browser says "Safari/"
 * and one inside an app does not.
 */
export function isEmbeddedBrowser(userAgent: string | null): boolean {
    if (userAgent === null) return false;
    return APP_BROWSER.test(userAgent) || (APPLE_PHONE.test(userAgent) && !userAgent.includes("Safari/"));
}
