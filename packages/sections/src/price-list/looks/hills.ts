import { levelLine, svgUrl } from "../svg";

// «التلال»: one landscape down the page. A row of products is a hill, each
// product the point it is read at: its photo on the white ridge, its price
// under it. The sun holds the shop's logo; in the picture, the code to scan.

/** Where each product's point sits, first to last, by how many share the hill: hundredths of the ridge, from its top. */
const ON_PHONE: Record<number, number[]> = { 1: [20], 2: [14, 84] };
/** In the picture the hill is low under the shop's name and high beside it. */
const IN_PICTURE: Record<number, number[]> = { 1: [50], 2: [72, 14], 3: [56, 84, 30], 4: [58, 88, 14, 52] };

interface Size {
  page: string;
  width: number;
  /** How far a ridge climbs, and how thick its line is. */
  climb: number;
  line: number;
  points: Record<number, number[]>;
}
const PHONE: Size = { page: "pl-phone", width: 390, climb: 92, line: 7, points: ON_PHONE };
const PICTURE: Size = { page: "pl-pic", width: 1080, climb: 124, line: 15, points: IN_PICTURE };

const heightOf = (point: number, { climb }: Size): number => Math.round((point / 100) * climb);

/** The ridge over its points, first product on the right, running off both sides. */
function ridge(points: readonly number[], size: Size): string {
  const step = size.width / points.length;
  const at = points.map((point, i): [number, number] => [Math.round(size.width - step * (i + 0.5)), heightOf(point, size)]).reverse();
  const off = (point: number) => heightOf(point > 50 ? 42 : 60, size);
  const reach = 2 * Math.round(step / 2);
  return levelLine([[at[0][0] - reach, off(points[points.length - 1])], ...at, [at[at.length - 1][0] + reach, off(points[0])]]);
}

/** Each row's hill and where its products stand on it. */
const hillsOf = (size: Size): string =>
  Object.entries(size.points)
    .map(([count, points]) => {
      const row = `.pl-hills.${size.page} .pl-line[data-of="${count}"]`;
      const height = size.climb + size.line * 2;
      const drawn = (art: string) => svgUrl([size.width, height, `<g transform='translate(0 ${size.line})'>${art}</g>`], true);
      const path = ridge(points, size);
      const hill = drawn(`<path d='${path}V${height}H-${size.width}Z'/>`);
      return (
        `${row}::before{-webkit-mask-image:${hill},linear-gradient(#000,#000);mask-image:${hill},linear-gradient(#000,#000)}` +
        `${row}::after{background-image:${drawn(`<path d='${path}' fill='none' stroke='#fff' stroke-width='${size.line}'/>`)}}` +
        points.map((point, i) => `${row} .pl-item:nth-child(${i + 1}){--y:${heightOf(point, size)}px}`).join("")
      );
    })
    .join("\n");

const strip = ({ page, climb, line }: Size): string => {
  const height = climb + line * 2;
  const row = `.pl-hills.${page} .pl-line`;
  return `${row}::before,${row}::after{top:${-line}px}
${row}::before{-webkit-mask-size:100% ${height}px,100% calc(100% - ${height - 1}px);mask-size:100% ${height}px,100% calc(100% - ${height - 1}px);-webkit-mask-position:0 0,0 ${height - 1}px;mask-position:0 0,0 ${height - 1}px}
${row}::after{height:${height}px}`;
};

export const HILLS_CSS = `
.pl-hills{--digit:.575;background:#d91f36;color:#fff;font-family:var(--pl-baloo),var(--pl-baloo-latin),"Noto Sans Arabic",sans-serif}
.pl-hills .pl-top{position:relative}
.pl-hills .pl-shop{font-size:var(--pl-shop);font-weight:800;line-height:1.06;letter-spacing:-.01em}
.pl-hills .pl-sub{font-weight:600;line-height:1.3}
.pl-hills .pl-sub span{display:block}
.pl-hills .pl-line{position:relative;display:flex;--hill:#1d1715;--price:#ffd29a}
.pl-hills .pl-line:nth-child(4n+2){--hill:#d91f36;--price:#fff}
.pl-hills .pl-line:nth-child(4n+3){--hill:#6a2a35;--price:#ffd29a}
.pl-hills .pl-line:nth-child(4n){--hill:#ffd29a;--price:#1d1715;color:#1d1715}
.pl-hills .pl-line::before,.pl-hills .pl-line::after{content:"";position:absolute;z-index:-1;left:0;right:0}
.pl-hills[data-reading=ltr] .pl-line::before,.pl-hills[data-reading=ltr] .pl-line::after{transform:scaleX(-1)}
.pl-hills .pl-line::before{background:var(--hill);-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat}
.pl-hills .pl-line::after{background-repeat:no-repeat;background-size:100% 100%}
.pl-hills .pl-item{position:relative;flex:1 1 0;min-width:0;text-align:center}
.pl-hills .pl-link{display:block}
.pl-hills .pl-photo{display:block;border-radius:50%;overflow:hidden;background:#f3e3cc;color:#6a2a35;margin:auto}
.pl-hills .pl-photo img{display:block;width:100%;height:100%;object-fit:cover}
.pl-hills .pl-name{font-weight:700;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-hills .pl-detail{line-height:1.3;opacity:.8}
.pl-hills .pl-price{display:flex;flex-direction:column;align-items:center;font-weight:800;line-height:1;letter-spacing:-.02em;color:var(--price)}
.pl-hills .pl-price .pl-was{font-weight:600;color:inherit;opacity:.7;margin:.1em 0 0;letter-spacing:0}
.pl-hills.pl-phone .pl-top{padding:26px 22px 0;min-height:150px}
.pl-hills.pl-phone .pl-top::before{content:"";position:absolute;z-index:-1;top:22px;inset-inline-end:20px;width:108px;height:108px;border-radius:50%;background:#ffd29a}
.pl-hills.pl-phone .pl-logo{position:absolute;top:36px;inset-inline-end:34px;width:80px;height:80px}
.pl-hills.pl-phone .pl-shop,.pl-hills.pl-phone .pl-sub{max-width:244px}
.pl-hills.pl-phone .pl-sub{font-size:17px;margin-top:8px}
.pl-hills.pl-phone .pl-part:first-of-type .pl-list:first-child{padding-top:74px}
.pl-hills.pl-phone .pl-line{padding:0 0 14px}
.pl-hills.pl-phone .pl-line::before{bottom:-110px}
.pl-hills.pl-phone .pl-part:last-of-type .pl-line:last-child::before{bottom:-200vh}
${strip(PHONE)}
.pl-hills.pl-phone .pl-item{padding:0 8px}
.pl-hills.pl-phone .pl-item:first-child,.pl-hills.pl-phone .pl-line:has(+[data-of="1"]) .pl-item{padding-bottom:58px}
.pl-hills.pl-phone .pl-photo{width:134px;height:134px;margin-top:calc(var(--y) - 67px);box-shadow:0 0 0 6px #fff}
.pl-hills.pl-phone .pl-name{font-size:19px;margin-top:14px}
.pl-hills.pl-phone .pl-detail{font-size:15px}
.pl-hills.pl-phone .pl-price{--most:34px;--room:178px;margin-top:6px}
.pl-hills.pl-phone .pl-price .pl-was{font-size:16px}
.pl-hills.pl-phone .pl-group{position:relative;display:table;margin:10px 22px 78px;padding:3px 16px;border-radius:99px;background:#fff;color:#1d1715;font-size:20px;font-weight:800;line-height:1.5}
.pl-hills.pl-phone .pl-none{padding:40px 22px;font-size:20px;font-weight:700}
.pl-hills .pl-add{position:absolute;top:calc(var(--y) + 30px);inset-inline-end:calc(50% - 74px)}
.pl-hills .pl-step{background:#fff;color:#1d1715;box-shadow:0 2px 10px #0003}
.pl-hills .pl-step[data-on]{background:#ffd29a}
.pl-hills .pl-gone{background:#1d1715;color:#fff;border-radius:99px;padding:4px 14px;opacity:1}
.pl-hills .pl-out .pl-photo img{filter:grayscale(1);opacity:.55}
.pl-hills .pl-bar>*{background:#ffd29a;color:#1d1715;box-shadow:0 0 0 5px #1d1715}
.pl-hills .pl-lock{font-size:15px;font-weight:600}
${hillsOf(PHONE)}
.pl-hills.pl-pic{display:flex;flex-direction:column}
.pl-hills.pl-pic .pl-top{padding:46px 60px 0;min-height:404px;flex:none;display:grid;grid-template-columns:auto 1fr;align-items:center;align-content:start;gap:22px 20px}
.pl-hills.pl-pic .pl-shop{grid-column:1/-1;grid-row:1;max-width:540px}
.pl-hills.pl-pic .pl-logo{width:84px;height:84px}
.pl-hills.pl-pic .pl-logo~.pl-shop{font-size:calc(var(--pl-shop)*.86)}
.pl-hills.pl-pic .pl-sub{font-size:36px;display:flex;gap:22px}
.pl-hills.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;padding-top:24px;--d:206px;--name:35px;--big:64px}
.pl-hills.pl-pic .pl-line{flex:1 1 0;min-height:0}
.pl-hills.pl-pic .pl-line[data-of="3"]{--d:228px}
.pl-hills.pl-pic .pl-line[data-of="2"]{--d:262px}
.pl-hills.pl-pic .pl-line::before{bottom:-240px}
.pl-hills.pl-pic[data-count="1"] .pl-list{padding-top:210px;--name:64px;--big:150px}
.pl-hills.pl-pic[data-count="1"] .pl-line{--d:520px}
.pl-hills.pl-pic[data-count="2"] .pl-list{padding-top:190px;--name:52px;--big:108px}
.pl-hills.pl-pic[data-count="2"] .pl-line{--d:430px}
.pl-hills.pl-pic[data-count="3"] .pl-list{padding-top:170px;--name:44px;--big:86px}
.pl-hills.pl-pic[data-count="3"] .pl-line{--d:316px}
${strip(PICTURE)}
.pl-hills.pl-pic .pl-item{padding:0 10px}
.pl-hills.pl-pic .pl-photo{width:var(--d);height:var(--d);margin-top:calc(var(--y) - var(--d)/2);box-shadow:0 0 0 12px #fff}
.pl-hills.pl-pic .pl-name{font-size:var(--name);margin-top:26px}
.pl-hills.pl-pic .pl-detail{font-size:calc(var(--name)*.78)}
.pl-hills.pl-pic .pl-price{--most:var(--big);--room:calc(1080px/var(--of) - 26px);margin-top:6px}
.pl-hills.pl-pic .pl-from{font-size:.42em}
.pl-hills.pl-pic .pl-price .pl-was{position:absolute;left:50%;top:calc(var(--y) + var(--d)/2);transform:translate(-50%,-62%);margin:0;padding:.08em .5em;border-radius:99px;background:#fff;color:#1d1715;font-size:calc(var(--big)*.44);font-weight:700;opacity:1}
.pl-hills.pl-pic .pl-foot{position:absolute;top:40px;inset-inline-end:48px;width:284px;height:284px;border-radius:50%;background:#ffd29a;color:#1d1715;display:grid;justify-items:center;align-content:center}
.pl-hills.pl-pic .pl-qr{width:160px;height:160px}
.pl-hills.pl-pic .pl-foot p{font-size:20px;font-weight:700;line-height:1.15;width:180px;text-align:center;text-wrap:balance;margin-top:8px}
${hillsOf(PICTURE)}
`;
