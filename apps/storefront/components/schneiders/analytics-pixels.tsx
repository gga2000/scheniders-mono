import Script from "next/script";
import type { AnalyticsConfig } from "@scheniders/shared";
import { PENDING_PURCHASE_TTL_MS, pendingPurchaseKey } from "@scheniders/shared";
import { PixelRouteChange } from "./pixel-route-change";
import { PendingPurchasePixel } from "./pending-purchase-pixel";
import { MetaServerEvents } from "./meta-server-events";

/**
 * Injects Meta / TikTok / Google Analytics / Snapchat / GTM pixels.
 *
 * Server-rendered (no client JS bundle bloat). Scripts use Next.js `<Script>`
 * so they load with `afterInteractive` strategy — non-blocking but available
 * before user-driven events fire.
 *
 * If `gtm_container_id` is set, individual pixels are skipped (the merchant
 * is presumed to be loading them through Tag Manager instead).
 *
 * The inline scripts fire the first PageView on document load; the small
 * `PixelRouteChange` client island re-fires it on App Router navigations
 * (P2-29) and is only mounted when a direct pixel is actually configured.
 */
/**
 * Rejects empty, placeholder, and malformed pixel IDs so a misconfigured
 * tenant never ships a live-but-broken pixel (e.g. the seed placeholder
 * `CABCDEF`, which fires real requests and logs "Invalid pixel ID"). Rules
 * are lenient — they only catch obvious junk, never a plausibly-real ID.
 * Every provider's rule is also a closed character set: the id is written
 * into an inline script, so quotes, slashes and `<` never pass.
 */
export function isPlausiblePixelId(
  provider: "meta" | "tiktok" | "ga" | "snap" | "gtm",
  raw: string,
): boolean {
  const v = raw.trim();
  if (v.length < 6) return false;
  if (/^(x+|0+|test|demo|your|sample|placeholder|change[-_ ]?me|abc(def)?|cabcdef)$/i.test(v))
    return false;
  switch (provider) {
    case "meta":
      return /^\d{10,}$/.test(v); // 15–16 digit numeric pixel id
    case "tiktok":
      return /^[A-Z0-9]{12,}$/i.test(v); // ~20-char alnum (CABCDEF = 7 → rejected)
    case "ga":
      return /^(G-[A-Z0-9]{6,}|UA-\d{4,}-\d+|AW-\d{6,})$/i.test(v);
    case "snap":
      return /^[A-Za-z0-9-]{12,}$/.test(v); // a UUID in practice
    case "gtm":
      return /^GTM-[A-Z0-9]{5,}$/i.test(v);
    default:
      return true;
  }
}

export function SchneidersAnalyticsPixels({
  analytics,
  tenantId,
  visitorExternalId,
}: {
  analytics?: AnalyticsConfig | null;
  /** Set to send Meta funnel events' server copies (see MetaServerEvents). */
  tenantId?: string;
  /** SHA-256 of the store-scoped visitor id; the server sends the same one. */
  visitorExternalId?: string | null;
}) {
  if (!analytics) return null;
  const gtmRaw = analytics.gtm_container_id?.trim();
  const gtm = gtmRaw && isPlausiblePixelId("gtm", gtmRaw) ? gtmRaw : undefined;
  if (gtm) {
    return (
      <>
        {/* Google Tag Manager (head) */}
        <Script
          id="gtm-head"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${escapeJs(gtm)}');`,
          }}
        />
        {/* GTM noscript fallback */}
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtm)}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
      </>
    );
  }

  const metaRaw = analytics.meta_pixel_id?.trim();
  const tiktokRaw = analytics.tiktok_pixel_id?.trim();
  const gaRaw = analytics.google_analytics_id?.trim();
  const snapRaw = analytics.snapchat_pixel_id?.trim();
  const meta = metaRaw && isPlausiblePixelId("meta", metaRaw) ? metaRaw : undefined;
  // A store can run several TikTok pixels at once (common when an agency
  // pixel coexists with the merchant's own): the field accepts a comma /
  // whitespace separated list, each id validated independently.
  const tiktokIds = (tiktokRaw ?? "")
    .split(/[\s,]+/)
    .map((v) => v.trim())
    .filter((v) => v && isPlausiblePixelId("tiktok", v));
  const ga = gaRaw && isPlausiblePixelId("ga", gaRaw) ? gaRaw : undefined;
  const snap = snapRaw && isPlausiblePixelId("snap", snapRaw) ? snapRaw : undefined;
  // GA4's own enhanced measurement already tracks history changes, so the
  // route-change island only serves the pixels whose SDKs don't.
  const needsRouteChangePageView = Boolean(meta) || tiktokIds.length > 0 || Boolean(snap);

  return (
    <>
      {needsRouteChangePageView && <PixelRouteChange />}
      {meta && (
        <Script
          id="meta-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: metaPixelJs(meta, visitorExternalId, tenantId),
          }}
        />
      )}

      {tiktokIds.length > 0 && (
        <Script
          id="tiktok-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: tiktokPixelJs(tiktokIds),
          }}
        />
      )}

      {ga && (
        <>
          <Script
            id="ga4-loader"
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`}
          />
          <Script
            id="ga4-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${escapeJs(ga)}');`,
            }}
          />
        </>
      )}

      {snap && (
        <Script
          id="snapchat-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(e,t,n){if(e.snaptr)return;var a=e.snaptr=function(){a.handleRequest?a.handleRequest.apply(a,arguments):a.queue.push(arguments)};a.queue=[];var s='script';r=t.createElement(s);r.async=!0;r.src=n;var u=t.getElementsByTagName(s)[0];u.parentNode.insertBefore(r,u)})(window,document,'https://sc-static.net/scevent.min.js');
snaptr('init', '${escapeJs(snap)}');
snaptr('track', 'PAGE_VIEW');`,
          }}
        />
      )}

      {meta && tenantId && <MetaServerEvents tenantId={tenantId} />}

      {/* Last, so its effect runs after the pixel scripts above have set up
          fbq / ttq. */}
      {(meta || tiktokIds.length > 0) && tenantId && <PendingPurchasePixel tenantId={tenantId} />}
    </>
  );
}

/**
 * Runs `go` once the page has finished loading and the phone is idle (5 s at
 * the latest). The pixel libraries are the biggest scripts a shopper's phone
 * downloads and runs while the order form is still getting ready, so only
 * their download waits for this; the small `fbq` / `ttq` stubs are set up
 * right away, which means every event fired before the library arrives is
 * queued and replayed by it. Nothing is dropped, and page views and
 * purchases reach Meta and TikTok a second or two later at most.
 */
export const WHEN_IDLE_JS = `function whenIdle(go){function run(){if(window.requestIdleCallback)window.requestIdleCallback(go,{timeout:5000});else setTimeout(go,2000)}if(document.readyState==='complete')run();else window.addEventListener('load',run,{once:true})}`;

/** Meta's standard snippet; only the fbevents.js download waits for idle. */
export function metaPixelJs(pixelId: string, visitorExternalId?: string | null, tenantId?: string): string {
  return `${WHEN_IDLE_JS}
(function(f,b){if(f.fbq)return;var n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];
whenIdle(function(){var t=b.createElement('script');t.async=!0;t.src='https://connect.facebook.net/en_US/fbevents.js';var s=b.getElementsByTagName('script')[0];s.parentNode.insertBefore(t,s)})}(window,document));
${metaAdvancedMatchingJs(visitorExternalId, tenantId)}
fbq('init', '${escapeJs(pixelId)}', am);
fbq('track', 'PageView');`;
}

/** TikTok's standard snippet; only the events.js download waits for idle. */
export function tiktokPixelJs(pixelIds: readonly string[]): string {
  return `${WHEN_IDLE_JS}
!function (w, d, t) {
w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};whenIdle(function(){var s=d.createElement("script");s.type="text/javascript",s.async=!0,s.src=r+"?sdkid="+e+"&lib="+t;var f=d.getElementsByTagName("script")[0];f.parentNode.insertBefore(s,f)})};
${pixelIds.map((id) => `ttq.load('${escapeJs(id)}');`).join("\n")}
ttq.page();
}(window, document, 'ttq');`;
}

/**
 * Meta advanced matching, applied at `fbq('init')` — the one place Meta takes
 * user data for browser events. Every page sends the country (the store sells
 * in Iraq only) and the hashed visitor id. On the page after an order, the
 * order form's Purchase handoff adds the buyer's hashed phone, and its
 * phone-based external id takes the visitor id's place (the server event
 * carries both). Only 64-char SHA-256 hex values are passed, and only from
 * this store's own handoff while it is fresh.
 */
export function metaAdvancedMatchingJs(visitorExternalId?: string | null, tenantId?: string): string {
  const vid = visitorExternalId && /^[a-f0-9]{64}$/.test(visitorExternalId) ? visitorExternalId : null;
  const base = `var am={country:'iq'${vid ? `,external_id:'${vid}'` : ""}};`;
  if (!tenantId) return base;
  return `${base}try{var hp=JSON.parse(sessionStorage.getItem('${escapeJs(pendingPurchaseKey(tenantId))}')||'null');var hx=/^[a-f0-9]{64}$/;if(hp&&typeof hp.ts==='number'&&Date.now()-hp.ts<=${PENDING_PURCHASE_TTL_MS}){if(hx.test(hp.ph||''))am.ph=hp.ph;if(hx.test(hp.external_id||''))am.external_id=hp.external_id;}}catch(e){}`;
}

/** Minimal JS-string escaper for inline-script tag IDs. Pixel IDs are
 *  short alphanumeric strings in practice; this is belt-and-braces. */
function escapeJs(s: string): string {
  return s.replace(/[\\'"<]/g, (c) => "\\" + c);
}
