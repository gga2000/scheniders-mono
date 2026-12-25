import { svgUrl, type Drawing } from "../svg";

// «اللوحة الضوئية»: the lit board over an exchange shop's door. Names in
// amber, prices in green, no photo anywhere: for a list that changes daily.

/** The board's unlit lamps. */
export const LAMPS: Drawing = [6, 6, "<circle cx='3' cy='3' r='1.7' fill='#1d1a17'/>"];
/** The lamps that run around its frame. */
const CHASE = svgUrl([48, 16, "<circle cx='8' cy='8' r='4.4' fill='#ff3b24'/><circle cx='24' cy='8' r='4.4' fill='#ffb31a'/><circle cx='40' cy='8' r='4.4' fill='#2fe06a'/>"]);

export const LED_CSS = `
.pl-led{--digit:.407;background:#0b0a09;color:#ffb31a;font-family:var(--pl-handjet),var(--pl-handjet-latin),"Noto Sans Arabic",sans-serif;font-weight:600}
.pl-led::before{content:"";position:absolute;inset:0;z-index:-1;background:${svgUrl(LAMPS)} 0 0/var(--lamp) var(--lamp)}
.pl-led .pl-shop{font-size:var(--pl-shop);font-weight:700;line-height:1;color:#ff3b24}
.pl-led .pl-top::after{content:"";display:block;background:${CHASE} 50% 0/auto 100%}
.pl-led .pl-photo{display:none}
.pl-led .pl-name{font-weight:600;line-height:1.3}
.pl-led .pl-detail{line-height:1.1;color:#b98a3a;font-weight:500}
.pl-led .pl-price{color:#2fe06a;font-weight:700;line-height:1;white-space:nowrap}
.pl-led .pl-price .pl-was{color:#ff3b24;opacity:.9;font-weight:500}
.pl-led .pl-from{color:#ffb31a;opacity:1}
.pl-led .pl-out{opacity:.45}
.pl-led.pl-phone{--lamp:5px}
.pl-led.pl-phone .pl-top{padding:26px 20px 0;text-align:center}
.pl-led.pl-phone .pl-top::after{height:13px;margin:18px -20px 0}
.pl-led.pl-phone .pl-logo{width:52px;height:52px;margin:0 auto 8px}
.pl-led.pl-phone .pl-sub{font-size:23px;display:flex;justify-content:center;gap:16px;margin-top:6px}
.pl-led.pl-phone .pl-day{color:#2fe06a}
.pl-led.pl-phone .pl-lock{font-size:19px;justify-content:center}
.pl-led.pl-phone .pl-part{padding:6px 20px 0}
.pl-led.pl-phone .pl-group{font-size:30px;color:#ff3b24;padding:20px 0 4px;line-height:1.1}
.pl-led.pl-phone .pl-item{display:flex;align-items:center;gap:14px;min-height:72px;padding:9px 0;border-bottom:2px dotted #4a3a1c}
.pl-led.pl-phone .pl-link{flex:1;min-width:0;display:flex;align-items:center;gap:12px}
.pl-led.pl-phone .pl-who{flex:1;min-width:0}
.pl-led.pl-phone .pl-name{font-size:25px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-led.pl-phone .pl-detail{font-size:19px}
.pl-led.pl-phone .pl-price{--most:38px;--room:170px;display:flex;flex-direction:column;align-items:flex-end}
.pl-led.pl-phone .pl-price .pl-was{font-size:21px}
.pl-led .pl-step{color:#ffb31a;box-shadow:inset 0 0 0 2px #ffb31a;border-radius:8px}
.pl-led .pl-step[data-on]{background:#ffb31a;color:#0b0a09}
.pl-led .pl-step output{font-size:24px}
.pl-led .pl-gone{font-size:22px;color:#ff3b24;opacity:1}
.pl-led .pl-bar>*{background:#2fe06a;color:#0b0a09;border-radius:10px;font-size:26px}
.pl-led.pl-phone .pl-none{padding:40px 20px;text-align:center;font-size:26px}
.pl-led.pl-pic{--lamp:12px;padding:44px 52px;display:flex;flex-direction:column}
.pl-led.pl-pic .pl-top{flex:none;text-align:center;position:relative}
.pl-led.pl-pic .pl-top::after{height:32px;margin:24px -52px 0}
.pl-led.pl-pic .pl-logo{position:absolute;top:10px;inset-inline-start:0;width:108px;height:108px}
.pl-led.pl-pic .pl-sub{font-size:54px;display:flex;justify-content:center;gap:40px;margin-top:4px}
.pl-led.pl-pic .pl-day{color:#2fe06a}
.pl-led.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 0}
.pl-led.pl-pic .pl-line{flex:1 1 0;min-height:0;max-height:190px;display:flex}
.pl-led.pl-pic .pl-item{flex:1;min-width:0;display:flex;align-items:center;gap:24px;border-bottom:4px dotted #4a3a1c}
.pl-led.pl-pic .pl-who{flex:1;min-width:0;display:flex;align-items:baseline;gap:20px}
.pl-led.pl-pic .pl-name{font-size:62px;white-space:nowrap}
.pl-led.pl-pic .pl-detail{font-size:40px}
.pl-led.pl-pic .pl-price{--most:92px;--room:520px}
.pl-led.pl-pic .pl-price .pl-was{font-size:46px}
.pl-led.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"],[data-count="4"]) .pl-line{max-height:230px}
.pl-led.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"],[data-count="4"]) .pl-who{display:block}
.pl-led.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"],[data-count="4"]) .pl-name{font-size:72px;white-space:normal;line-height:1.15;padding-bottom:.12em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-led.pl-pic:is([data-count="1"],[data-count="2"],[data-count="3"],[data-count="4"]) .pl-price{--most:132px}
.pl-led.pl-pic .pl-foot{flex:none;display:flex;align-items:center;gap:28px;margin-top:22px}
.pl-led.pl-pic .pl-qr{width:138px;height:138px;padding:10px;background:#ffb31a;color:#0b0a09}
.pl-led.pl-pic .pl-foot p{font-size:46px;line-height:1}
`;
