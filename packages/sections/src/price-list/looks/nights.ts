import { svgUrl, type Drawing } from "../svg";

// «ليالي بغداد»: the river at night. The products hang as lanterns from ropes
// strung over the lit city.

export const NIGHT = "#141d4d";
const CITY = "#0a1033";
export const LIGHT = "#ffcf5c";
export const RIVER = "#1f2d72";

/** Four pointed stars. They stay between the lanterns and beside the shop's name: next to a letter or a price one reads as a dot. */
export const STARS = ((): Drawing => {
  const at = [[24, 40, 5], [96, 18, 3], [150, 84, 4], [222, 30, 3], [282, 92, 5], [58, 118, 3], [330, 124, 4], [348, 34, 3], [192, 126, 3], [116, 62, 3]];
  const star = at.map(([x, y, r]) => `M${x} ${y! - r!}Q${x} ${y} ${x! + r!} ${y}Q${x} ${y} ${x} ${y! + r!}Q${x} ${y} ${x! - r!} ${y}Q${x} ${y} ${x} ${y! - r!}Z`).join("");
  return [370, 140, `<path fill='#fff3cf' fill-opacity='.7' d='${star}'/>`];
})();

export const MOON: Drawing = [100, 100, `<path fill='${LIGHT}' d='M62 4A47 47 0 1 0 96 66A38 38 0 1 1 62 4Z'/>`];

/** Domes, a minaret, palms and flat roofs with their windows lit. */
export const SKYLINE = ((): Drawing => {
  const windows = [[32, 126], [46, 126], [32, 144], [46, 144], [216, 118], [230, 118], [216, 136], [244, 136], [338, 130], [352, 130], [366, 130], [338, 148], [366, 148], [470, 122], [484, 122], [470, 140], [498, 140], [590, 134], [604, 134], [590, 152]]
    .map(([x, y]) => `M${x} ${y}V${y! - 5}A4 4 0 0 1 ${x! + 8} ${y! - 5}V${y}Z`).join("");
  const palm = (x: number, y: number) => `M${x - 2} 180L${x - 1} ${y}H${x + 1}L${x + 3} 180ZM${x} ${y + 2}C${x - 8} ${y - 12} ${x - 22} ${y - 8} ${x - 26} ${y + 6}C${x - 18} ${y - 2} ${x - 8} ${y} ${x} ${y + 2}C${x - 10} ${y + 2} ${x - 18} ${y + 10} ${x - 18} ${y + 20}C${x - 12} ${y + 10} ${x - 6} ${y + 6} ${x} ${y + 2}C${x + 8} ${y - 12} ${x + 22} ${y - 8} ${x + 26} ${y + 6}C${x + 18} ${y - 2} ${x + 8} ${y} ${x} ${y + 2}C${x + 10} ${y + 2} ${x + 18} ${y + 10} ${x + 18} ${y + 20}C${x + 12} ${y + 10} ${x + 6} ${y + 6} ${x} ${y + 2}C${x - 2} ${y - 14} ${x + 4} ${y - 20} ${x + 12} ${y - 22}C${x + 4} ${y - 14} ${x + 2} ${y - 6} ${x} ${y + 2}Z`;
  const city = `M0 180V112H20V104H64V122H92V96C92 96 90 82 116 66C142 82 140 96 140 96V122H156V60H152V54H156V34L162 18L168 34V54H172V60H168V122H204V100H262V124H286V100C284 78 300 70 314 56C328 70 344 78 342 100V114H384V126H404V84H400V78H404V58L410 42L416 58V78H420V84H416V126H456V106H514V120H532V92C530 74 544 68 554 56C564 68 578 74 576 92V116H624V128H640V180Z`;
  return [640, 180, `<path fill='${CITY}' d='${city}${palm(76, 92)}${palm(276, 98)}${palm(438, 90)}${palm(632, 100)}'/><path fill='${LIGHT}' d='${windows}'/>`];
})();

/** The lantern's cap with its ring, and the foot with its tassel. */
export const CAP: Drawing = [120, 40, `<path fill='${LIGHT}' d='M60 0A7 7 0 1 0 60 14A7 7 0 1 0 60 0ZM60 4A3 3 0 1 1 60 10A3 3 0 1 1 60 4ZM57 13H63C64 22 86 20 96 34H104V40H16V34H24C34 20 56 22 57 13Z'/>`];
export const FOOT: Drawing = [120, 40, `<path fill='${LIGHT}' d='M16 0H104V6H96C88 18 70 18 66 24H63.4V36A3.4 3.4 0 0 1 56.6 36V24H54C50 18 32 18 24 6H16Z'/>`];

/** A slack rope from edge to edge; its lowest point is the middle. */
const ROPE = svgUrl([400, 40, `<path d='M0 1Q200 77 400 1' fill='none' stroke='${LIGHT}' stroke-width='2' vector-effect='non-scaling-stroke'/>`], true);

/** Where the rope passes over each place of a row, as a share of its fall. */
const OVER = [[1], [0.75, 0.75], [0.555, 1, 0.555], [0.4375, 0.9375, 0.9375, 0.4375]]
  .flatMap((places, row) => places.map((fall, place) => `.pl-nights .pl-line[data-of="${row + 1}"] .pl-item:nth-child(${place + 1}){--over:${fall}}`))
  .join("");

export const NIGHTS_CSS = `${OVER}
.pl-nights{--digit:.572;background:${NIGHT};color:#fff8e4;font-family:var(--pl-messiri),var(--pl-messiri-latin),"Noto Sans Arabic",sans-serif;text-align:center}
.pl-nights .pl-shop{font-family:var(--pl-ruqaa),var(--pl-ruqaa-latin),"Noto Sans Arabic",sans-serif;font-size:var(--pl-shop);font-weight:700;line-height:1.55;color:${LIGHT}}
.pl-nights[data-name="latin"] .pl-shop{line-height:1.05}
.pl-nights .pl-sub{display:flex;justify-content:center;font-weight:500}
.pl-nights .pl-line{position:relative;display:flex}
.pl-nights .pl-line::before{content:"";position:absolute;top:0;left:0;right:0;height:calc(var(--fall)*40/38);background:${ROPE} 0 0/100% 100% no-repeat}
.pl-nights .pl-line::after{content:"";position:absolute;z-index:-1;top:0;left:0;right:0;height:calc(var(--fall) + var(--cap)*2 + var(--glass));background:${svgUrl(STARS)} 50% 0/var(--sky)}
.pl-nights .pl-line:nth-child(even)::after{background-position:30% calc(var(--fall)*1.6)}
.pl-nights .pl-item{position:relative;flex:1 1 0;min-width:0;--rope:calc(var(--fall)*var(--over))}
.pl-nights .pl-item::before{content:"";position:absolute;left:50%;top:var(--rope);width:var(--cord);margin-left:calc(var(--cord)/-2);height:calc(var(--hang) + var(--cap)*.1);background:${LIGHT}}
.pl-nights .pl-photo{position:relative;display:block;margin:calc(var(--rope) + var(--hang)) auto 0;padding-block:var(--cap)}
.pl-nights .pl-photo::before,.pl-nights .pl-photo::after{content:"";position:absolute;left:0;right:0;height:var(--cap);background:${svgUrl(CAP)} 50% 100%/100% 100% no-repeat}
.pl-nights .pl-photo::before{top:0}
.pl-nights .pl-photo::after{bottom:0;background-image:${svgUrl(FOOT)}}
.pl-nights .pl-photo img,.pl-nights .pl-letter{display:block;width:100%;height:var(--glass);object-fit:cover;border:var(--rim) solid ${LIGHT};border-radius:calc(var(--glass)*.2)/calc(var(--glass)*.42);background:#ffe9b0;color:${NIGHT}}
.pl-nights .pl-letter{display:grid;place-items:center;opacity:1}
.pl-nights .pl-name{font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-nights .pl-detail{line-height:1.35;color:#b9c3f5}
.pl-nights .pl-price{display:grid;justify-items:center;font-weight:700;line-height:1.05;color:${LIGHT}}
.pl-nights .pl-price .pl-was{margin:.2em 0 0;color:#b9c3f5;opacity:1;font-weight:500}
.pl-nights .pl-out .pl-photo img{filter:grayscale(1);opacity:.45}
.pl-nights.pl-phone{--sky:370px 140px;--cord:1.5px;--rim:3px;--cap:26px;--glass:140px;--fall:34px;padding-bottom:0}
.pl-nights.pl-phone .pl-top{position:relative;min-height:304px;padding:80px 24px 112px;overflow:hidden;background:${svgUrl(SKYLINE)} 50% calc(100% - 22px)/520px auto no-repeat,${svgUrl(STARS)} 50% -64px/var(--sky) no-repeat}
.pl-nights.pl-phone .pl-top::before{content:"";position:absolute;top:26px;inset-inline-end:26px;width:62px;height:62px;background:${svgUrl(MOON)} 50%/100% 100% no-repeat}
.pl-nights.pl-phone .pl-top::after{content:"";position:absolute;left:0;right:0;bottom:0;height:23px;background:${RIVER}}
.pl-nights.pl-phone .pl-logo{position:absolute;top:26px;inset-inline-start:24px;width:58px;height:58px}
.pl-nights.pl-phone .pl-sub{font-size:17px;gap:14px;margin-top:2px}
.pl-nights.pl-phone .pl-lock{justify-content:center;font-size:14.5px}
.pl-nights.pl-phone .pl-part{padding-top:30px}
.pl-nights.pl-phone .pl-part:last-of-type{padding-bottom:44px}
.pl-nights.pl-phone .pl-group{display:table;margin:0 auto 12px;padding:4px 22px 5px;border-radius:99px;background:${LIGHT};color:${CITY};font-size:20px;font-weight:700;line-height:1.5}
.pl-nights.pl-phone .pl-line{margin-bottom:22px}
.pl-nights.pl-phone .pl-item{--hang:14px;padding:0 8px}
.pl-nights.pl-phone .pl-item:nth-child(2){--hang:50px}
.pl-nights.pl-phone .pl-photo{width:150px}
.pl-nights.pl-phone .pl-name{font-size:17.5px;margin-top:4px}
.pl-nights.pl-phone .pl-detail{font-size:14px}
.pl-nights.pl-phone .pl-price{--most:29px;--room:176px;margin-top:4px}
.pl-nights.pl-phone .pl-price .pl-was{font-size:15px}
.pl-nights .pl-add{position:absolute;top:calc(var(--rope) + var(--hang) + 126px);inset-inline-end:12px}
.pl-nights .pl-step{background:${CITY};color:${LIGHT};box-shadow:0 0 0 2px ${LIGHT}}
.pl-nights .pl-step[data-on]{background:${LIGHT};color:${CITY}}
.pl-nights .pl-gone{background:${CITY};color:${LIGHT};box-shadow:0 0 0 2px ${LIGHT};border-radius:99px;padding:4px 14px;opacity:1}
.pl-nights .pl-bar>*{background:${LIGHT};color:${CITY}}
.pl-nights.pl-phone .pl-none{padding:44px 22px;font-size:19px}
.pl-nights.pl-pic{--cord:3px;--rim:6px;--cap:37px;--glass:184px;--fall:50px;--sky:740px 280px;display:flex;flex-direction:column}
.pl-nights.pl-pic::before,.pl-nights.pl-pic::after{content:"";position:absolute;left:0;right:0;bottom:0}
.pl-nights.pl-pic::before{bottom:-14px;height:232px;background:${svgUrl(SKYLINE)} 50% 0/825px 232px repeat-x}
.pl-nights.pl-pic::after{height:34px;background:${RIVER}}
.pl-nights.pl-pic .pl-top{flex:none;position:relative;z-index:1;height:246px;padding:0 290px;display:flex;flex-direction:column;justify-content:center}
.pl-nights.pl-pic .pl-top::before{content:"";position:absolute;z-index:-1;inset-block:0;inset-inline-start:0;width:270px;background:${svgUrl(STARS)} 0 0/var(--sky)}
.pl-nights.pl-pic .pl-logo{position:absolute;top:56px;inset-inline-start:64px;width:140px;height:140px}
.pl-nights.pl-pic .pl-sub{font-size:34px;gap:28px}
.pl-nights.pl-pic .pl-list{position:relative;z-index:1;flex:1;min-height:0;display:flex;flex-direction:column;padding:0 0 150px}
.pl-nights.pl-pic .pl-line{flex:1 1 0;min-height:0}
.pl-nights.pl-pic .pl-item{--hang:10px;padding:0 8px}
.pl-nights.pl-pic .pl-item:nth-child(even){--hang:26px}
.pl-nights.pl-pic .pl-photo{width:calc(var(--glass)*1.06)}
.pl-nights.pl-pic:is([data-count="4"],[data-count="5"],[data-count="6"]){--glass:204px}
.pl-nights.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]){--fall:96px;--cap:64px}
.pl-nights.pl-pic[data-count="3"]{--glass:300px}
.pl-nights.pl-pic[data-count="2"]{--glass:400px}
.pl-nights.pl-pic[data-count="1"]{--glass:500px;--fall:60px}
.pl-nights.pl-pic .pl-name{font-size:29px;line-height:1.22;margin-top:0}
.pl-nights.pl-pic .pl-detail{font-size:23px}
.pl-nights.pl-pic .pl-price{--most:48px;--room:calc(1080px/var(--of) - 22px);margin-top:2px}
.pl-nights.pl-pic .pl-price .pl-was{font-size:24px}
.pl-nights.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-name{font-size:40px}
.pl-nights.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-detail{font-size:30px}
.pl-nights.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"]) .pl-price{--most:72px}
.pl-nights.pl-pic .pl-foot{position:absolute;z-index:1;top:42px;inset-inline-end:54px;width:192px;height:192px;padding:40px;border-radius:50%;background:${LIGHT};color:${CITY}}
.pl-nights.pl-pic .pl-foot p{display:none}
`;
