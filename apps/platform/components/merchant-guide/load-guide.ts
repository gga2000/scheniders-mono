/**
 * The guide's downloads, each asked for from more than one place: the page
 * that shows a part, and the sign-up film, which has them ready before it
 * ends. `warmPart` and `LazyPart` know a part by its loader, so both use these.
 */
export const loadGuide = () => import("./merchant-guide").then((m) => m.MerchantGuide);
export const loadIntro = () => import("./guide-intro").then((m) => m.GuideIntro);
