import { svgUrl, type Drawing } from "../svg";

// «الكاشي»: a wall of glazed tiles, eight-pointed stars and the crosses
// between them. A product is two stars side by side, its photo and its price;
// the stars left over are ornament.

/** The corners of an eight-pointed star (two squares, one turned) around a middle, its tips this far out. */
export function starPoints(middle: number, reach: number): Array<[number, number]> {
  const inner = reach * (Math.SQRT1_2 / Math.cos(Math.PI / 8));
  return Array.from({ length: 16 }, (_, i) => {
    const far = i % 2 === 0 ? reach : inner;
    const turn = (i * Math.PI) / 8;
    return [Math.round((middle + far * Math.sin(turn)) * 10) / 10, Math.round((middle - far * Math.cos(turn)) * 10) / 10];
  });
}

const star = (middle: number, reach: number) => starPoints(middle, reach).join(" ");
const STAR = `polygon(${starPoints(50, 50).map(([x, y]) => `${x}% ${y}%`).join(",")})`;

const petals = (x: number, y: number, r: number, fill: string) =>
  Array.from({ length: 8 }, (_, i) => `<path d='M0 0C${r * 0.36} ${-r * 0.4} ${r * 0.26} ${-r * 0.86} 0 ${-r}C${-r * 0.26} ${-r * 0.86} ${-r * 0.36} ${-r * 0.4} 0 0Z' transform='translate(${x} ${y}) rotate(${i * 45})' fill='${fill}'/>`).join("");

/** One tile of the wall: an ornament star, a quarter of a cross in each corner. */
export const WALL: Drawing = [
  200,
  200,
  `<path fill='#11999e' d='M0 0H200V200H0Z'/>` +
    [[0, 0], [200, 0], [0, 200], [200, 200]].map(([x, y]) => `<g transform='translate(${x - 100} ${y - 100})'><polygon points='${star(100, 30)}' fill='none' stroke='#f8f3e4' stroke-width='2.4'/><polygon points='${star(100, 17)}' fill='#f0ae2b'/></g>`).join("") +
    `<polygon points='${star(100, 100)}' fill='#153f8c' stroke='#f8f3e4' stroke-width='5'/><polygon points='${star(100, 78)}' fill='none' stroke='#11999e' stroke-width='4'/>` +
    petals(100, 100, 60, "#f8f3e4") +
    `<circle cx='100' cy='100' r='13' fill='#f0ae2b'/>`,
];
/** The wall's lines alone, deep in the glaze behind the shop's name. */
export const SHADE: Drawing = [100, 100, `<polygon points='${star(50, 50)}' fill='none' stroke='#22509f' stroke-width='2'/><polygon points='${star(50, 30)}' fill='none' stroke='#22509f' stroke-width='1.6'/>`];
/** A frame whose corners bend in. */
const FRAME = svgUrl([90, 90, `<path d='M28 3H62A25 25 0 0 0 87 28V62A25 25 0 0 0 62 87H28A25 25 0 0 0 3 62V28A25 25 0 0 0 28 3Z' fill='none' stroke='#f0ae2b' stroke-width='3'/>`]);
const LABEL = svgUrl([200, 200, `<polygon points='${star(100, 98)}' fill='#fbf6e8' stroke='#f8f3e4' stroke-width='4'/><polygon points='${star(100, 91)}' fill='none' stroke='#11999e' stroke-width='1.6'/>`]);

export const KASHI_CSS = `
.pl-kashi{--digit:.572;background:#153f8c;color:#f8f3e4;font-family:var(--pl-messiri),var(--pl-messiri-latin),"Noto Sans Arabic",sans-serif}
.pl-kashi .pl-shop,.pl-kashi .pl-group{font-family:var(--pl-katibeh),var(--pl-katibeh-latin),"Noto Naskh Arabic",serif;font-weight:400;line-height:1.05}
.pl-kashi .pl-shop{font-size:var(--pl-shop);padding-top:.16em}
.pl-kashi[data-lines="1"] .pl-shop{line-height:.8;padding-top:.3em}
.pl-kashi[data-name=latin] .pl-shop{font-family:var(--pl-messiri),var(--pl-messiri-latin),serif;font-weight:700;line-height:1.05;padding:0}
.pl-kashi .pl-top{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;background:${svgUrl(SHADE)} 50% 0/var(--shade) var(--shade)}
.pl-kashi .pl-top::before{content:"";position:absolute;border:solid transparent;border-image:${FRAME} 30 stretch}
.pl-kashi .pl-sub{display:flex;font-weight:600;color:#f7c35c}
.pl-kashi .pl-list{background:${svgUrl(WALL)} 0 0/var(--d) var(--d)}
.pl-kashi .pl-line{display:flex}
.pl-kashi .pl-item{position:relative;width:calc(var(--d)*2);height:var(--d);flex:none;direction:inherit}
.pl-kashi .pl-item::before{content:"";position:absolute;top:0;inset-inline-end:0;width:var(--d);height:var(--d);background:${LABEL} 0 0/100% 100%}
.pl-kashi .pl-link,.pl-kashi.pl-pic .pl-item{display:grid;grid-template:1fr auto/var(--d) var(--d);height:var(--d)}
.pl-kashi .pl-photo{position:relative;grid-row:1/3;width:var(--d);height:var(--d);clip-path:${STAR};background:#f8f3e4;color:#153f8c;padding:calc(var(--d)*.022)}
.pl-kashi .pl-photo img,.pl-kashi .pl-letter{clip-path:${STAR};width:100%;height:100%;object-fit:cover}
.pl-kashi .pl-letter{background:${svgUrl(WALL)} 0 0/100% 100%;color:transparent;opacity:1}
.pl-kashi .pl-from{font-size:.4em;margin-inline-end:.2em}
.pl-kashi .pl-who{position:relative;align-self:end;padding:0 calc(var(--d)*.2);text-align:center;color:#153f8c}
.pl-kashi .pl-name{font-weight:700;line-height:1.2;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-wrap:balance}
.pl-kashi .pl-detail{line-height:1.3;color:#0c6f73}
.pl-kashi .pl-price{--room:calc(var(--d)*.66);position:relative;justify-self:center;text-align:center;font-weight:700;line-height:1;color:#0d2a63;padding-bottom:calc(var(--d)*.28)}
.pl-kashi .pl-price .pl-was{position:absolute;left:0;right:0;margin:0;bottom:calc(var(--d)*.175);font-weight:500;text-align:center;color:#a4502f;opacity:1}
.pl-kashi .pl-out .pl-photo img{filter:grayscale(1);opacity:.6}
.pl-kashi.pl-phone{--d:195px;--shade:74px}
.pl-kashi.pl-phone .pl-top{padding:34px 34px 30px;border-bottom:4px solid #f8f3e4}
.pl-kashi.pl-phone .pl-top::before{inset:10px;border-width:22px}
.pl-kashi.pl-phone .pl-logo{width:60px;height:60px;margin-bottom:12px}
.pl-kashi.pl-phone .pl-sub{font-size:17px;margin-top:6px;gap:14px}
.pl-kashi.pl-phone .pl-lock{font-size:14.5px;margin-top:6px}
.pl-kashi.pl-phone .pl-list{border-bottom:4px solid #f8f3e4}
.pl-kashi.pl-phone[data-reading=rtl] .pl-line:nth-child(even) .pl-item{direction:ltr}
.pl-kashi.pl-phone[data-reading=ltr] .pl-line:nth-child(even) .pl-item{direction:rtl}
.pl-kashi.pl-phone[data-reading=rtl] .pl-price{direction:rtl}
.pl-kashi.pl-phone[data-reading=ltr] .pl-price{direction:ltr}
.pl-kashi.pl-phone .pl-name{font-size:18px}
.pl-kashi.pl-phone .pl-detail{font-size:14px}
.pl-kashi.pl-phone .pl-price{--most:31px;margin-top:4px}
.pl-kashi.pl-phone .pl-price .pl-was{font-size:15px}
.pl-kashi.pl-phone .pl-group{padding:16px 22px 10px;font-size:38px;text-align:center;border-bottom:4px solid #f8f3e4}
.pl-kashi.pl-phone .pl-none{padding:40px 22px;text-align:center;font-size:19px;font-weight:600}
.pl-kashi .pl-add{position:absolute;bottom:-14px;inset-inline-end:0;width:var(--d);display:grid;justify-items:center;z-index:1}
.pl-kashi .pl-step,.pl-kashi .pl-gone{background:#f0ae2b;color:#0d2a63;box-shadow:0 0 0 3px #f8f3e4}
.pl-kashi .pl-gone{border-radius:99px;padding:5px 14px;opacity:1}
.pl-kashi .pl-bar>*{background:#f0ae2b;color:#0d2a63;box-shadow:0 0 0 4px #f8f3e4}
.pl-kashi.pl-pic{display:flex;flex-direction:column;--d:270px;--shade:150px}
.pl-kashi.pl-pic[data-count="1"],.pl-kashi.pl-pic[data-count="2"]{--d:540px}
.pl-kashi.pl-pic[data-count="3"]{--d:360px}
.pl-kashi.pl-pic .pl-top{flex:1;min-height:0;padding:0 306px 0 36px;border-bottom:8px solid #f8f3e4}
.pl-kashi.pl-pic[data-reading=rtl] .pl-top{padding:0 36px 0 306px}
.pl-kashi.pl-pic .pl-top::before{inset-block:18px;inset-inline:18px 270px;border-width:44px}
.pl-kashi.pl-pic .pl-logo{position:absolute;inset-inline-start:52px;top:50%;width:96px;height:96px;transform:translateY(-50%)}
.pl-kashi.pl-pic .pl-logo~*{margin-inline-start:112px}
.pl-kashi.pl-pic .pl-sub{font-size:36px;gap:26px;margin-top:10px}
.pl-kashi.pl-pic[data-lines="2"][data-name="arabic"] .pl-sub{margin-top:-6px}
.pl-kashi.pl-pic .pl-list{flex:none}
.pl-kashi.pl-pic[data-count="1"] .pl-list{padding:270px 0;background-position:0 270px}
.pl-kashi.pl-pic .pl-line[data-of="1"]:nth-child(even){justify-content:flex-end}
.pl-kashi.pl-pic .pl-name{font-size:calc(var(--d)*.112)}
.pl-kashi.pl-pic .pl-detail{font-size:calc(var(--d)*.08)}
.pl-kashi.pl-pic .pl-price{--most:calc(var(--d)*.18);margin-top:4px}
.pl-kashi.pl-pic .pl-price .pl-was{font-size:calc(var(--d)*.09)}
.pl-kashi.pl-pic .pl-foot{position:absolute;top:0;inset-inline-end:0;width:270px;height:270px;background:${LABEL} 0 0/100% 100%;display:grid;place-items:center;color:#153f8c}
.pl-kashi.pl-pic .pl-qr{width:152px;height:152px}
.pl-kashi.pl-pic .pl-foot p{display:none;position:absolute;top:276px;width:230px;font-size:24px;font-weight:600;line-height:1.25;text-align:center;color:#f8f3e4}
.pl-kashi.pl-pic:is([data-count="5"],[data-count="6"]) .pl-foot p{display:block}
.pl-kashi.pl-pic:is([data-count="5"],[data-count="6"]) .pl-shop{font-size:calc(var(--pl-shop)*1.3)}
`;
