// The photo is laid so that its blank page falls exactly on the words' box:
// on a phone one page fills the screen (the right one when the store reads
// from the right), on a computer the words run over both. The numbers are
// where the pages are in the two photos; the cloth under the book runs on in
// its own colour, and the photo thins out into it at its sides.
export const BOOK_CSS = `
.t4ob{position:relative;overflow:clip;background:#420a14;padding:4.5rem 1.1rem 5.5rem}
.t4ob-page{--x:5;--y:14;--w:44;--h:70;position:relative;isolation:isolate;max-width:34rem;min-height:34rem;margin-inline:auto;padding:2.25rem 1.35rem 3rem 1rem;color:#33101a}
.t4ob[data-rtl] .t4ob-page{--x:51;--w:42;padding-inline:1.35rem 1.6rem}
.t4ob-photo{position:absolute;z-index:-1;width:calc(100%*100/var(--w));height:calc(100%*100/var(--h));left:calc(-100%*var(--x)/var(--w));top:calc(-100%*var(--y)/var(--h))}
.t4ob-wide{display:none}
.t4ob h2{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3.2rem,16vw,4.5rem);line-height:1.2;color:var(--bk-primary)}
.t4ob-chapter{margin-top:1.1rem}
.t4ob h3{font-family:var(--bk-font-display);font-weight:900;font-size:1.45rem;line-height:1.5}
.t4ob h3 a{display:flex;align-items:center;min-height:2.75rem}
.t4ob li a{display:flex;align-items:baseline;gap:.5rem;min-height:2.75rem;padding-block:.5rem;font-size:1.0625rem;font-weight:500;line-height:1.6}
.t4ob li span:first-child{min-width:0}
.t4ob i{flex:1;min-width:1.5rem;border-bottom:.14rem dotted currentColor;opacity:.5;translate:0 -.2rem}
.t4ob [data-t4-price]{flex:none;font-family:var(--bk-font-display);font-weight:800;font-size:1.2rem}
.t4ob [data-t4-price] small{font-size:.62em;font-weight:600}
.t4ob li a:hover,.t4ob h3 a:hover{color:var(--bk-primary)}
.t4ob li a:hover i{opacity:1}
.t4ob-gone{opacity:.55;text-decoration:line-through}
@media (min-width:760px){
.t4ob{padding:min(5.5rem,7vw) 2rem min(7rem,8vw)}
.t4ob-page,.t4ob[data-rtl] .t4ob-page{--x:9.5;--y:12;--w:80.5;--h:74;box-sizing:border-box;max-width:min(80.5vw,96rem);min-height:clamp(26rem,41.5vw,50rem);padding:clamp(2rem,4vw,4rem) clamp(2rem,4vw,4.5rem);columns:2;column-gap:clamp(5rem,11vw,10.5rem)}
.t4ob-tall{display:none}.t4ob-wide{display:block;-webkit-mask:linear-gradient(90deg,transparent,#000 7%,#000 95%,transparent);mask:linear-gradient(90deg,transparent,#000 7%,#000 95%,transparent)}
.t4ob h2{font-size:clamp(3.4rem,6.6vw,6.5rem);line-height:1.15}
.t4ob-chapter{break-inside:avoid;margin-top:0;padding-top:clamp(.75rem,1.4vw,1.5rem)}
.t4ob h3{font-size:clamp(1.4rem,2vw,1.9rem);break-after:avoid}
.t4ob li a{font-size:clamp(1rem,1.25vw,1.1875rem)}
.t4ob [data-t4-price]{font-size:clamp(1.15rem,1.5vw,1.45rem)}
}
`;
