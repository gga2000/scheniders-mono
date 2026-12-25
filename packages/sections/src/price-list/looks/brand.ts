// «لون متجرك»: a quilt of squares in the store's own colour (shop-colours.ts).
// Each product is two of them, its photo cut to a plain shape and its price.
// The picture is four squares by five, to the pixel.

const SHAPES = ["999px", "100% 0 0 0", "999px 999px 0 0", "50% 0 50% 0"];

const TONES = SHAPES.map((shape, tone) => `
.pl-brand [data-tone="${tone}"]{--shape:${shape};--behind:var(--${tone % 2 ? "own" : "soft"});--ground:var(--${tone === 0 || tone === 3 ? "tint" : "dark"});--words:var(--${tone === 0 || tone === 3 ? "ink" : "tint"})}`).join("");

export const BRAND_CSS = `${TONES}
.pl-brand{--letter:.63;--digit:.664;background:var(--own);color:var(--on);font-family:var(--pl-alexandria),var(--pl-alexandria-latin),"Noto Sans Arabic",sans-serif}
.pl-brand .pl-top{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end}
.pl-brand .pl-top::before{content:"";position:absolute;z-index:-1;inset-inline-end:0;top:0;width:var(--square);height:var(--square);border-radius:50%;background:var(--shade);box-shadow:0 0 0 calc(var(--square)*.2) var(--own),0 0 0 calc(var(--square)*.4) var(--shade),0 0 0 calc(var(--square)*.6) var(--own),0 0 0 calc(var(--square)*.8) var(--shade)}
.pl-brand .pl-shop{font-size:var(--pl-shop);font-weight:800;line-height:1.36;letter-spacing:-.01em}
.pl-brand .pl-sub{display:flex;font-weight:500}
.pl-brand .pl-logo{position:absolute;border-radius:50%}
.pl-brand .pl-link{display:flex;width:100%;height:100%}
.pl-brand .pl-line,.pl-brand .pl-item{display:flex}
.pl-brand .pl-item{background:var(--ground);color:var(--words)}
.pl-brand .pl-photo{display:block;background:var(--behind);color:var(--tint);overflow:hidden}
.pl-brand .pl-photo img,.pl-brand .pl-letter{display:block;width:100%;height:100%;object-fit:cover;border-radius:var(--shape);background:var(--shade)}
.pl-brand .pl-letter{display:grid;font-weight:800;opacity:1}
.pl-brand .pl-name{font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-brand .pl-who{display:block}
.pl-brand .pl-detail{font-weight:400;line-height:1.5;opacity:.75}
.pl-brand .pl-price{display:grid;justify-items:start;font-weight:800;line-height:1.1;letter-spacing:-.02em}
.pl-brand .pl-price .pl-was{order:-1;margin:0 0 .2em;font-weight:500;letter-spacing:0}
.pl-brand .pl-out .pl-photo img{filter:grayscale(1);opacity:.45}
.pl-brand.pl-phone{--square:195px}
.pl-brand.pl-phone .pl-top{min-height:var(--square);padding:22px 20px 20px}
.pl-brand.pl-phone .pl-shop{max-width:300px}
.pl-brand.pl-phone .pl-logo{width:88px;height:88px;top:53px;inset-inline-end:53px}
.pl-brand.pl-phone .pl-logo~.pl-shop{max-width:178px}
.pl-brand.pl-phone .pl-sub{font-size:15px;gap:12px;margin-top:4px}
.pl-brand.pl-phone .pl-lock{font-size:14px}
.pl-brand.pl-phone .pl-group{padding:22px 20px 14px;font-size:27px;font-weight:800;line-height:1.3}
.pl-brand.pl-phone .pl-item{position:relative;width:100%;height:var(--square)}
.pl-brand.pl-phone .pl-photo{flex:0 0 50%}
.pl-brand.pl-phone .pl-link{position:relative}
.pl-brand.pl-phone .pl-who{position:absolute;inset-inline-start:50%;inset-inline-end:0;top:0;padding:16px 16px 0}
.pl-brand.pl-phone .pl-price{position:absolute;inset-inline-start:50%;bottom:0;padding:0 16px 14px;--most:37px;--room:162px}
.pl-brand.pl-phone .pl-price .pl-was{font-size:16px}
.pl-brand.pl-phone .pl-name{font-size:18px}
.pl-brand.pl-phone .pl-detail{font-size:14px;margin-top:2px}
.pl-brand.pl-phone :is([data-tone="1"],[data-tone="3"]) .pl-link{flex-direction:row-reverse}
.pl-brand.pl-phone :is([data-tone="1"],[data-tone="3"]) :is(.pl-who,.pl-price){inset-inline-start:0;inset-inline-end:50%}
.pl-brand .pl-add{position:absolute;bottom:12px;inset-inline-start:12px}
.pl-brand :is([data-tone="1"],[data-tone="3"]) .pl-add{inset-inline-start:auto;inset-inline-end:12px}
.pl-brand .pl-step,.pl-brand .pl-gone{background:var(--tint);color:var(--ink)}
.pl-brand .pl-step[data-on]{background:var(--ink);color:var(--tint)}
.pl-brand .pl-gone{border-radius:99px;padding:4px 14px;opacity:1}
.pl-brand .pl-bar>*{background:var(--ink);color:var(--tint);box-shadow:0 0 0 2px var(--tint)}
.pl-brand.pl-phone .pl-none{padding:40px 20px;font-size:18px}
.pl-brand.pl-pic{--square:270px;display:flex;flex-direction:column}
.pl-brand.pl-pic .pl-top{flex:none;height:270px;margin-inline-end:270px;padding:0 44px 34px}
.pl-brand.pl-pic .pl-top::before{inset-inline-end:-40px;top:0}
.pl-brand.pl-pic .pl-logo{width:128px;height:128px;top:71px;inset-inline-end:31px}
.pl-brand.pl-pic .pl-logo~*{margin-inline-end:170px}
.pl-brand.pl-pic .pl-sub{font-size:30px;gap:24px;margin-top:6px}
.pl-brand.pl-pic .pl-list{flex:1;min-height:0;display:flex;flex-direction:column}
.pl-brand.pl-pic .pl-line{flex:1 1 0;min-height:0}
.pl-brand.pl-pic .pl-item{flex:1 1 0;min-width:0;display:grid;grid-template:1fr auto/1fr 1fr}
.pl-brand.pl-pic .pl-photo{grid-area:1/1/3/2;min-height:0}
.pl-brand.pl-pic .pl-who{grid-area:1/2;min-width:0;padding:24px 24px 0}
.pl-brand.pl-pic .pl-price{grid-area:2/2;padding:0 24px 20px;--most:52px;--room:221px}
.pl-brand.pl-pic .pl-line:nth-child(even) .pl-photo{grid-column:2/3}
.pl-brand.pl-pic .pl-line:nth-child(even) :is(.pl-who,.pl-price){grid-column:1/2}
.pl-brand.pl-pic .pl-name{font-size:28px}
.pl-brand.pl-pic .pl-detail{font-size:22px;margin-top:2px}
.pl-brand.pl-pic .pl-price .pl-was{font-size:24px}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-item{grid-template-columns:var(--side,270px) 1fr}
.pl-brand.pl-pic .pl-line[data-of="1"]:nth-child(even) .pl-item{grid-template-columns:1fr var(--side,270px)}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-who{padding:32px 40px 0}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-price{display:flex;align-items:baseline;gap:.25em;padding:0 40px 26px;--most:96px;--room:calc(998px - var(--side,270px))}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-price:has(.pl-was){--room:calc(778px - var(--side,270px))}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-name{font-size:42px}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-detail{font-size:28px}
.pl-brand.pl-pic .pl-line[data-of="1"] .pl-price .pl-was{order:0;font-size:40px}
.pl-brand.pl-pic:is([data-count="2"],[data-count="5"]){--side:540px}
.pl-brand.pl-pic:is([data-count="2"],[data-count="5"]) .pl-line[data-of="1"] .pl-price{flex-direction:column-reverse;align-items:flex-start;gap:0}
.pl-brand.pl-pic[data-count="3"]{--side:360px}
.pl-brand.pl-pic[data-count="5"] .pl-line[data-of="1"]{flex-grow:2}
.pl-brand.pl-pic[data-count="1"] .pl-line .pl-item{grid-template:1fr auto auto/1fr}
.pl-brand.pl-pic[data-count="1"] .pl-line .pl-photo{grid-area:1/1}
.pl-brand.pl-pic[data-count="1"] .pl-line .pl-who{grid-area:2/1}
.pl-brand.pl-pic[data-count="1"] .pl-line .pl-price{grid-area:3/1}
.pl-brand.pl-pic .pl-foot{position:absolute;top:0;inset-inline-end:0;width:270px;height:270px;padding:40px;background:var(--tint);color:var(--ink)}
.pl-brand.pl-pic .pl-foot p{display:none}
`;
