import { svgUrl, woven, type Drawing } from "../svg";

// «بساط السماوة»: the list as one rug. Every product is a band of the weave,
// its photo in a frame with stepped corners, teeth and diamonds between them.

export const RED = "#a3201f";
const BLACK = "#1c1412";
export const CREAM = "#f4e6c9";
export const GOLD = "#f0b02f";
const THREADS = { r: RED, k: BLACK, c: CREAM, g: GOLD, o: "#e06a1c", b: "#24406f" };

const band = (rows: readonly string[]): Drawing => [rows[0].length * 4, rows.length * 4, `<g shape-rendering='crispEdges'>${woven(rows, THREADS, 4)}</g>`];

/** The teeth where two bands meet. */
const TEETH = band(["cccccccc", "kkkcckkk", "kkcccckk", "kcccccck", "cccccccc"]);
export const DIAMONDS = band([
  "cccccccccccccccccc",
  "kkkkkkkkgkkkkkkkkk",
  "kkkkkkkgggkkkkkkkk",
  "kkokkkgggggkkkokkk",
  "kooookggrggkoooook",
  "ookoogggrrgggooook",
  "kookgggrrcrrgggook",
  "ookoogggrrgggooook",
  "kooookggrggkoooook",
  "kkokkkgggggkkkokkk",
  "kkkkkkkgggkkkkkkkk",
  "kkkkkkkkgkkkkkkkkk",
  "cccccccccccccccccc",
]);
export const CAMELS = band([
  "..................cc....",
  ".........cc.......ccc...",
  "........cccc.....cc.....",
  ".......cccccc....cc.....",
  "......cccccccc..ccc.....",
  ".....ccccccccccccc......",
  "....cccccccccccccc......",
  "...c.ccccccccccc........",
  "...c.cc.......cc........",
  ".....cc.......cc........",
  ".....c.c.....c.c........",
  ".....c.c.....c.c........",
  ".....c.c.....c.c........",
]);
export const FRINGE: Drawing = [12, 30, `<g stroke='${CREAM}' stroke-width='2.4' stroke-linecap='round' fill='none'><path d='M6 0V8M6 10Q3 18 3 29M6 10V29M6 10Q9 18 9 29'/></g><circle cx='6' cy='9' r='3' fill='${CREAM}'/>`];
/** A square whose corners go in by steps, as a loom draws them. */
const STEPS = (() => {
  const s = 7;
  const corner = [[0, 3 * s], [s, 3 * s], [s, 2 * s], [2 * s, 2 * s], [2 * s, s], [3 * s, s], [3 * s, 0]];
  const far = (v: number) => `${100 - v}%`;
  const near = (v: number) => `${v}%`;
  return `polygon(${[
    ...corner.map(([x, y]) => `${near(x)} ${near(y)}`),
    ...[...corner].reverse().map(([x, y]) => `${far(x)} ${near(y)}`),
    ...corner.map(([x, y]) => `${far(x)} ${far(y)}`),
    ...[...corner].reverse().map(([x, y]) => `${near(x)} ${far(y)}`),
  ].join(",")})`;
})();

export const SADU_CSS = `
.pl-sadu{--letter:.58;--digit:.625;background:#d9bd8c;color:${CREAM};font-family:var(--pl-changa),var(--pl-changa-latin),"Noto Sans Arabic",sans-serif}
.pl-sadu .pl-top{position:relative;background:${RED};text-align:center}
.pl-sadu .pl-top::before,.pl-sadu .pl-top::after{content:"";display:block;background:${svgUrl(DIAMONDS)} 50% 0/auto 100% round no-repeat}
.pl-sadu .pl-top::after{background-image:${svgUrl(CAMELS)}}
.pl-sadu .pl-shop{font-size:var(--pl-shop);font-weight:800;line-height:1.3}
.pl-sadu .pl-sub{display:flex;justify-content:center;font-weight:600;color:${GOLD};line-height:1.3}
.pl-sadu .pl-line{--ground:${BLACK};background:var(--ground)}
.pl-sadu .pl-line:nth-child(4n+2){--ground:${RED}}
.pl-sadu .pl-line:nth-child(4n+3){--ground:#24406f}
.pl-sadu .pl-line:nth-child(4n){--ground:#a54a12}
.pl-sadu .pl-line::after{content:"";display:block;background:${svgUrl(TEETH)} 50% 0/auto 100%}
.pl-sadu .pl-photo{display:block;flex:none;clip-path:${STEPS};background:${CREAM};color:${RED}}
.pl-sadu .pl-photo img,.pl-sadu .pl-letter{clip-path:${STEPS};width:100%;height:100%;object-fit:cover}
.pl-sadu .pl-who{min-width:0}
.pl-sadu .pl-name{font-weight:700;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-sadu .pl-detail{line-height:1.4;opacity:.85}
.pl-sadu .pl-price{font-weight:800;line-height:1.1;color:${GOLD}}
.pl-sadu .pl-price .pl-was{font-weight:500;color:${CREAM};opacity:.75}
.pl-sadu .pl-out .pl-photo img{filter:grayscale(1);opacity:.5}
.pl-sadu.pl-phone{padding-top:26px;background:${svgUrl(FRINGE)} 50% 0/auto 26px repeat-x #b98d55}
.pl-sadu.pl-phone .pl-top::before{height:40px}
.pl-sadu.pl-phone .pl-top::after{height:39px;margin-top:14px}
.pl-sadu.pl-phone .pl-logo{width:54px;height:54px;margin:14px auto 0}
.pl-sadu.pl-phone .pl-shop{padding:8px 20px 0}
.pl-sadu.pl-phone .pl-sub{font-size:16px;gap:14px}
.pl-sadu.pl-phone .pl-lock{font-size:14.5px;justify-content:center}
.pl-sadu.pl-phone .pl-line::after{height:16px}
.pl-sadu.pl-phone .pl-item{position:relative;padding:14px 14px 12px}
.pl-sadu.pl-phone .pl-link{display:grid;grid-template:1fr auto/126px 1fr;column-gap:12px;min-height:126px}
.pl-sadu.pl-phone .pl-photo{grid-row:1/3;width:126px;height:126px;padding:5px}
.pl-sadu.pl-phone .pl-who{align-self:end}
.pl-sadu.pl-phone .pl-price{padding-bottom:12px;min-height:48px;align-content:center}
.pl-sadu.pl-phone .pl-name{font-size:20px}
.pl-sadu.pl-phone .pl-detail{font-size:14.5px}
.pl-sadu.pl-phone .pl-price{--most:32px;--room:124px}
.pl-sadu.pl-phone:has(.pl-lock) .pl-price{--room:106px}
.pl-sadu.pl-phone .pl-price .pl-was{display:block;margin:0;font-size:16px;line-height:1}
.pl-sadu .pl-add{position:absolute;bottom:18px;inset-inline-end:14px}
.pl-sadu .pl-step{background:${CREAM};color:${BLACK};border-radius:0}
.pl-sadu .pl-step[data-on]{background:${GOLD}}
.pl-sadu .pl-gone{background:${CREAM};color:${BLACK};padding:4px 12px;opacity:1}
.pl-sadu.pl-phone .pl-group{background:${CREAM};color:${RED};text-align:center;font-size:25px;font-weight:800;line-height:1.7}
.pl-sadu .pl-bar>*{background:${GOLD};color:${BLACK};border-radius:0;box-shadow:0 0 0 4px ${BLACK}}
.pl-sadu.pl-phone .pl-none{background:${BLACK};padding:40px 20px;text-align:center;font-size:19px;font-weight:600}
.pl-sadu.pl-pic{display:flex;flex-direction:column;padding:48px 40px;background:${svgUrl(FRINGE)} 50% 0/auto 48px repeat-x,${svgUrl(FRINGE)} 50% 100%/auto 48px repeat-x #b98d55}
.pl-sadu.pl-pic .pl-top{flex:none}
.pl-sadu.pl-pic .pl-top::before{height:65px}
.pl-sadu.pl-pic .pl-top::after{height:65px}
.pl-sadu.pl-pic .pl-shop{padding:18px 240px 0}
.pl-sadu.pl-pic .pl-sub{font-size:36px;gap:26px;padding-bottom:10px}
.pl-sadu.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column}
.pl-sadu.pl-pic .pl-line{flex:1 1 0;min-height:0;display:grid;grid-template:minmax(0,1fr) 25px/repeat(2,minmax(0,1fr))}
.pl-sadu.pl-pic .pl-line[data-of="1"]{grid-template-columns:minmax(0,1fr)}
.pl-sadu.pl-pic .pl-line::after{height:25px;grid-column:1/-1}
.pl-sadu.pl-pic .pl-item{display:grid;grid-template:minmax(0,1fr) auto/auto 1fr;column-gap:22px;padding:9px 20px;min-width:0}
.pl-sadu.pl-pic .pl-photo{grid-row:1/3;height:100%;aspect-ratio:1;padding:7px}
.pl-sadu.pl-pic .pl-who{align-self:end}
.pl-sadu.pl-pic .pl-name{font-size:29px;line-height:1.24}
.pl-sadu.pl-pic .pl-detail{font-size:22px;line-height:1.35}
.pl-sadu.pl-pic .pl-price{--most:54px;--room:250px;line-height:1.04;padding-bottom:4px}
.pl-sadu.pl-pic .pl-price .pl-was{display:block;margin:0;font-size:23px;line-height:1}
.pl-sadu.pl-pic .pl-line[data-of="1"] .pl-item{justify-content:center;grid-template-columns:auto auto;column-gap:36px}
.pl-sadu.pl-pic .pl-line[data-of="1"] .pl-name{font-size:46px}
.pl-sadu.pl-pic .pl-line[data-of="1"] .pl-detail{font-size:30px}
.pl-sadu.pl-pic .pl-line[data-of="1"] .pl-price{--most:92px;--room:480px}
.pl-sadu.pl-pic .pl-logo{position:absolute;top:92px;inset-inline-start:40px;width:120px;height:120px}
.pl-sadu.pl-pic:is([data-count="4"],[data-count="7"]) .pl-line[data-of="1"] .pl-name{font-size:36px}
.pl-sadu.pl-pic:is([data-count="4"],[data-count="7"]) .pl-line[data-of="1"] .pl-detail{font-size:25px}
.pl-sadu.pl-pic:is([data-count="4"],[data-count="7"]) .pl-line[data-of="1"] .pl-price{--most:72px}
.pl-sadu.pl-pic:is([data-count="5"],[data-count="6"]) .pl-line[data-of="2"] .pl-item{align-content:center;align-items:center;grid-template-rows:auto auto}
.pl-sadu.pl-pic:is([data-count="5"],[data-count="6"]) .pl-line[data-of="2"] .pl-photo{height:196px}
.pl-sadu.pl-pic[data-count="1"] .pl-item{align-content:center;grid-template-rows:auto auto}
.pl-sadu.pl-pic[data-count="1"] .pl-photo{height:480px}
.pl-sadu.pl-pic .pl-foot{position:absolute;top:130px;inset-inline-end:62px;width:176px;height:176px;padding:12px;background:${CREAM};color:${BLACK}}
.pl-sadu.pl-pic .pl-foot p{display:none}
`;
