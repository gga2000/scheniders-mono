import { svgUrl, type Drawing } from "../svg";

// «المخمل»: a jeweller's tray. Bottle green, one thin champagne line, and
// every photo cut like a stone.

export const GREEN = "#0d2f29";
export const GOLD = "#e4c88f";
const CUT = "polygon(29.3% 0,70.7% 0,100% 29.3%,100% 70.7%,70.7% 100%,29.3% 100%,0 70.7%,0 29.3%)";

/** Half a sun of fine rays between two arcs, hung from the top edge. */
export const RAYS = ((): Drawing => {
  const rays = Array.from({ length: 25 }, (_, i) => {
    const turn = (Math.PI * i) / 24;
    const at = (reach: number) => `${(200 + reach * Math.cos(turn)).toFixed(1)} ${(reach * Math.sin(turn)).toFixed(1)}`;
    return `M${at(i % 2 ? 78 : 62)}L${at(i % 2 ? 150 : 178)}`;
  }).join("");
  return [400, 190, `<path d='${rays}M138 0a62 62 0 0 0 124 0M22 0a178 178 0 0 0 356 0M14 0a186 186 0 0 0 372 0M168 0a32 32 0 0 0 64 0' fill='none' stroke='${GOLD}' stroke-width='1.5'/>`];
})();
/** A double line that cuts its own corners. */
const FRAME = svgUrl([120, 120, `<path d='M37 3H83L117 37V83L83 117H37L3 83V37ZM41 13H79L107 41V79L79 107H41L13 79V41Z' fill='none' stroke='${GOLD}' stroke-width='2.4'/>`]);

export const VELVET_CSS = `
.pl-velvet{--digit:.538;background:${GREEN};color:#f4ead4;font-family:var(--pl-alyamama),var(--pl-alyamama-latin),"Noto Sans Arabic",sans-serif;font-weight:400;text-align:center}
.pl-velvet .pl-top::before{content:"";display:block;margin:auto;background:${svgUrl(RAYS)} 50% 0/100% 100% no-repeat}
.pl-velvet .pl-shop{font-size:var(--pl-shop);font-weight:300;line-height:1.3;color:${GOLD}}
.pl-velvet .pl-sub{display:flex;justify-content:center;font-weight:400;opacity:.9}
.pl-velvet .pl-line{display:flex;justify-content:center}
.pl-velvet .pl-photo{position:relative;display:block;margin:auto;clip-path:${CUT};background:${GOLD};color:${GOLD}}
.pl-velvet .pl-photo::before{content:"";position:absolute;inset:var(--hair);clip-path:${CUT};background:${GREEN}}
.pl-velvet .pl-photo img,.pl-velvet .pl-letter{position:relative;clip-path:${CUT};width:100%;height:100%;object-fit:cover}
.pl-velvet .pl-letter{background:#16423a;font-weight:300;opacity:1}
.pl-velvet .pl-name{font-weight:400;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-velvet .pl-detail{line-height:1.4;opacity:.7}
.pl-velvet .pl-price{display:grid;justify-items:center;font-weight:500;line-height:1;color:${GOLD};letter-spacing:.01em}
.pl-velvet .pl-price .pl-was{margin:.25em 0 0;font-weight:400;color:#f4ead4;opacity:.65}
.pl-velvet .pl-out .pl-photo img{filter:grayscale(1);opacity:.4}
.pl-velvet.pl-phone{--hair:1.5px}
.pl-velvet.pl-phone .pl-top::before{width:280px;height:133px}
.pl-velvet.pl-phone .pl-top{padding:0 24px}
.pl-velvet.pl-phone .pl-logo{width:56px;height:56px;margin:14px auto 0}
.pl-velvet.pl-phone .pl-shop{margin-top:18px}
.pl-velvet.pl-phone .pl-sub{font-size:16px;gap:16px;margin-top:6px}
.pl-velvet.pl-phone .pl-lock{justify-content:center;font-size:14.5px}
.pl-velvet.pl-phone .pl-part{padding:34px 14px 0}
.pl-velvet.pl-phone .pl-group{font-size:29px;font-weight:300;color:${GOLD};line-height:1.3;margin-bottom:20px}
.pl-velvet.pl-phone .pl-line{gap:14px;margin-bottom:30px;padding-bottom:4px}
.pl-velvet.pl-phone .pl-item{position:relative;flex:0 0 174px;min-width:0}
.pl-velvet.pl-phone .pl-item:nth-child(2){margin-top:52px;margin-bottom:-52px}
.pl-velvet.pl-phone .pl-line:has(+[data-of="1"]) .pl-item:nth-child(2){margin-bottom:0}
.pl-velvet.pl-phone .pl-part:last-of-type{padding-bottom:60px}
.pl-velvet.pl-phone .pl-photo{width:174px;height:174px;padding:8px}
.pl-velvet.pl-phone .pl-name{font-size:18px;margin-top:12px}
.pl-velvet.pl-phone .pl-detail{font-size:14.5px}
.pl-velvet.pl-phone .pl-price{--most:28px;--room:172px;margin-top:6px}
.pl-velvet.pl-phone .pl-price .pl-was{font-size:15px}
.pl-velvet .pl-add{position:absolute;top:136px;inset-inline-end:2px}
.pl-velvet .pl-step{background:${GREEN};color:${GOLD};box-shadow:0 0 0 1.5px ${GOLD}}
.pl-velvet .pl-step[data-on]{background:${GOLD};color:${GREEN}}
.pl-velvet .pl-gone{background:${GREEN};box-shadow:0 0 0 1.5px ${GOLD};border-radius:99px;padding:4px 14px;opacity:1}
.pl-velvet .pl-bar>*{background:${GOLD};color:${GREEN};border-radius:0;font-weight:700}
.pl-velvet.pl-phone .pl-none{padding:44px 22px;font-size:20px}
.pl-velvet.pl-pic{--hair:3px;display:flex;flex-direction:column}
.pl-velvet.pl-pic::before{content:"";position:absolute;inset:24px;border:60px solid transparent;border-image:${FRAME} 60 stretch}
.pl-velvet.pl-pic .pl-top{flex:none;position:relative;padding:37px 250px 0;min-height:360px}
.pl-velvet.pl-pic .pl-top::before{width:400px;height:190px}
.pl-velvet.pl-pic .pl-logo{position:absolute;top:80px;inset-inline-start:92px;width:120px;height:120px}
.pl-velvet.pl-pic .pl-shop{margin:6px -80px 0}
.pl-velvet.pl-pic .pl-sub{font-size:32px;gap:30px}
.pl-velvet.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;padding:26px 56px 56px;--d:212px;--room:224px}
.pl-velvet.pl-pic .pl-line{flex:1 1 0;min-height:0;gap:20px}
.pl-velvet.pl-pic .pl-item{flex:0 0 227px;min-width:0;display:flex;flex-direction:column;padding-bottom:12px}
.pl-velvet.pl-pic .pl-item>*{flex:none}
.pl-velvet.pl-pic .pl-item:nth-child(even){padding-top:38px}
.pl-velvet.pl-pic .pl-line[data-of="3"]{--d:232px;--room:296px}
.pl-velvet.pl-pic .pl-line[data-of="3"] .pl-item{flex-basis:300px}
.pl-velvet.pl-pic .pl-line[data-of="2"]{--d:240px;--room:376px}
.pl-velvet.pl-pic .pl-line[data-of="2"] .pl-item{flex-basis:380px}
.pl-velvet.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-line{align-items:center;--d:292px}
.pl-velvet.pl-pic[data-count="2"] .pl-line{--d:410px}
.pl-velvet.pl-pic[data-count="2"] .pl-line .pl-item{flex-basis:450px}
.pl-velvet.pl-pic[data-count="1"] .pl-line{--d:580px;--room:756px}
.pl-velvet.pl-pic[data-count="1"] .pl-line .pl-item{flex-basis:760px}
.pl-velvet.pl-pic .pl-item .pl-photo{flex:0 1 var(--d);min-height:0;aspect-ratio:1;margin:0;align-self:center;padding:14px}
.pl-velvet.pl-pic .pl-name{font-size:30px;margin-top:12px;line-height:1.25}
.pl-velvet.pl-pic .pl-detail{font-size:23px}
.pl-velvet.pl-pic .pl-price{--most:46px;margin-top:6px}
.pl-velvet.pl-pic .pl-price .pl-was{font-size:24px}
.pl-velvet.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-name{font-size:40px}
.pl-velvet.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-detail{font-size:29px}
.pl-velvet.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-price{--most:66px}
.pl-velvet.pl-pic[data-count="1"] .pl-price{--most:104px}
.pl-velvet.pl-pic .pl-foot{position:absolute;top:66px;inset-inline-end:84px;width:160px;height:160px;padding:15px;background:${GOLD};color:${GREEN}}
.pl-velvet.pl-pic .pl-foot p{display:none}
`;
