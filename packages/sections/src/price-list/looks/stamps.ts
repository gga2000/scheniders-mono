import { svgUrl, type Drawing } from "../svg";

// «الطوابع»: the list as post. The shop's name is on an airmail envelope, the
// day is its postmark, and every product is a stamp with its price for a value.

/**
 * A sheet of stamp paper as a border: teeth cut along each side, repeated
 * whole. Its middle is cut out: the browser copies a border into the picture's
 * file with its middle filled, which would lay paper over the stamp's colour.
 */
const TEETH = svgUrl([
  30,
  30,
  `<path fill='#fffdf6' fill-rule='evenodd' d='M0 0H30V30H0ZM10 10H20V20H10Z${[5, 15, 25]
    .flatMap((at) => [[at, 0], [at, 30], [0, at], [30, at]])
    .map(([x, y]) => `M${x - 3.1} ${y}a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0 -6.2 0Z`)
    .join("")}'/>`,
]);
/** The red and blue stripes along an airmail envelope's edge. */
export const STRIPES: Drawing = [96, 24, "<path fill='#fffdf6' d='M0 0H96V24H0Z'/><path fill='#d5402b' d='M14 0H38L24 24H0Z'/><path fill='#274b9b' d='M62 0H86L72 24H48Z'/>"];
/** The post office's mark: two rings, and the waves that cancel a stamp. */
export const POSTMARK: Drawing = [
  220,
  120,
  `<g fill='none' stroke='#2a2433' stroke-width='2.6'><circle cx='60' cy='60' r='55'/><circle cx='60' cy='60' r='46' stroke-width='1.6'/>${[36, 50, 64, 78]
    .map((y) => `<path d='M118 ${y}q12 -9 24 0t24 0t24 0t24 0'/>`)
    .join("")}</g>`,
];

/** The fine waves an engraver fills a stamp's ground with. */
export const WAVES: Drawing = [40, 9, "<path d='M0 4.5q10 -5 20 0t20 0' fill='none' stroke='#fff' stroke-opacity='.17' stroke-width='1.3'/>"];

export const STAMPS_CSS = `
.pl-stamps{--digit:.562;background:#ecdcbf;color:#2a2433;font-family:var(--pl-lalezar),var(--pl-lalezar-latin),"Noto Sans Arabic",sans-serif}
.pl-stamps .pl-top{position:relative;background:#f8efdd}
.pl-stamps .pl-top::after{content:"";position:absolute;left:0;right:0;bottom:0;background:${svgUrl(STRIPES)} 0 0/auto 100%}
.pl-stamps .pl-shop{font-size:var(--pl-shop);font-weight:400;line-height:1.12;color:#274b9b}
.pl-stamps .pl-day{display:grid;place-items:center;text-align:center;text-wrap:balance;background:${svgUrl(POSTMARK)} 0 0/100% 100% no-repeat;transform:rotate(-9deg);line-height:1.1}
.pl-stamps .pl-item{position:relative;--ink:#d5402b}
.pl-stamps .pl-item[data-tone="1"]{--ink:#1c7a6c}
.pl-stamps .pl-item[data-tone="2"]{--ink:#274b9b}
.pl-stamps .pl-item[data-tone="3"]{--ink:#b8790c}
.pl-stamps .pl-item[data-tone="4"]{--ink:#7c2f62}
.pl-stamps .pl-link,.pl-stamps.pl-pic .pl-item{display:flex;flex-direction:column;border:solid transparent;border-image:${TEETH} 10 round;background:${svgUrl(WAVES)} padding-box,var(--ink) padding-box;color:#fffdf6;text-align:center}
.pl-stamps .pl-photo{display:block;flex:none;background:#f3e6cf;color:var(--ink);overflow:hidden}
.pl-stamps .pl-photo img{display:block;width:100%;height:100%;object-fit:cover}
.pl-stamps .pl-who{flex:1;display:flex;flex-direction:column;justify-content:center}
.pl-stamps .pl-name{line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-stamps .pl-detail{line-height:1.3;opacity:.85}
.pl-stamps .pl-price{display:flex;flex-direction:column;align-items:center;line-height:1;letter-spacing:.01em}
.pl-stamps .pl-price .pl-was{margin:.15em 0 0;opacity:.85}
.pl-stamps .pl-from{font-weight:400;font-size:.42em;margin-inline-end:.2em}
.pl-stamps .pl-out .pl-photo img{filter:grayscale(1);opacity:.55}
.pl-stamps.pl-phone .pl-top{padding:24px 22px 44px;min-height:176px}
.pl-stamps.pl-phone .pl-top::after{height:18px}
.pl-stamps.pl-phone .pl-shop{max-width:212px}
.pl-stamps.pl-phone .pl-logo{width:54px;height:54px;margin-bottom:6px}
.pl-stamps.pl-phone .pl-sub{font-size:19px;margin-top:2px}
.pl-stamps.pl-phone .pl-day{position:absolute;top:26px;inset-inline-end:12px;width:170px;height:93px;font-size:16px;padding:0 92px 0 13px}
.pl-stamps.pl-phone .pl-part{padding:18px 14px 0}
.pl-stamps.pl-phone .pl-group{font-size:26px;font-weight:400;line-height:1.2;padding:4px 8px 12px;color:#274b9b}
.pl-stamps.pl-phone .pl-line{display:flex;gap:12px;margin-bottom:16px}
.pl-stamps.pl-phone .pl-item{flex:1 1 0;min-width:0;max-width:calc(50% - 6px);rotate:-.8deg}
.pl-stamps.pl-phone .pl-item:nth-child(2){rotate:1deg}
.pl-stamps.pl-phone .pl-line:nth-child(even) .pl-item{rotate:.9deg}
.pl-stamps.pl-phone .pl-line:nth-child(even) .pl-item:nth-child(2){rotate:-1.2deg}
.pl-stamps.pl-phone .pl-link{border-width:10px;padding:7px 7px 10px;height:100%}
.pl-stamps.pl-phone .pl-photo{height:142px}
.pl-stamps.pl-phone .pl-who{padding:8px 0 4px}
.pl-stamps.pl-phone .pl-name{font-size:19px}
.pl-stamps.pl-phone .pl-detail{font-size:15px}
.pl-stamps.pl-phone .pl-price{--most:35px;--room:140px}
.pl-stamps.pl-phone .pl-price .pl-was{font-size:17px}
.pl-stamps .pl-add{position:absolute;top:126px;inset-inline-end:12px}
.pl-stamps .pl-step{background:#fffdf6;color:#2a2433;box-shadow:0 2px 8px #0003}
.pl-stamps .pl-gone{background:#2a2433;color:#fffdf6;border-radius:99px;padding:4px 14px;opacity:1}
.pl-stamps .pl-bar>*{background:#274b9b;color:#fffdf6;font-weight:400;box-shadow:0 0 0 4px #fffdf6}
.pl-stamps .pl-lock{font-size:16px}
.pl-stamps.pl-phone .pl-none{padding:40px 22px;font-size:20px}
.pl-stamps.pl-pic{display:flex;flex-direction:column}
.pl-stamps.pl-pic .pl-top{height:330px;flex:none;padding:0 60px 36px;display:grid;grid-template-columns:auto 1fr;align-content:center;justify-items:start;column-gap:18px}
.pl-stamps.pl-pic .pl-top::after{height:36px}
.pl-stamps.pl-pic .pl-shop{max-width:446px;grid-area:1/1/2/3}
.pl-stamps.pl-pic .pl-sub{font-size:42px}
.pl-stamps.pl-pic .pl-day{position:absolute;top:92px;inset-inline-end:262px;width:330px;height:180px;font-size:31px;padding:0 178px 0 24px}
.pl-stamps.pl-pic .pl-logo{grid-area:2/1;width:64px;height:64px}
.pl-stamps.pl-pic .pl-logo~.pl-sub{grid-area:2/2;align-self:center}
.pl-stamps.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;gap:26px;padding:34px 34px 36px}
.pl-stamps.pl-pic .pl-line{flex:1 1 0;min-height:0;display:flex;gap:22px;justify-content:center}
.pl-stamps.pl-pic .pl-item{flex:1 1 0;min-width:0;border-width:18px;padding:12px 12px 16px;rotate:-.7deg}
.pl-stamps.pl-pic .pl-item:nth-child(even){rotate:.8deg}
.pl-stamps.pl-pic .pl-line:not([data-of="4"]) .pl-item{max-width:316px}
.pl-stamps.pl-pic[data-count="3"] .pl-line{align-items:center}
.pl-stamps.pl-pic[data-count="3"] .pl-item{height:640px}
.pl-stamps.pl-pic[data-count="4"] .pl-line .pl-item{max-width:404px}
.pl-stamps.pl-pic[data-count="2"] .pl-line .pl-item{max-width:474px}
.pl-stamps.pl-pic[data-count="1"] .pl-line .pl-item{max-width:690px}
.pl-stamps.pl-pic .pl-photo{flex:1;min-height:0}
.pl-stamps.pl-pic .pl-who{flex:none;padding:12px 0 6px}
.pl-stamps.pl-pic .pl-name{font-size:32px}
.pl-stamps.pl-pic .pl-detail{font-size:24px}
.pl-stamps.pl-pic .pl-price{--most:58px;--room:182px}
.pl-stamps.pl-pic :is([data-of="2"],[data-of="3"]) .pl-price{--room:258px}
.pl-stamps.pl-pic .pl-price .pl-was{font-size:26px}
.pl-stamps.pl-pic[data-count="2"] .pl-name{font-size:44px}
.pl-stamps.pl-pic[data-count="2"] .pl-line .pl-price{--most:92px;--room:416px}
.pl-stamps.pl-pic[data-count="1"] .pl-name{font-size:58px}
.pl-stamps.pl-pic[data-count="1"] .pl-price{--most:132px;--room:632px}
.pl-stamps.pl-pic .pl-foot{position:absolute;top:34px;inset-inline-end:44px;width:204px;height:232px;border:15px solid transparent;border-image:${TEETH} 10 round;background:#fffdf6 padding-box;rotate:2deg;display:grid;justify-items:center;align-content:center;gap:4px}
.pl-stamps.pl-pic .pl-qr{width:150px;height:150px}
.pl-stamps.pl-pic .pl-foot p{font-size:18px;line-height:1.1;text-align:center;text-wrap:balance}
`;
