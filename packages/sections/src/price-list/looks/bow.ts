import { svgUrl, type Drawing } from "../svg";

// «الفيونكة»: a gift, tied. A cherry ribbon knotted over the shop's name,
// every product on a lace doily with its price on a ribbon's tail.

export const CHERRY = "#b5122f";

/** A flat bow, its loops, its knot and two tails. */
export const BOW: Drawing = [
  300,
  190,
  `<g fill='${CHERRY}'><path d='M138 78C104 96 70 128 44 186L78 172L92 188C104 146 126 116 150 96Z'/><path d='M162 78C196 96 230 128 256 186L222 172L208 188C196 146 174 116 150 96Z'/></g><g fill='${CHERRY}' stroke='#fdeef0' stroke-width='5' stroke-linejoin='round'><path d='M146 70C112 18 58 -4 26 12C2 26 6 104 30 122C60 142 116 118 146 88Z'/><path d='M154 70C188 18 242 -4 274 12C298 26 294 104 270 122C240 142 184 118 154 88Z'/></g><g fill='none' stroke='#fdeef0' stroke-width='4' stroke-linecap='round'><path d='M136 76C112 60 84 50 58 50M136 84C112 90 88 98 66 98M164 76C188 60 216 50 242 50M164 84C188 90 212 98 234 98'/></g><rect x='128' y='54' width='44' height='50' rx='15' fill='${CHERRY}' stroke='#fdeef0' stroke-width='5'/>`,
];

/** Lace: scallops around, a ring of holes inside them. */
export const LACE = ((): Drawing => {
  const around = (count: number, reach: number, art: (x: number, y: number) => string) =>
    Array.from({ length: count }, (_, i) => {
      const turn = (i * 2 * Math.PI) / count;
      return art(Math.round((100 + reach * Math.sin(turn)) * 10) / 10, Math.round((100 - reach * Math.cos(turn)) * 10) / 10);
    }).join("");
  return [
    200,
    200,
    `<g fill='#fffaf6'><circle cx='100' cy='100' r='88'/>${around(22, 86, (x, y) => `<circle cx='${x}' cy='${y}' r='13'/>`)}</g><g fill='#f6c9d0'>${around(22, 87, (x, y) => `<circle cx='${x}' cy='${y}' r='4.4'/>`)}${around(44, 76.5, (x, y) => `<circle cx='${x}' cy='${y}' r='1.7'/>`)}</g>`,
  ];
})();

/** A ribbon's end, cut like a swallow's tail on both sides. */
const RIBBON = "polygon(0 0,100% 0,calc(100% - .32em) 50%,100% 100%,0 100%,.32em 50%)";

export const BOW_CSS = `
.pl-bow{--letter:.58;--digit:.664;--around:1.9;background:#f9dadf;color:#5b1322;font-family:var(--pl-marhey),var(--pl-marhey-latin),"Noto Sans Arabic",sans-serif}
.pl-bow .pl-top{position:relative;text-align:center}
.pl-bow .pl-top::before{content:"";display:block;margin:auto;background:${svgUrl(BOW)} 50% 0/100% 100% no-repeat}
.pl-bow .pl-shop{font-family:var(--pl-lemonada),var(--pl-lemonada-latin),"Noto Sans Arabic",sans-serif;font-size:var(--pl-shop);font-weight:700;line-height:1.35;padding-bottom:.22em;color:${CHERRY}}
.pl-bow .pl-sub{display:flex;justify-content:center;font-weight:500}
.pl-bow .pl-item{position:relative;text-align:center}
.pl-bow .pl-photo{display:block;margin:auto;background:${svgUrl(LACE)} 0 0/100% 100%}
.pl-bow .pl-photo img,.pl-bow .pl-letter{border-radius:50%;object-fit:cover;width:100%;height:100%;background:#fdeef0;color:${CHERRY};opacity:1}
.pl-bow .pl-name{font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-bow .pl-detail{line-height:1.4;color:#96495a}
.pl-bow .pl-price{display:grid;justify-items:center;font-weight:700;line-height:1;letter-spacing:-.02em}
.pl-bow .pl-price>span{background:${CHERRY};color:#fffaf6;clip-path:${RIBBON};padding:.28em .62em .32em}
.pl-bow .pl-price .pl-was{margin:.3em 0 0;font-weight:500;letter-spacing:0;color:#96495a;opacity:1}
.pl-bow .pl-from{font-size:.42em;margin-inline-end:.2em}
.pl-bow .pl-out .pl-photo img{filter:grayscale(.8);opacity:.5}
.pl-bow.pl-phone .pl-top{padding:18px 24px 6px}
.pl-bow.pl-phone .pl-top::before{width:206px;height:130px;margin-bottom:-4px}
.pl-bow.pl-phone .pl-logo{width:56px;height:56px;margin:10px auto 0;position:relative}
.pl-bow.pl-phone .pl-shop{position:relative}
.pl-bow.pl-phone .pl-sub{font-size:16px;gap:14px;margin-top:2px}
.pl-bow.pl-phone .pl-lock{font-size:14.5px;justify-content:center;font-weight:500}
.pl-bow.pl-phone .pl-part{padding:18px 12px 0}
.pl-bow.pl-phone .pl-group{font-size:22px;font-weight:700;text-align:center;color:${CHERRY};padding:6px 0 14px}
.pl-bow.pl-phone .pl-line{display:flex;justify-content:center;gap:6px;margin-bottom:26px}
.pl-bow.pl-phone .pl-item{flex:0 0 180px;min-width:0}
.pl-bow.pl-phone .pl-photo{width:176px;height:176px;padding:25px}
.pl-bow.pl-phone .pl-name{font-size:17px;margin-top:6px}
.pl-bow.pl-phone .pl-detail{font-size:14px}
.pl-bow.pl-phone .pl-price{--most:25px;--room:178px;margin-top:8px}
.pl-bow.pl-phone .pl-price .pl-was{font-size:15px}
.pl-bow .pl-add{position:absolute;top:132px;inset-inline-end:14px}
.pl-bow .pl-step{background:#fffaf6;color:${CHERRY};box-shadow:0 0 0 2.5px ${CHERRY}}
.pl-bow .pl-gone{background:#5b1322;color:#fffaf6;border-radius:99px;padding:4px 14px;opacity:1}
.pl-bow .pl-bar>*{background:${CHERRY};color:#fffaf6;box-shadow:0 0 0 4px #fdeef0}
.pl-bow.pl-phone .pl-none{padding:30px;text-align:center;font-size:18px}
.pl-bow.pl-pic{display:flex;flex-direction:column}
.pl-bow.pl-pic::before{content:"";position:absolute;inset:26px;border:7px solid ${CHERRY};border-radius:44px}
.pl-bow.pl-pic .pl-top{flex:none;padding:0 245px;min-height:330px}
.pl-bow.pl-pic .pl-top::before{width:300px;height:190px;margin-bottom:-2px}
.pl-bow.pl-pic .pl-logo{position:absolute;top:92px;inset-inline-start:74px;width:112px;height:112px}
.pl-bow.pl-pic .pl-sub{font-size:33px;gap:26px;margin-top:2px}
.pl-bow.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;padding:20px 48px 50px;--d:236px;--most:45px;--room:238px}
.pl-bow.pl-pic .pl-line{flex:1 1 0;min-height:0;display:flex;justify-content:center;align-items:flex-start}
.pl-bow.pl-pic .pl-item{flex:0 1 252px;min-width:0;padding:0 4px}
.pl-bow.pl-pic .pl-line[data-of="3"]{--d:250px;--room:318px}
.pl-bow.pl-pic .pl-line[data-of="3"] .pl-item{flex-basis:326px}
.pl-bow.pl-pic .pl-line:is([data-of="1"],[data-of="2"]){--d:254px;--room:392px}
.pl-bow.pl-pic .pl-line:is([data-of="1"],[data-of="2"]) .pl-item{flex-basis:400px}
.pl-bow.pl-pic[data-count="3"] .pl-line{align-items:center;--d:318px;--most:60px}
.pl-bow.pl-pic:is([data-count="1"],[data-count="2"]) .pl-line{align-items:center;--d:440px;--most:80px}
.pl-bow.pl-pic[data-count="2"] .pl-line .pl-item{flex-basis:480px}
.pl-bow.pl-pic[data-count="1"] .pl-line{--d:580px;--room:752px}
.pl-bow.pl-pic[data-count="1"] .pl-line .pl-item{flex-basis:760px}
.pl-bow.pl-pic .pl-photo{width:var(--d);height:var(--d);padding:calc(var(--d)*.142)}
.pl-bow.pl-pic .pl-name{font-size:30px;margin-top:4px}
.pl-bow.pl-pic .pl-detail{font-size:23px}
.pl-bow.pl-pic .pl-price{margin-top:8px}
.pl-bow.pl-pic:is([data-count="1"],[data-count="2"]) .pl-name{font-size:48px}
.pl-bow.pl-pic:is([data-count="1"],[data-count="2"]) .pl-detail{font-size:34px}
.pl-bow.pl-pic .pl-price .pl-was{font-size:25px}
.pl-bow.pl-pic .pl-foot{position:absolute;top:70px;inset-inline-end:74px;width:158px;display:grid;justify-items:center;gap:6px}
.pl-bow.pl-pic .pl-qr{width:158px;height:158px;padding:13px;border-radius:20px;background:#fffaf6}
.pl-bow.pl-pic .pl-foot p{font-size:18px;font-weight:500;line-height:1.3;text-align:center;text-wrap:balance}
`;
