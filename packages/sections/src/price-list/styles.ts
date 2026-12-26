import type { PriceListLook } from "@scheniders/shared";
import { LATTICE } from "./lattice";
import { BOW_CSS } from "./looks/bow";
import { BRAND_CSS } from "./looks/brand";
import { DAFTAR_CSS } from "./looks/daftar";
import { GALLERY_CSS } from "./looks/gallery";
import { HILLS_CSS } from "./looks/hills";
import { KASHI_CSS } from "./looks/kashi";
import { LED_CSS } from "./looks/led";
import { MAGAZINE_CSS } from "./looks/magazine";
import { NIGHTS_CSS } from "./looks/nights";
import { SADU_CSS } from "./looks/sadu";
import { STAMPS_CSS } from "./looks/stamps";
import { SUFRA_CSS } from "./looks/sufra";
import { VELVET_CSS } from "./looks/velvet";
import { svgUrl } from "./svg";

// The looks of the price list, as text: the store's page puts the list's own
// in a <style>, the merchant app all of them, since it draws every look for
// the shop to pick from. Every size is in px of a 390 wide phone or a
// 1080 x 1350 picture. The first three have their own markup and are here; the
// rest share one and are in ./looks.
//
// In those (list-page.tsx, list-picture.tsx) a price has the look's size
// (--most) as long as it fits its place (--room), and less when it has more
// digits (--n) than that. --digit is how wide one is in the look's face, in
// ems; --around, in digits, what is drawn on both sides of a price.
//
// The order bar is one line in all sixteen: its words get smaller as its
// letters (--l, --letter ems each) and the sum's digits need more room. The
// window of a product's sizes is the store's own, so its buttons take the
// store's colours and not the look's.
//
// The faces come from fonts.ts as CSS variables. Rows run the reading way by
// the `direction` of .pl, never by the document's, and .pl sets every other
// inherited part of its lettering, so a drawing is the same wherever it sits.
// Lines start at one side whatever they are written in: an English name in an
// Arabic list too, which `start` would set on the other.

const SHARED = `
.pl-pic,.pl-pic *{box-sizing:border-box;margin:0}
.pl{position:relative;isolation:isolate;overflow:hidden;font-size:16px;font-weight:400;line-height:1.5;letter-spacing:normal;text-align:left;font-synthesis:none;-webkit-font-smoothing:antialiased}
.pl[data-reading=rtl]{direction:rtl}
.pl:where([data-reading=rtl]){text-align:right}
.pl[data-reading=ltr]{direction:ltr}
.pl svg{display:block;flex:none}
.pl dialog{direction:ltr}
.pl-step input{width:38px;border:0;padding:0;background:none;color:inherit;text-align:center;direction:ltr;font:inherit;font-size:18px;font-weight:800;font-variant-numeric:tabular-nums;outline:none}
.pl-amount{display:inline-flex;align-items:baseline;justify-content:center;gap:4px;min-width:38px;padding:0 2px}
.pl[data-reading=rtl] .pl-amount{direction:rtl}
.pl-amount small{font-size:13px;font-weight:700}
.pl-num{direction:ltr;unicode-bidi:isolate;font-variant-numeric:lining-nums tabular-nums;white-space:nowrap}
.pl-price,.pl-price>span{unicode-bidi:isolate}
.pl-was{text-decoration:line-through;text-decoration-thickness:from-font;opacity:.62}
.pl[data-reading=rtl] .pl-was{margin-right:.45em;text-align:right}
.pl[data-reading=ltr] .pl-was{margin-left:.45em}
.pl-from{font-size:.55em;font-weight:500;opacity:.75;margin-inline-end:.3em}
.pl-name,.pl-detail{overflow:hidden;text-overflow:ellipsis;unicode-bidi:plaintext}
.pl-detail{display:block;white-space:nowrap}
.pl-phone .pl-detail{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;white-space:normal;text-wrap:balance}
.pl-shop{unicode-bidi:plaintext;text-wrap:balance}
[data-lines="1"] .pl-shop{white-space:nowrap}
.pl-logo{flex:none;border-radius:50%;object-fit:contain;background:#fffdf8}
.pl-letter{display:grid;place-items:center;width:100%;height:100%;font-size:3.2em;opacity:.55}
.pl-out .pl-price{text-decoration:line-through}
.pl-out .pl-from{display:none}
.pl-phone{min-height:100%;padding-bottom:104px}
.pl-pic{width:1080px;height:1350px}
.pl-qr svg{display:block;width:100%;height:100%}
.pl-step{display:inline-flex;align-items:center;height:40px;border-radius:20px;direction:ltr;transition:background-color .25s,color .25s}
.pl-step button{width:36px;height:40px;display:grid;place-items:center;transition:transform .15s}
.pl-step button:only-child{width:40px}
.pl-step button:active{transform:scale(.84)}
.pl-step output{min-width:20px;text-align:center;unicode-bidi:plaintext;font-size:18px;font-weight:800;font-variant-numeric:tabular-nums}
.pl-step button:disabled{opacity:.35;cursor:default}
.pl-line dialog .pl-step{background:none;color:inherit;font-family:var(--bk-font-body,inherit);border-radius:20px;box-shadow:inset 0 0 0 1.5px}
.pl-line dialog .pl-step[data-on]{background:var(--bk-ink,#1a1a1a);color:var(--bk-surface,#fff);box-shadow:none}
.pl-line dialog .pl-step :is(output,input){font-size:18px}
.pl-pick{display:grid;place-items:center;min-width:40px;height:40px;font-size:18px;font-weight:800;font-variant-numeric:tabular-nums}
.pl-gone{font-size:15px;font-weight:600;opacity:.75;white-space:nowrap}
.pl-lock{display:flex;align-items:center;gap:8px;margin-top:12px}
.pl-line .pl-price{font-size:min(var(--most),calc(var(--room)/((var(--n) + var(--around,0))*var(--digit))));white-space:nowrap}
.pl-bar{position:fixed;z-index:20;left:0;right:0;bottom:0;padding:0 14px calc(14px + env(safe-area-inset-bottom));max-width:520px;margin:auto}
.pl-bar>*{display:flex;align-items:center;container-type:inline-size;width:100%;height:58px;padding:0 18px;border-radius:18px;font-weight:800;font-size:20px;animation:pl-rise .4s cubic-bezier(.2,.9,.3,1.1) both}
.pl-words{flex:1;display:flex;align-items:center;gap:12px;white-space:nowrap;font-size:min(1em,calc((100cqi - 48px)/(var(--l)*var(--letter,.51) + var(--n)*var(--digit) + 1.7)))}
.pl[data-reading=rtl] .pl-total{margin-right:auto}
.pl[data-reading=ltr] .pl-total{margin-left:auto}
.pl-bar .pl-short{font-size:16px;font-weight:700;line-height:1.3}
.pl-bar small{font-size:.72em;font-weight:600;margin-inline-start:.3em}
@keyframes pl-rise{from{transform:translateY(120%)}}
@media (prefers-reduced-motion:reduce){.pl-bar>*{animation:none}.pl-step,.pl-step button,.pl .pl-link{transition:none}}
`;

/** «المنيو»: a restaurant's card, names and dotted prices. */
const MENU = `
.pl-menu{--letter:.4;--digit:.42;background:#f7f0e3;color:#2a1b15;font-family:var(--pl-markazi),var(--pl-markazi-latin),"Noto Sans Arabic",serif}
.pl-menu .pl-shop,.pl-menu .pl-group{font-family:var(--pl-ruqaa),var(--pl-ruqaa-latin),serif;font-weight:700;color:#6a2a35}
.pl-menu .pl-top{display:flex;align-items:center;gap:8px}
.pl-menu .pl-sub{display:flex;align-items:center;color:#7a5c4d}
.pl-menu .pl-sub i{flex:1;border-top:1px solid #cdb79c}
.pl-menu .pl-was{color:#8d7363;font-weight:400;opacity:1;text-decoration-color:#b99f84}
.pl-menu.pl-phone .pl-hero{height:206px;background:#1f120d}
.pl-menu.pl-phone .pl-hero img{width:100%;height:100%;object-fit:cover;display:block}
.pl-menu.pl-phone .pl-in{padding:18px 22px}
.pl-menu.pl-phone .pl-shop{font-size:var(--pl-shop);line-height:1.35}
.pl-menu.pl-phone .pl-logo{width:52px;height:52px}
.pl-menu.pl-phone .pl-sub{font-size:18px;gap:10px;margin-top:2px}
.pl-menu.pl-phone .pl-group{font-size:25px;line-height:1.5;margin:18px 0 0}
.pl-menu.pl-phone .pl-row{display:flex;align-items:center;gap:10px;min-height:58px;padding:7px 0;border-bottom:1px solid #e6d8c1}
.pl-menu.pl-phone .pl-who{flex:1;min-width:0;display:block}
.pl-menu.pl-phone .pl-name{display:block;font-size:22px;font-weight:700;line-height:1.15}
.pl-menu.pl-phone .pl-detail{font-size:16px;line-height:1.2;color:#8a6d5d}
.pl-menu.pl-phone .pl-price{font-size:24px;font-weight:700;display:flex;flex-direction:column;align-items:flex-end;line-height:1.05}
.pl-menu.pl-phone .pl-price .pl-was{font-size:16px;margin:0}
.pl-menu .pl-step output,.pl-menu .pl-step input{font-size:21px}
.pl-menu .pl-step{border:1.5px solid #6a2a35;color:#6a2a35}
.pl-menu .pl-step[data-on]{background:#6a2a35;color:#fff}
.pl-menu .pl-bar>*{background:#6a2a35;color:#fff;box-shadow:0 0 0 16px #f7f0e3}
.pl-menu .pl-lock{color:#6a2a35;font-size:18px;font-weight:600}
.pl-menu.pl-pic{display:grid;grid-template-columns:1fr 372px}
.pl-menu.pl-pic .pl-in{padding:56px 60px 52px;display:flex;flex-direction:column;min-width:0}
.pl-menu.pl-pic .pl-shop{font-size:var(--pl-shop);line-height:1.3}
.pl-menu.pl-pic .pl-top{gap:20px}
.pl-menu.pl-pic .pl-logo{width:112px;height:112px}
.pl-menu.pl-pic .pl-sub{font-size:34px;gap:18px;margin-top:6px}
.pl-menu.pl-pic .pl-sub i{border-width:2px}
.pl-menu.pl-pic .pl-group{font-size:44px;line-height:1.35;margin:30px 0 4px}
.pl-menu.pl-pic .pl-row{display:flex;align-items:baseline;gap:14px;padding:var(--pl-air) 0}
.pl-menu.pl-pic .pl-name{font-size:44px;font-weight:700;line-height:1.15;white-space:nowrap;min-width:0}
.pl-menu.pl-pic .pl-detail{font-size:26px;color:#8a6d5d;flex:none;max-width:222px}
.pl-menu.pl-pic .pl-row i{flex:1;min-width:24px;border-bottom:3px dotted #b99f84;transform:translateY(-8px)}
.pl-menu.pl-pic .pl-price{font-size:47px;font-weight:700;flex:none}
.pl-menu.pl-pic .pl-price .pl-was{display:none}
.pl-menu.pl-pic .pl-side{display:flex;flex-direction:column;gap:6px;background:#1f120d}
.pl-menu.pl-pic .pl-side img{flex:1;min-height:0;width:100%;object-fit:cover}
.pl-menu.pl-pic .pl-foot{margin-top:auto;display:flex;align-items:center;gap:24px;font-size:32px;font-weight:600}
.pl-menu.pl-pic .pl-qr{width:104px;height:104px}
`;

/** «الشناشيل»: every product in its own arched window. */
const SHANASHEEL = `
.pl-shanasheel{--letter:.4;--digit:.49;background:#611c2b ${svgUrl([66, 66, LATTICE])} 50% 0/66px 66px;color:#f6e3c5;font-family:var(--pl-beiruti),var(--pl-beiruti-latin),"Noto Sans Arabic",sans-serif}
.pl-shanasheel .pl-top{text-align:center;display:flex;flex-direction:column;align-items:center}
.pl-shanasheel .pl-shop{font-family:var(--pl-rakkas),var(--pl-rakkas-latin),serif;font-weight:400;color:#ffd29a}
.pl-shanasheel .pl-sub{font-weight:600;word-spacing:.1em}
.pl-shanasheel .pl-item{text-align:center;min-width:0}
.pl-shanasheel .pl-arch{position:relative;border:solid #ffd29a}
.pl-shanasheel .pl-link{display:block;height:100%;overflow:hidden;background:#f3e3cc;color:#611c2b}
.pl-shanasheel .pl-arch img{width:100%;height:100%;object-fit:cover;display:block}
.pl-shanasheel .pl-price{position:absolute;left:50%;transform:translateX(-50%);background:#ffd29a;color:#3d0f19;font-weight:800;line-height:1;white-space:nowrap}
.pl-shanasheel .pl-price .pl-was{font-size:.68em;font-weight:600}
.pl-shanasheel.pl-pic .pl-price .pl-was{display:none}
.pl-shanasheel .pl-name{display:block;font-weight:800;color:#fff;line-height:1.15;word-spacing:.08em}
.pl-shanasheel .pl-detail{color:#e3b9a4;line-height:1.25;word-spacing:.08em}
.pl-shanasheel.pl-phone .pl-top{padding:26px 22px 0}
.pl-shanasheel.pl-phone .pl-logo{width:64px;height:64px;margin-bottom:8px}
.pl-shanasheel.pl-phone .pl-shop{font-size:var(--pl-shop);line-height:1.2}
.pl-shanasheel.pl-phone .pl-sub{font-size:17px;margin-top:2px}
.pl-shanasheel.pl-phone .pl-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px 18px;padding:24px 22px}
.pl-shanasheel.pl-phone .pl-arch{height:182px;border-width:2.5px;padding:6px;border-radius:84px 84px 8px 8px}
.pl-shanasheel.pl-phone .pl-link{border-radius:76px 76px 3px 3px}
.pl-shanasheel.pl-phone .pl-price{font-size:22px;padding:6px 13px 4px;bottom:-15px;border-radius:9px;box-shadow:0 0 0 5px #611c2b}
.pl-shanasheel.pl-phone .pl-name{font-size:20px;margin-top:21px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-shanasheel.pl-phone .pl-detail{font-size:16px}
.pl-shanasheel .pl-add{position:absolute;top:-8px;inset-inline-end:-8px}
.pl-shanasheel .pl-step{background:#fff;color:#611c2b;box-shadow:0 2px 10px #0003}
.pl-shanasheel .pl-step[data-on]{background:#ffd29a;color:#3d0f19}
.pl-shanasheel .pl-gone{position:absolute;top:8px;left:50%;transform:translateX(-50%);background:#3d0f19;color:#ffd29a;padding:3px 12px;border-radius:99px;opacity:1}
.pl-shanasheel .pl-out .pl-arch img{filter:grayscale(1);opacity:.55}
.pl-shanasheel .pl-bar>*{background:#ffd29a;color:#3d0f19;box-shadow:0 0 0 16px #611c2b}
.pl-shanasheel .pl-lock{color:#ffd29a;font-size:16px;font-weight:600;justify-content:center}
.pl-shanasheel.pl-pic{display:flex;flex-direction:column;padding:62px 52px 44px}
.pl-shanasheel.pl-pic .pl-logo{width:104px;height:104px;margin-bottom:8px}
.pl-shanasheel.pl-pic .pl-shop{font-size:var(--pl-shop);line-height:1.15}
.pl-shanasheel.pl-pic .pl-sub{font-size:37px;margin-top:6px}
.pl-shanasheel.pl-pic .pl-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(calc(var(--pl-cols)*2),1fr);grid-auto-rows:1fr;gap:26px;padding-top:36px}
.pl-shanasheel.pl-pic .pl-item{display:flex;flex-direction:column;min-height:0;width:100%;max-width:640px;margin:auto;height:100%}
.pl-shanasheel.pl-pic .pl-arch{flex:1;min-height:0;border-width:4px;padding:9px;border-radius:999px 999px 10px 10px}
.pl-shanasheel.pl-pic .pl-link{border-radius:999px 999px 4px 4px}
.pl-shanasheel.pl-pic .pl-price{font-size:36px;padding:9px 18px 7px;bottom:-24px;border-radius:12px;box-shadow:0 0 0 7px #611c2b}
.pl-shanasheel.pl-pic .pl-name{font-size:33px;margin-top:34px;white-space:nowrap}
.pl-shanasheel.pl-pic .pl-detail{font-size:25px;min-height:32px}
.pl-shanasheel.pl-pic .pl-foot{display:flex;align-items:center;gap:20px;font-size:30px;font-weight:600;margin-top:30px;word-spacing:.1em}
.pl-shanasheel.pl-pic .pl-qr{width:96px;height:96px;background:#f6e3c5;border-radius:12px;padding:9px}
`;

/** «الملصق»: big prices on blocks of colour. */
const POSTER = `
.pl-poster{--digit:.6;background:#f5efe4;color:#1d1715;font-family:var(--pl-baloo),var(--pl-baloo-latin),"Noto Sans Arabic",sans-serif}
.pl-poster .pl-top{display:flex;align-items:center}
.pl-poster .pl-shop{font-weight:800;line-height:1.25;flex:1;min-width:0}
.pl-poster .pl-sub{font-weight:700}
.pl-poster .pl-tile{position:relative;overflow:hidden}
.pl-poster .pl-tile:nth-child(8n+1){background:#d91f36;color:#fff}
.pl-poster .pl-tile:nth-child(8n+2),.pl-poster .pl-tile:nth-child(8n+7){background:#1d1715;color:#fff}
.pl-poster .pl-tile:nth-child(8n+3),.pl-poster .pl-tile:nth-child(8n+6){background:#ffd29a}
.pl-poster .pl-tile:nth-child(8n+4){background:#6a2a35;color:#ffd29a}
.pl-poster .pl-tile:nth-child(8n+5),.pl-poster .pl-tile:nth-child(8n){background:#ecdcc0}
.pl-poster .pl-round{position:absolute;border-radius:50%;overflow:hidden;background:#e8cfa6;color:#6a2a35}
.pl-poster .pl-round img{width:100%;height:100%;object-fit:cover;display:block;mix-blend-mode:multiply}
.pl-poster .pl-name{font-weight:700;line-height:1.3;position:relative;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-poster .pl-detail{font-weight:500;opacity:.78;line-height:1.3;position:relative}
.pl-poster .pl-price{position:absolute;font-weight:800;line-height:1;display:flex;flex-direction:column-reverse}
.pl-poster .pl-price .pl-was{font-size:.5em;font-weight:600;margin:0 0 .2em;opacity:.8}
.pl-poster.pl-phone{padding:20px 14px 110px}
.pl-poster.pl-phone .pl-top{gap:10px;padding:0 6px 12px}
.pl-poster.pl-phone .pl-logo{width:46px;height:46px}
.pl-poster.pl-phone .pl-shop{font-size:var(--pl-shop)}
.pl-poster.pl-phone .pl-sub{font-size:14px;max-width:132px;text-align:end;line-height:1.35}
.pl-poster.pl-phone .pl-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pl-poster.pl-phone .pl-tile{display:block;border-radius:22px;padding:14px 16px;height:172px}
.pl-poster.pl-phone .pl-link{position:absolute;inset:0;padding:inherit;transition:padding .25s}
.pl-poster.pl-phone .pl-tile:first-child{grid-column:span 2;height:212px}
.pl-poster.pl-phone .pl-tile:last-child:nth-child(even){grid-column:span 2}
.pl-poster.pl-phone .pl-name{font-size:18px;max-width:106px}
.pl-poster.pl-phone .pl-detail{font-size:14px;max-width:112px}
.pl-poster.pl-phone .pl-price{font-size:28px;inset-inline-start:15px;bottom:14px}
.pl-poster.pl-phone .pl-round{width:98px;height:98px;inset-inline-end:-30px;bottom:10px}
.pl-poster.pl-phone .pl-tile:first-child .pl-name{font-size:27px;max-width:190px}
.pl-poster.pl-phone .pl-tile:first-child .pl-detail{font-size:16px;max-width:190px}
.pl-poster.pl-phone .pl-tile:first-child .pl-price{font-size:50px;bottom:18px}
.pl-poster.pl-phone .pl-tile:first-child .pl-round{width:230px;height:230px;inset-inline-end:-54px;bottom:-22px}
.pl-poster .pl-add{position:absolute;top:10px;inset-inline-end:10px;z-index:2}
.pl-poster.pl-phone .pl-tile:not(:first-child,:last-child:nth-child(even)):has(.pl-step[data-on]) .pl-link{padding-top:58px}
.pl-poster.pl-phone .pl-tile:not(:first-child,:last-child:nth-child(even)):has(.pl-step[data-on]) .pl-detail{display:none}
.pl-poster .pl-step{background:#fffdf8;color:#1d1715}
.pl-poster .pl-step[data-on]{background:#1d1715;color:#ffd29a;box-shadow:0 0 0 2px #ffd29a}
.pl-poster .pl-gone{background:#fffdf8;color:#1d1715;border-radius:99px;padding:2px 12px;opacity:1}
.pl-poster .pl-out .pl-round img{filter:grayscale(1);opacity:.6}
.pl-poster .pl-bar>*{background:#1d1715;color:#fff;font-weight:700;box-shadow:0 0 0 16px #f5efe4}
.pl-poster .pl-lock{font-size:15px;font-weight:600;padding:0 6px 12px}
.pl-poster.pl-pic{padding:26px;display:flex;flex-direction:column;gap:16px}
.pl-poster.pl-pic .pl-top{height:118px;gap:20px;padding:0 14px}
.pl-poster.pl-pic .pl-logo{width:92px;height:92px}
.pl-poster.pl-pic .pl-shop{font-size:var(--pl-shop)}
.pl-poster.pl-pic .pl-sub{font-size:28px;max-width:330px;text-align:end;line-height:1.35}
.pl-poster.pl-pic .pl-qr{width:100px;height:100px}
.pl-poster.pl-pic .pl-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(6,1fr);grid-template-rows:var(--pl-rows);gap:16px}
.pl-poster.pl-pic .pl-tile{border-radius:34px;padding:22px 28px;min-height:0;container-type:size}
.pl-poster.pl-pic .pl-tile[data-span="6"]{grid-column:span 6;padding:36px 44px}
.pl-poster.pl-pic .pl-tile[data-span="3"]{grid-column:span 3}
.pl-poster.pl-pic .pl-tile[data-span="2"]{grid-column:span 2}
.pl-poster.pl-pic .pl-name{font-size:33px;max-width:230px}
.pl-poster.pl-pic .pl-detail{font-size:23px;max-width:230px}
.pl-poster.pl-pic .pl-price{font-size:62px;inset-inline-start:26px;bottom:20px}
.pl-poster.pl-pic .pl-price .pl-was{display:none}
.pl-poster.pl-pic [data-span="3"] .pl-name{max-width:290px}
.pl-poster.pl-pic [data-span="2"] .pl-price{position:relative;inset:auto;font-size:52px;margin-top:12px}
.pl-poster.pl-pic .pl-round{width:min(130cqh,236px);aspect-ratio:1;top:50%;transform:translateY(-50%);inset-inline-end:-14px}
.pl-poster.pl-pic [data-span="2"] .pl-round{width:min(112cqw,100cqh - 108px);top:auto;transform:none;bottom:-18px;inset-inline-end:-30px}
.pl-poster.pl-pic [data-span="2"][data-long] .pl-round{width:min(112cqw,100cqh - 151px)}
.pl-poster.pl-pic [data-span="6"] .pl-name{font-size:60px;max-width:450px}
.pl-poster.pl-pic [data-span="6"] .pl-detail{font-size:32px;max-width:450px}
.pl-poster.pl-pic [data-span="6"] .pl-price{font-size:150px;inset-inline-start:40px;bottom:30px}
.pl-poster.pl-pic [data-span="6"] .pl-round{width:min(149cqh,580px);inset-inline-end:-58px}
`;

const LOOKS: Record<PriceListLook, string> = {
  menu: MENU,
  shanasheel: SHANASHEEL,
  poster: POSTER,
  hills: HILLS_CSS,
  kashi: KASHI_CSS,
  stamps: STAMPS_CSS,
  magazine: MAGAZINE_CSS,
  bow: BOW_CSS,
  led: LED_CSS,
  sadu: SADU_CSS,
  daftar: DAFTAR_CSS,
  velvet: VELVET_CSS,
  sufra: SUFRA_CSS,
  nights: NIGHTS_CSS,
  brand: BRAND_CSS,
  gallery: GALLERY_CSS,
};

/** What a page that draws these looks needs in a <style>. */
export const priceListCss = (...looks: readonly PriceListLook[]): string => SHARED + looks.map((look) => LOOKS[look]).join("");
