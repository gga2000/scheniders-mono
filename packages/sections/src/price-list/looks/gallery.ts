import { svgUrl, type Drawing } from "../svg";

// «المعرض»: works on a white wall. Frames of every size, each with its label
// under it; a piece that is gone gets the red dot galleries give one.

export const WALL = "#f1efe9";
export const INK = "#1b1916";
const OAK = "#b98650";
export const SHADE = "#d9d5ca";

export const BENCH: Drawing = [420, 84, `<path fill='${INK}' d='M0 0H420V18H0ZM34 18H48V84H34ZM372 18H386V84H372Z'/>`];

/** Black, oak, white and brass frames, upright, square and lying. */
const FRAMES: Array<[wood: string, shape: string, width: string]> = [
  [INK, "4/5", "88%"],
  [OAK, "1/1", "100%"],
  ["#fffefb", "1/1", "92%"],
  [INK, "5/4", "100%"],
  ["#c6a04f", "4/5", "84%"],
];

export const GALLERY_CSS = `${FRAMES.map(([wood, shape, width], tone) => `
.pl-gallery [data-tone="${tone}"]{--wood:${wood};--shape:${shape};--wide:${width}}`).join("")}
.pl-gallery{--digit:.523;background:${WALL};color:${INK};font-family:var(--pl-mirza),var(--pl-mirza-latin),"Noto Naskh Arabic",serif;font-weight:400}
.pl-gallery .pl-shop{font-size:var(--pl-shop);font-weight:400;line-height:1.15}
.pl-gallery .pl-sub{display:flex}
.pl-gallery .pl-line{display:flex;align-items:flex-end}
.pl-gallery .pl-item{min-width:0}
.pl-gallery .pl-photo{display:block;width:var(--wide);aspect-ratio:var(--shape);background:#fffefb;border:var(--thick) solid var(--wood);padding:var(--mat);color:${OAK};box-shadow:0 0 0 1px ${SHADE},var(--drop) var(--drop) 0 1px ${SHADE}}
.pl-gallery .pl-photo img,.pl-gallery .pl-letter{display:block;width:100%;height:100%;object-fit:cover}
.pl-gallery .pl-letter{display:grid;background:${WALL};opacity:1}
.pl-gallery .pl-who{display:block}
.pl-gallery .pl-name{font-weight:600;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-gallery .pl-detail{line-height:1.4;color:#7c766a}
.pl-gallery .pl-price{display:flex;align-items:baseline;flex-wrap:wrap;font-weight:500;line-height:1.1}
.pl-gallery .pl-out .pl-price{text-decoration:none;color:#7c766a}
.pl-gallery .pl-out .pl-who::before{content:"";float:inline-start;width:.7em;height:.7em;margin:.42em 0 0;margin-inline-end:.45em;border-radius:50%;background:#d3271c;font-size:17px}
.pl-gallery.pl-phone{--thick:5px;--mat:11px;--drop:5px;padding-bottom:120px}
.pl-gallery.pl-phone .pl-top{position:relative;margin:0 24px;padding:44px 0 20px;border-bottom:1.5px solid ${INK}}
.pl-gallery.pl-phone .pl-logo{width:60px;height:60px;margin-bottom:10px}
.pl-gallery.pl-phone .pl-sub{justify-content:space-between;font-size:18px;margin-top:10px}
.pl-gallery.pl-phone .pl-lock{font-size:16px;margin-top:6px}
.pl-gallery.pl-phone .pl-part{padding:34px 24px 0}
.pl-gallery.pl-phone .pl-group{font-size:32px;font-weight:400;line-height:1.3;margin-bottom:18px}
.pl-gallery.pl-phone .pl-line{gap:22px;margin-bottom:36px}
.pl-gallery.pl-phone .pl-item{position:relative;flex:0 0 160px}
.pl-gallery.pl-phone .pl-line:nth-child(even){align-items:flex-start}
.pl-gallery.pl-phone .pl-who{margin-top:16px}
.pl-gallery.pl-phone .pl-name{font-size:19px}
.pl-gallery.pl-phone .pl-detail{font-size:16px}
.pl-gallery.pl-phone .pl-price{--most:27px;--room:160px;margin-top:4px}
.pl-gallery.pl-phone .pl-price .pl-was{font-size:17px}
.pl-gallery .pl-add{position:absolute;top:-14px;inset-inline-start:-12px}
.pl-gallery .pl-step{background:${WALL};box-shadow:0 0 0 1.5px ${INK}}
.pl-gallery .pl-step[data-on]{background:${INK};color:${WALL}}
.pl-gallery .pl-gone{display:block;padding:2px 12px;background:${WALL};box-shadow:0 0 0 1.5px ${INK};font-size:16px;opacity:1}
.pl-gallery .pl-bar>*{background:${INK};color:${WALL};border-radius:0;font-weight:600}
.pl-gallery.pl-phone .pl-none{padding:44px 24px;font-size:20px}
.pl-gallery.pl-pic{--thick:8px;--mat:13px;--drop:8px;--room:220px;display:flex;flex-direction:column}
.pl-gallery.pl-pic::before{content:"";position:absolute;left:0;right:0;bottom:0;height:92px;background:#cda275;border-top:12px solid #fffefb;box-shadow:0 -1px 0 ${SHADE}}
.pl-gallery.pl-pic::after{content:"";position:absolute;bottom:24px;left:50%;width:420px;height:84px;margin-left:-210px;background:${svgUrl(BENCH)} 50%/100% 100% no-repeat}
.pl-gallery.pl-pic .pl-top{flex:none;min-height:252px;margin:0 60px;padding:52px 220px 22px 0;border-bottom:2.5px solid ${INK};display:flex;flex-direction:column;justify-content:flex-end}
.pl-gallery.pl-pic[data-reading=rtl] .pl-top{padding:52px 0 22px 220px}
.pl-gallery.pl-pic .pl-logo{position:absolute;top:44px;inset-inline-end:268px;width:120px;height:120px}
.pl-gallery.pl-pic .pl-logo~.pl-shop{margin-inline-end:150px}
.pl-gallery.pl-pic .pl-sub{font-size:36px;gap:34px;margin-top:4px}
.pl-gallery.pl-pic .pl-list{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;padding:0 60px 128px}
.pl-gallery.pl-pic .pl-line{flex:1 1 0;min-height:0;gap:26px;padding-top:18px;align-items:stretch;justify-content:space-between}
.pl-gallery.pl-pic .pl-item{flex:0 1 var(--room);display:flex;flex-direction:column;justify-content:flex-end}
.pl-gallery.pl-pic .pl-item>*{flex:none}
.pl-gallery.pl-pic .pl-item .pl-photo{flex:0 1 auto;min-height:0}
.pl-gallery.pl-pic .pl-line:not([data-of="4"]){--mat:18px;--thick:9px}
.pl-gallery.pl-pic .pl-line[data-of="3"]{--room:264px}
.pl-gallery.pl-pic .pl-line[data-of="2"]{--room:264px;justify-content:space-evenly}
.pl-gallery.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-line{align-items:center;justify-content:space-evenly}
.pl-gallery.pl-pic[data-count="3"] .pl-line{--room:300px}
.pl-gallery.pl-pic[data-count="2"] .pl-line{--room:430px}
.pl-gallery.pl-pic[data-count="1"] .pl-line{--room:640px}
.pl-gallery.pl-pic .pl-who{margin-top:20px}
.pl-gallery.pl-pic .pl-name{font-size:30px;line-height:1.2}
.pl-gallery.pl-pic .pl-detail{font-size:25px}
.pl-gallery.pl-pic .pl-price{--most:46px;margin-top:2px}
.pl-gallery.pl-pic .pl-price .pl-was{font-size:27px}
.pl-gallery.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-name{font-size:40px}
.pl-gallery.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-detail{font-size:31px}
.pl-gallery.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-price{--most:62px}
.pl-gallery.pl-pic .pl-foot{position:absolute;top:48px;inset-inline-end:60px;width:180px;height:180px;padding:14px;background:#fffefb;box-shadow:0 0 0 1px ${SHADE},8px 8px 0 1px ${SHADE}}
.pl-gallery.pl-pic .pl-foot p{display:none}
`;
