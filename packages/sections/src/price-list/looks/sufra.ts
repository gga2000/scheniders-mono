import { svgUrl, type Drawing } from "../svg";

// «السفرة»: a laid table. Checked cloth, every product on its plate between a
// fork and a knife, its name and price on the card beside it.

export const RED = "#cf3a24";
export const CARD = "#fffaf0";

export const CLOTH: Drawing = [48, 48, `<path fill='#fbf1de' d='M0 0H48V48H0Z'/><path fill='#e9826c' fill-opacity='.62' d='M0 0H24V48H0ZM0 0H48V24H0Z'/><path fill='${RED}' fill-opacity='.62' d='M0 0H24V24H0Z'/>`];
/** The cloth's hem over it, in scallops. */
const HEM = svgUrl([48, 24, `<path fill='${RED}' d='M0 0H48V4A24 20 0 0 1 0 4Z'/>`]);
export const FORK: Drawing = [20, 120, `<path fill='${CARD}' d='M3 2V34C3 44 7 47 8 50L6.4 112A3.6 3.6 0 0 0 13.6 112L12 50C13 47 17 44 17 34V2H14V32H11.4V2H8.6V32H6V2Z'/>`];
export const KNIFE: Drawing = [20, 120, `<path fill='${CARD}' d='M6 2C15 6 17 30 16 62H12.6L13.6 112A3.8 3.8 0 0 1 6 112Z'/>`];

export const SUFRA_CSS = `
.pl-sufra{--letter:.58;--digit:.547;background:${svgUrl(CLOTH)} 50% 0/var(--check) var(--check);color:#4a1d12;font-family:var(--pl-marhey),var(--pl-marhey-latin),"Noto Sans Arabic",sans-serif;text-align:center}
.pl-sufra .pl-top{position:relative;background:${RED};color:${CARD}}
.pl-sufra .pl-top::after{content:"";position:absolute;left:0;right:0;top:100%;margin-top:-1px;background:${HEM} 50% 0/auto 100% repeat-x}
.pl-sufra .pl-shop{font-family:var(--pl-lalezar),var(--pl-lalezar-latin),"Noto Sans Arabic",sans-serif;font-size:var(--pl-shop);font-weight:400;line-height:1.2}
.pl-sufra .pl-sub{display:flex;justify-content:center;font-weight:500}
.pl-sufra .pl-line{display:flex;justify-content:center}
.pl-sufra .pl-item{position:relative}
.pl-sufra .pl-photo{position:relative;display:block;margin:auto;border-radius:50%;background:#fffdf8;color:${RED};box-shadow:0 3px 0 #b8957a66,inset 0 0 0 calc(var(--d)*.012) #e6d9c4,inset 0 0 0 calc(var(--d)*.085) #fffdf8,inset 0 0 0 calc(var(--d)*.097) #ead9bd}
.pl-sufra .pl-photo::before,.pl-sufra .pl-photo::after{content:"";position:absolute;top:15%;width:calc(var(--d)*.105);height:66%;background:${svgUrl(FORK)} 50%/100% 100% no-repeat}
.pl-sufra .pl-photo::before{right:101%}
.pl-sufra .pl-photo::after{left:101%;background-image:${svgUrl(KNIFE)}}
.pl-sufra .pl-photo img,.pl-sufra .pl-letter{border-radius:50%;width:100%;height:100%;object-fit:cover}
.pl-sufra .pl-name{font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-sufra .pl-detail{line-height:1.35;color:#8a5a48}
.pl-sufra .pl-who{position:relative;display:block;margin:auto;background:${CARD};border-radius:var(--round) var(--round) 0 0}
.pl-sufra .pl-price{position:relative;display:grid;justify-items:center;margin:auto;background:${CARD};color:${RED};border-radius:0 0 var(--round) var(--round);font-family:var(--pl-lalezar),var(--pl-lalezar-latin),"Noto Sans Arabic",sans-serif;font-weight:400;line-height:1;box-shadow:0 3px 0 #b8957a66}
.pl-sufra .pl-price .pl-was{margin:.1em 0 0;color:#8a5a48;opacity:1;font-size:.5em}
.pl-sufra .pl-from{font-weight:400;font-size:.45em}
.pl-sufra .pl-out .pl-photo img{filter:grayscale(1);opacity:.45}
.pl-sufra.pl-phone{--check:44px;--round:12px;--d:138px}
.pl-sufra.pl-phone .pl-top{padding:26px 22px 14px}
.pl-sufra.pl-phone .pl-top::after{height:20px}
.pl-sufra.pl-phone .pl-logo{width:56px;height:56px;margin:0 auto 4px}
.pl-sufra.pl-phone .pl-sub{font-size:17px;gap:14px}
.pl-sufra.pl-phone .pl-lock{justify-content:center;font-size:14.5px;font-weight:500}
.pl-sufra.pl-phone .pl-part{padding:44px 6px 0}
.pl-sufra.pl-phone .pl-group{display:table;margin:0 auto 18px;padding:2px 20px 4px;border-radius:99px;background:${RED};color:${CARD};font-size:21px;font-weight:600;line-height:1.5}
.pl-sufra.pl-phone .pl-line{gap:0;margin-bottom:24px}
.pl-sufra.pl-phone .pl-item{flex:0 0 189px;min-width:0}
.pl-sufra .pl-photo{width:var(--d);height:var(--d);padding:calc(var(--d)*.105)}
.pl-sufra.pl-phone .pl-who{width:160px;margin-top:-14px;padding:7px 8px 0}
.pl-sufra.pl-phone .pl-name{font-size:17px}
.pl-sufra.pl-phone .pl-detail{font-size:13.5px}
.pl-sufra.pl-phone .pl-price{width:160px;padding:3px 6px 8px;--most:31px;--room:148px}
.pl-sufra .pl-add{position:absolute;top:88px;inset-inline-end:16px}
.pl-sufra .pl-step{background:#4a1d12;color:${CARD};box-shadow:0 0 0 3px ${CARD}}
.pl-sufra .pl-gone{background:#4a1d12;color:${CARD};box-shadow:0 0 0 3px ${CARD};border-radius:99px;padding:4px 14px;opacity:1}
.pl-sufra .pl-bar{--digit:.67}
.pl-sufra .pl-bar>*{background:#4a1d12;color:${CARD}}
.pl-sufra.pl-phone .pl-none{margin:60px 22px;padding:26px;border-radius:14px;background:${CARD};font-size:18px;font-weight:600}
.pl-sufra.pl-pic{--check:120px;--round:20px;--d:216px;display:flex;flex-direction:column}
.pl-sufra.pl-pic .pl-top{flex:none;height:276px;padding:0 270px;display:flex;flex-direction:column;justify-content:center}
.pl-sufra.pl-pic .pl-top::after{height:44px}
.pl-sufra.pl-pic .pl-logo{position:absolute;top:70px;inset-inline-start:60px;width:132px;height:132px}
.pl-sufra.pl-pic .pl-sub{font-size:35px;gap:28px}
.pl-sufra.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;padding:78px 20px 24px}
.pl-sufra.pl-pic .pl-line{flex:1 1 0;min-height:0;align-items:center}
.pl-sufra.pl-pic .pl-item{flex:0 0 260px;min-width:0}
.pl-sufra.pl-pic .pl-line[data-of="3"]{--d:232px}
.pl-sufra.pl-pic .pl-line[data-of="3"] .pl-item{flex-basis:334px}
.pl-sufra.pl-pic .pl-line[data-of="2"]{--d:244px}
.pl-sufra.pl-pic .pl-line[data-of="2"] .pl-item{flex-basis:420px}
.pl-sufra.pl-pic .pl-who,.pl-sufra.pl-pic .pl-price{width:calc(var(--d)*1.1)}
.pl-sufra.pl-pic .pl-who{margin-top:calc(var(--d)*-.1);padding:10px 10px 0}
.pl-sufra.pl-pic .pl-name{font-size:calc(var(--d)*.137);line-height:1.25}
.pl-sufra.pl-pic .pl-detail{font-size:calc(var(--d)*.105)}
.pl-sufra.pl-pic .pl-price{padding:4px 8px 12px;--most:calc(var(--d)*.27);--room:calc(var(--d)*1.1 - 18px)}
.pl-sufra.pl-pic[data-count="3"] .pl-line{--d:276px}
.pl-sufra.pl-pic[data-count="2"] .pl-line{--d:384px}
.pl-sufra.pl-pic[data-count="2"] .pl-line .pl-item{flex-basis:510px}
.pl-sufra.pl-pic[data-count="1"] .pl-line{--d:560px}
.pl-sufra.pl-pic[data-count="1"] .pl-line .pl-item{flex-basis:760px}
.pl-sufra.pl-pic .pl-foot{position:absolute;top:44px;inset-inline-end:54px;width:190px;height:190px;padding:17px;border-radius:24px;background:${CARD};color:#4a1d12}
.pl-sufra.pl-pic .pl-foot p{display:none}
`;
