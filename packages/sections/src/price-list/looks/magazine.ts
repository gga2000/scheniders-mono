// «المجلة»: the list as a magazine's pages. A masthead across the whole
// sheet, one loud colour, and photos cut to different sizes that never line up
// twice the same way.

/** The products that take two columns, their photo beside their words: [in a picture of, the product's place]. */
const wide = (places: ReadonlyArray<readonly [count: number, place: number]>): string => {
  const each = (part: string) => places.map(([count, place]) => `.pl-magazine.pl-pic[data-count="${count}"] .pl-item:nth-child(${place})${part}`).join(",");
  return `${each("")}{grid-column:span 2;display:grid;grid-template:1fr auto/1fr 1fr;column-gap:20px}
${each(" .pl-photo")}{grid-row:1/3;height:100%}
${each(" .pl-who")}{align-self:end;height:auto}
${each(" .pl-name")}{display:-webkit-box;font-size:32px;white-space:normal}
${each(" .pl-price")}{--most:66px}
${each(" .pl-price .pl-was")}{right:calc(50% + 10px)}
${each(" .pl-price .pl-was").replaceAll(".pl-pic", ".pl-pic[data-reading=rtl]")}{left:calc(50% + 10px);right:auto}`;
};

export const MAGAZINE_CSS = `
.pl-magazine{--digit:.533;background:#f3f0e8;color:#14110f;font-family:var(--pl-alyamama),var(--pl-alyamama-latin),"Noto Sans Arabic",sans-serif}
.pl-magazine .pl-shop{font-size:var(--pl-shop);font-weight:900;line-height:1;letter-spacing:-.02em;color:#f0431c}
.pl-magazine .pl-sub{display:flex;justify-content:space-between;font-weight:600;border-block:solid #14110f}
.pl-magazine .pl-photo{display:block;overflow:hidden;background:#e2dccd;color:#f0431c}
.pl-magazine .pl-photo img{display:block;width:100%;height:100%;object-fit:cover}
.pl-magazine .pl-name{font-weight:600;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.pl-magazine .pl-detail{line-height:1.3;color:#6c645a}
.pl-magazine .pl-price{display:block;font-weight:900;line-height:1;letter-spacing:-.045em}
.pl-magazine .pl-price .pl-was{font-weight:500;letter-spacing:0;color:#6c645a;opacity:1}
.pl-magazine .pl-from{font-weight:600;letter-spacing:0;font-size:.36em}
.pl-magazine .pl-out .pl-photo img{filter:grayscale(1);opacity:.5}
.pl-magazine.pl-phone .pl-top{padding:22px 20px 0}
.pl-magazine.pl-phone .pl-logo{width:46px;height:46px;margin-bottom:14px}
.pl-magazine.pl-phone .pl-sub{font-size:16px;margin-top:14px;padding:7px 0;border-width:3px 0 1px}
.pl-magazine.pl-phone .pl-part{padding:22px 20px 0}
.pl-magazine.pl-phone .pl-group{font-size:34px;font-weight:900;line-height:1.15;margin-bottom:16px;letter-spacing:-.02em}
.pl-magazine.pl-phone .pl-line{display:grid;grid-template-columns:214px 1fr;gap:18px;margin-bottom:30px}
.pl-magazine.pl-phone .pl-line:nth-child(even){grid-template-columns:1fr 214px}
.pl-magazine.pl-phone .pl-item{position:relative;min-width:0}
.pl-magazine.pl-phone .pl-photo{height:268px}
.pl-magazine.pl-phone .pl-line:nth-child(odd) .pl-item:nth-child(2),.pl-magazine.pl-phone .pl-line:nth-child(even) .pl-item:nth-child(1){padding-top:92px}
.pl-magazine.pl-phone .pl-line:nth-child(odd) .pl-item:nth-child(2) .pl-photo,.pl-magazine.pl-phone .pl-line:nth-child(even) .pl-item:nth-child(1) .pl-photo{height:152px}
.pl-magazine.pl-phone .pl-price{--most:44px;--room:204px;margin-top:8px}
.pl-magazine.pl-phone .pl-line:nth-child(odd) .pl-item:nth-child(2) .pl-price,.pl-magazine.pl-phone .pl-line:nth-child(even) .pl-item:nth-child(1) .pl-price{--most:31px;--room:110px}
.pl-magazine.pl-phone .pl-price .pl-was{display:block;font-size:17px;margin:6px 0 0}
.pl-magazine.pl-phone .pl-name{font-size:17px;margin-top:10px}
.pl-magazine.pl-phone .pl-detail{font-size:14px}
.pl-magazine .pl-add{position:absolute;top:0;inset-inline-end:0}
.pl-magazine.pl-phone .pl-line:nth-child(odd) .pl-item:nth-child(2) .pl-add,.pl-magazine.pl-phone .pl-line:nth-child(even) .pl-item:nth-child(1) .pl-add{top:92px}
.pl-magazine .pl-step{background:#14110f;color:#fff;border-radius:0}
.pl-magazine .pl-step[data-on]{background:#f0431c}
.pl-magazine .pl-gone{display:block;background:#14110f;color:#fff;padding:5px 12px;opacity:1}
.pl-magazine .pl-bar>*{background:#f0431c;color:#fff;border-radius:0}
.pl-magazine .pl-lock{font-size:15px;font-weight:600}
.pl-magazine.pl-phone .pl-none{padding:36px 20px;font-size:22px;font-weight:600}
.pl-magazine.pl-pic{padding:34px 44px 44px;display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1fr)}
.pl-magazine.pl-pic .pl-shop{line-height:1.06;text-align:center;padding:.05em 0 .16em}
.pl-magazine.pl-pic .pl-logo{display:none}
.pl-magazine.pl-pic .pl-sub{font-size:32px;padding:8px 0 10px;border-width:6px 0 2px}
.pl-magazine.pl-pic .pl-list,.pl-magazine.pl-pic .pl-foot{grid-area:2/1;min-height:0;margin-top:22px;display:grid;grid-template:minmax(0,1fr) minmax(0,1fr) minmax(0,var(--last,188px))/repeat(4,minmax(0,1fr));gap:24px 20px}
.pl-magazine.pl-pic:is([data-count="6"],[data-count="7"],[data-count="8"]){--last:1fr}
.pl-magazine.pl-pic .pl-line{display:contents}
.pl-magazine.pl-pic .pl-item{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column}
.pl-magazine.pl-pic .pl-photo{flex:1;min-height:0}
.pl-magazine.pl-pic .pl-who{flex:none;display:flex;flex-wrap:wrap;align-items:baseline;column-gap:10px;height:32px;margin-top:10px;overflow:hidden}
.pl-magazine.pl-pic .pl-name{display:block;max-width:100%;overflow:hidden;font-size:25px;white-space:nowrap;text-overflow:ellipsis}
.pl-magazine.pl-pic .pl-detail{font-size:20px}
.pl-magazine.pl-pic .pl-price{--most:50px;--room:218px;margin-top:2px}
.pl-magazine.pl-pic .pl-price .pl-was{position:absolute;top:0;right:0;margin:0;padding:6px 12px;background:#14110f;color:#fff;font-size:24px;line-height:1}
.pl-magazine.pl-pic[data-reading=rtl] .pl-price .pl-was{right:auto;left:0}
.pl-magazine.pl-pic .pl-item:first-child,.pl-magazine.pl-pic[data-count="2"] .pl-item{grid-area:span 2/span 2}
.pl-magazine.pl-pic .pl-item:first-child .pl-who,.pl-magazine.pl-pic[data-count="2"] .pl-who{height:auto;display:block}
.pl-magazine.pl-pic .pl-item:first-child .pl-name,.pl-magazine.pl-pic[data-count="2"] .pl-name{font-size:40px;margin-top:4px}
.pl-magazine.pl-pic .pl-item:first-child .pl-detail,.pl-magazine.pl-pic[data-count="2"] .pl-detail{font-size:27px}
.pl-magazine.pl-pic .pl-item:first-child .pl-price{--most:112px;--room:460px;color:#f0431c}
.pl-magazine.pl-pic[data-count="2"] .pl-item:last-child .pl-price{--most:112px;--room:460px}
.pl-magazine.pl-pic[data-count="1"] .pl-item:first-child{grid-area:span 2/span 4;display:grid;grid-template:1fr auto/3fr 2fr;column-gap:32px}
.pl-magazine.pl-pic[data-count="1"] .pl-photo{grid-row:1/3;height:100%}
.pl-magazine.pl-pic[data-count="1"] .pl-who{align-self:end}
.pl-magazine.pl-pic[data-count="1"] .pl-item .pl-name{display:-webkit-box;font-size:52px;white-space:normal}
.pl-magazine.pl-pic[data-count="1"] .pl-item .pl-detail{font-size:32px}
.pl-magazine.pl-pic[data-count="1"] .pl-item .pl-price{--most:128px;--room:372px}
.pl-magazine.pl-pic[data-count="1"][data-reading=rtl] .pl-price .pl-was{left:416px}
.pl-magazine.pl-pic[data-count="1"][data-reading=ltr] .pl-price .pl-was{right:416px}
${wide([[7, 7], [6, 6], [4, 4], [3, 2], [3, 3]])}
.pl-magazine.pl-pic .pl-foot{position:relative;color:#f3f0e8;font-weight:700;--code:3/1/4/5}
.pl-magazine.pl-pic .pl-foot>*,.pl-magazine.pl-pic .pl-foot::before{grid-area:var(--code)}
.pl-magazine.pl-pic .pl-foot::before{content:"";background:#f0431c}
.pl-magazine.pl-pic .pl-qr{place-self:center end;width:150px;height:150px;margin-inline-end:19px;padding:10px;background:#f3f0e8;color:#14110f}
.pl-magazine.pl-pic .pl-foot p{place-self:center start;margin-inline-start:32px;font-size:50px;line-height:1.2;text-wrap:balance}
.pl-magazine.pl-pic[data-count="6"] .pl-foot{--code:3/3/4/5}
.pl-magazine.pl-pic[data-count="6"] .pl-qr{width:216px;height:216px;padding:14px}
.pl-magazine.pl-pic[data-count="6"] .pl-foot p{width:200px;margin-inline-start:28px;font-size:36px}
.pl-magazine.pl-pic:is([data-count="7"],[data-count="8"]) .pl-foot{--code:3/4/4/5}
.pl-magazine.pl-pic:is([data-count="7"],[data-count="8"]) .pl-qr{place-self:start center;width:172px;height:172px;margin:16px 0 0}
.pl-magazine.pl-pic:is([data-count="7"],[data-count="8"]) .pl-foot p{place-self:end center;margin:0 8px 14px;font-size:23px;text-align:center}
`;
