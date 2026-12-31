// The pages of this look are drawn 390 wide. In its styles `12u` is 12 of
// those pixels, as large as the column makes them on this phone: the column
// is the screen's width, and no wider than 430 pixels on a computer.

/** The CSS of a part, with every `Nu` written out. */
export const units = (css: string): string => css.replace(/(-?\d*\.?\d+)u\b/g, "calc($1*var(--u))");

/** The size a photo that fills the column asks for. A card that shows a photo
 *  of the show asks for it too: the phone already has that copy. */
export const COLUMN = "(min-width:430px) 430px, 100vw";

/** The column every part of the look is laid in. */
export const COLUMN_CSS = units(`
.rh{--u:calc(min(100vw,430px)/390);--rh-ink:var(--bk-ink,#1d1715);--rh-buy:var(--bk-primary,#f7db17);--rh-on-buy:var(--bk-on-primary,#1d1715);--rh-cream:#fff8ea;--rh-card:#fffdf8;--rh-gold:#ffd29a;--rh-line:rgba(29,23,21,.13);position:relative;width:min(100%,430px);margin-inline:auto;font-family:var(--bk-font-body);-webkit-font-smoothing:antialiased;text-align:start}
.rh *{box-sizing:border-box}
.rh :is(h2,h3,h4,p){margin:0}
.rh-ar{direction:rtl}
.rh-num{font-family:var(--bk-font-display);font-variant-numeric:tabular-nums;unicode-bidi:isolate;direction:ltr;display:inline-block}
.rh-wallbg{background:linear-gradient(90deg,var(--wl),var(--wm) 50%,var(--wr))}
.rh-floorbg{background:linear-gradient(90deg,var(--fl),var(--fm) 50%,var(--fr))}
.rh-ch{position:relative;border-radius:34u 34u 0 0;margin-top:-34u;overflow:hidden;color:var(--on)}
.rh-kick{display:block;font:700 12.5u/1 var(--bk-font-display);opacity:.9;margin-bottom:9u}
.rh-ch h2{font:900 42u/1.18 var(--bk-font-display);letter-spacing:-.012em}
.rh-who{display:flex;align-items:center;gap:10u;margin-top:13u}
.rh-av{flex:none;width:36u;height:36u;border-radius:50%;background:var(--wm,var(--rh-ink));color:#fff;display:grid;place-items:center;font:800 15u/1 var(--bk-font-display)}
.rh-who b{font:700 13.5u/1 var(--bk-font-display);display:block}
.rh-who small{display:block;font:500 11u/1 var(--bk-font-body);opacity:.6;margin-top:5u}
.rh-stars{display:flex;gap:1u;direction:ltr;margin-inline-start:auto}
.rh-stars svg{width:15u;height:15u}
.rh-stars svg[data-off]{opacity:.28}
.rh-qc{background:var(--rh-cream);color:var(--rh-ink);border-radius:24u;padding:16u 16u 14u;box-shadow:0 10u 22u rgba(20,10,30,.16)}
.rh-qc p{font:600 15.5u/1.62 var(--bk-font-body);overflow-wrap:anywhere}
.rh-qc .rh-stars{color:#e0a100}
.rh-rate{text-align:center;direction:ltr}
.rh-rate b{display:block;font:900 46u/.95 var(--bk-font-display)}
.rh-rate .rh-stars{color:var(--rh-gold);justify-content:center;margin:6u 0 0}
.rh-rate small{display:block;font:500 11.5u/1 var(--bk-font-body);opacity:.85;margin-top:6u}
.rh-scroller{display:flex;gap:10u;padding:18u 16u 4u;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.rh-scroller::-webkit-scrollbar{display:none}
.rh-scroller .rh-qc{flex:none;width:300u;scroll-snap-align:center;display:flex;flex-direction:column;justify-content:space-between;min-height:232u}
.rh-scroller .rh-qc p{font-size:14.5u}
.rh-pop{transform:rotate(var(--r,0deg))}
.rh-live .rh-rv{transition:opacity .5s cubic-bezier(.2,.7,.2,1),transform .6s cubic-bezier(.2,.7,.2,1)}
.rh-live .rh-rv:not(.rh-in){opacity:0;transform:translateY(26u)}
.rh-live .rh-pop{transition:opacity .2s,transform .5s cubic-bezier(.34,1.56,.64,1)}
.rh-live .rh-pop:not(.rh-in){opacity:0;transform:rotate(var(--r,0deg)) scale(0)}
`);
