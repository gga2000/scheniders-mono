import { svgUrl, type Drawing } from "../svg";
import { LIST_STRINGS } from "../strings";

// «الدفتر»: the notebook a shop keeps behind the counter. Its label says whose
// it is, the photos are taped in, and the prices are ringed with a red pen.

export const INK = "#1c3f9a";
const PEN = "#d42a2a";
const PENCIL = "#6f7480";

const RING = svgUrl([200, 90, `<path d='M176 26C150 6 70 2 34 18C2 32 2 62 34 76C74 92 158 88 186 62C204 44 176 16 118 9' fill='none' stroke='${PEN}' stroke-width='3' stroke-linecap='round' vector-effect='non-scaling-stroke'/>`], true);
const PICTURE_RING = svgUrl([200, 90, `<path d='M176 26C150 6 70 2 34 18C2 32 2 62 34 76C74 92 158 88 186 62C204 44 176 16 118 9' fill='none' stroke='${PEN}' stroke-width='5.5' stroke-linecap='round' vector-effect='non-scaling-stroke'/>`], true);
/** The wire that binds it, a hole in each page under every loop. */
export const COIL: Drawing = [26, 46, "<rect x='7' y='30' width='12' height='12' rx='6' fill='#2a2015' fill-opacity='.45'/><rect x='7' y='4' width='12' height='12' rx='6' fill='#2a2015' fill-opacity='.45'/><path d='M13 36V10' stroke='#5f5c58' stroke-width='5.5' stroke-linecap='round'/><path d='M11.6 34V12' stroke='#dcd9d3' stroke-width='1.8' stroke-linecap='round'/>"];
const RULED = (line: number) => svgUrl([40, line, `<path d='M0 ${line - 0.75}H40' stroke='#bcd2ec' stroke-width='${line > 40 ? 3 : 1.5}'/>`]);

/** What the label prints before a line, in the page's language. */
const printed = (line: string, words: Record<string, string>): string =>
  Object.entries(words)
    .map(([locale, word]) => `.pl-daftar[data-locale=${locale}] ${line}::before{content:"${word}"}`)
    .join("\n");

export const DAFTAR_CSS = `
.pl-daftar{--letter:.58;--digit:.632;--around:1.96;color:${INK};font-family:var(--pl-playpen),var(--pl-playpen-latin),"Noto Sans Arabic",sans-serif}
.pl-daftar .pl-top{position:relative;background:#f3b62f}
.pl-daftar .pl-top::before{content:"";position:absolute;z-index:-1;background:#fffefa;border:solid ${INK};box-shadow:0 2px 0 #0002}
.pl-daftar .pl-top{z-index:0}
.pl-daftar .pl-top::after{content:"";position:absolute;left:0;right:0;background:${svgUrl(COIL)} 50% 0/auto 100% repeat-x}
.pl-daftar .pl-shop,.pl-daftar .pl-sub span{display:flex;align-items:baseline;gap:.5em;border-bottom:dotted #8fa9d4}
.pl-daftar .pl-shop{font-size:var(--pl-shop);font-weight:700;line-height:1.3}
.pl-daftar .pl-sub{font-weight:600;line-height:1.4}
.pl-daftar .pl-shop::before,.pl-daftar .pl-sub span::before{flex:none;width:var(--field);font:400 var(--label)/1 var(--pl-markazi),var(--pl-markazi-latin),serif;color:#5d5750}
${printed(".pl-shop", LIST_STRINGS.labelName)}
${printed(".pl-sub span:first-child", LIST_STRINGS.labelSubject)}
${printed(".pl-sub .pl-day", LIST_STRINGS.labelDate)}
.pl-daftar .pl-photo{position:relative;display:block;flex:none;background:#fff;color:${INK};box-shadow:0 1px 5px #0003}
.pl-daftar .pl-photo::before{content:"";position:absolute;z-index:1;left:50%;background:#f7dc6f;opacity:.86;transform:translateX(-50%) rotate(-4deg)}
.pl-daftar .pl-photo img{display:block;width:100%;height:100%;object-fit:cover}
.pl-daftar .pl-letter{background:#eef3fb}
.pl-daftar .pl-name{font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-daftar .pl-detail{line-height:1.4;color:${PENCIL}}
.pl-daftar .pl-price{display:flex;flex-direction:column;align-items:center;font-weight:700;line-height:1;letter-spacing:-.02em}
.pl-daftar .pl-price>span{padding:.44em .62em .4em;background:${RING} 0 0/100% 100% no-repeat}
.pl-daftar .pl-price .pl-was{margin:0;font-weight:500;color:${PENCIL};opacity:1;text-decoration-color:${PEN};letter-spacing:0}
.pl-daftar .pl-from{font-size:.45em;opacity:1}
.pl-daftar .pl-out .pl-name{text-decoration:line-through;text-decoration-color:${PEN}}
.pl-daftar .pl-out .pl-photo img{filter:grayscale(1);opacity:.55}
.pl-daftar.pl-phone{--label:15px;--field:46px;background:${RULED(32)} 0 0/40px 32px #fffefa}
.pl-daftar.pl-phone .pl-top{padding:32px 34px 60px}
.pl-daftar.pl-phone .pl-top::before{inset:18px 18px 40px;border-width:2px;border-radius:10px;outline:1px solid ${INK};outline-offset:-7px}
.pl-daftar.pl-phone .pl-top::after{bottom:-22px;height:44px}
.pl-daftar.pl-phone .pl-shop,.pl-daftar.pl-phone .pl-sub span{border-width:0 0 1.5px}
.pl-daftar.pl-phone .pl-logo{width:50px;height:50px;margin-bottom:4px}
.pl-daftar.pl-phone .pl-sub{font-size:18px;line-height:1.75}
.pl-daftar.pl-phone .pl-lock{font-size:13.5px;font-weight:600}
.pl-daftar.pl-phone .pl-part:first-of-type{padding-top:26px}
.pl-daftar.pl-phone .pl-group{font-size:25px;font-weight:700;line-height:32px;padding:20px 22px 0;color:${PEN}}
.pl-daftar.pl-phone .pl-item{position:relative;padding:12px 20px 14px}
.pl-daftar.pl-phone .pl-link{display:grid;grid-template:1fr auto/112px 1fr;column-gap:16px;align-items:center}
.pl-daftar.pl-phone .pl-photo{grid-row:1/3;width:112px;height:118px;padding:7px 7px 14px;transform:rotate(-2.4deg)}
.pl-daftar.pl-phone .pl-line:nth-child(even) .pl-photo{transform:rotate(1.8deg)}
.pl-daftar.pl-phone .pl-photo::before{top:-9px;width:52px;height:19px}
.pl-daftar.pl-phone .pl-name{font-size:19px}
.pl-daftar.pl-phone .pl-detail{font-size:14px}
.pl-daftar.pl-phone .pl-price{--most:27px;--room:124px;justify-self:start;justify-content:center;min-height:50px}
.pl-daftar.pl-phone:has(.pl-lock) .pl-price{--room:106px}
.pl-daftar.pl-phone .pl-price>span{padding-inline:.42em}
.pl-daftar.pl-phone .pl-price .pl-was{font-size:15px}
.pl-daftar .pl-add{position:absolute;bottom:22px;inset-inline-end:20px}
.pl-daftar .pl-step{color:${INK};background:#fffefa;box-shadow:inset 0 0 0 2px ${INK}}
.pl-daftar .pl-step[data-on]{background:${INK};color:#fffefa}
.pl-daftar .pl-gone{color:${PEN};opacity:1;font-size:19px;transform:rotate(-8deg);display:block;border:2px solid ${PEN};border-radius:8px;padding:2px 10px}
.pl-daftar .pl-bar>*{background:${INK};color:#fffefa}
.pl-daftar.pl-phone .pl-none{padding:44px 22px;font-size:20px;font-weight:600}
.pl-daftar.pl-pic{--label:27px;--field:86px;display:flex;flex-direction:column;background:${RULED(54)} 0 0/40px 54px #fffefa}
.pl-daftar.pl-pic .pl-top{flex:none;padding:54px 330px 88px 78px}
.pl-daftar.pl-pic[data-reading=rtl] .pl-top{padding:54px 78px 88px 330px}
.pl-daftar.pl-pic .pl-top::before{inset-block:30px 62px;inset-inline:44px 296px;border-width:4px;border-radius:18px;outline:2px solid ${INK};outline-offset:-13px}
.pl-daftar.pl-pic .pl-top::after{bottom:-38px;height:76px}
.pl-daftar.pl-pic .pl-shop,.pl-daftar.pl-pic .pl-sub span{border-width:0 0 3px}
.pl-daftar.pl-pic .pl-logo{display:none}
.pl-daftar.pl-pic .pl-sub{font-size:34px;line-height:1.55}
.pl-daftar.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;padding:48px 40px 14px}
.pl-daftar.pl-pic .pl-line{flex:1 1 0;min-height:0;display:grid;grid-template:minmax(0,1fr)/repeat(2,minmax(0,1fr));column-gap:26px}
.pl-daftar.pl-pic .pl-line[data-of="1"]{grid-template-columns:minmax(0,1fr)}
.pl-daftar.pl-pic .pl-item{display:grid;grid-template:minmax(0,1fr) auto/auto 1fr;column-gap:26px;min-width:0;padding:12px 0 14px}
.pl-daftar.pl-pic .pl-photo{grid-row:1/3;height:100%;aspect-ratio:.94;padding:11px 11px 24px;transform:rotate(-2deg)}
.pl-daftar.pl-pic .pl-line:nth-child(even) .pl-photo,.pl-daftar.pl-pic .pl-item:nth-child(2) .pl-photo{transform:rotate(1.7deg)}
.pl-daftar.pl-pic .pl-photo::before{top:-14px;width:84px;height:30px}
.pl-daftar.pl-pic .pl-who{align-self:center}
.pl-daftar.pl-pic .pl-name{font-size:30px;line-height:1.3}
.pl-daftar.pl-pic .pl-detail{font-size:23px;line-height:1.3}
.pl-daftar.pl-pic .pl-price{--most:45px;--room:252px;justify-self:start}
.pl-daftar.pl-pic .pl-price>span{background-image:${PICTURE_RING}}
.pl-daftar.pl-pic .pl-price .pl-was{font-size:23px;line-height:1.1}
.pl-daftar.pl-pic .pl-line[data-of="1"] .pl-item{justify-content:center;grid-template-columns:auto auto;column-gap:44px}
.pl-daftar.pl-pic .pl-line[data-of="1"] .pl-name{font-size:46px}
.pl-daftar.pl-pic .pl-line[data-of="1"] .pl-detail{font-size:32px}
.pl-daftar.pl-pic .pl-line[data-of="1"] .pl-price{--most:80px;--room:500px}
.pl-daftar.pl-pic:is([data-count="4"],[data-count="7"]) .pl-line[data-of="1"] .pl-name{font-size:36px}
.pl-daftar.pl-pic:is([data-count="4"],[data-count="7"]) .pl-line[data-of="1"] .pl-detail{font-size:25px}
.pl-daftar.pl-pic:is([data-count="4"],[data-count="7"]) .pl-line[data-of="1"] .pl-price{--most:58px}
.pl-daftar.pl-pic:is([data-count="5"],[data-count="6"]) .pl-line[data-of="2"] .pl-item{align-content:center;grid-template-rows:auto auto;row-gap:12px}
.pl-daftar.pl-pic:is([data-count="5"],[data-count="6"]) .pl-line[data-of="2"] .pl-photo{height:212px}
.pl-daftar.pl-pic[data-count="1"] .pl-item{align-content:center;grid-template-rows:auto auto}
.pl-daftar.pl-pic[data-count="1"] .pl-photo{height:480px}
.pl-daftar.pl-pic .pl-foot{position:absolute;top:36px;inset-inline-end:44px;width:216px;padding:22px 22px 12px;background:#fffefa;box-shadow:0 2px 0 #0002;transform:rotate(2deg)}
.pl-daftar.pl-pic .pl-qr{width:172px;height:172px;color:#14110f}
.pl-daftar.pl-pic .pl-foot p{font-size:19px;font-weight:600;line-height:1.3;margin-top:8px;text-align:center;text-wrap:balance}
`;
