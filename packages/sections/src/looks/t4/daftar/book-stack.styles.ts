// A book's height is `--u` times its own thickness, so the whole pile fits
// under the title on a short screen as well.
export const STACK_CSS = `
.t4bk{--u:clamp(2.7rem,7.1svh,3.8rem);position:relative;overflow:clip;display:flex;flex-direction:column;min-height:min(calc(100svh - 4rem),calc(20rem + var(--books)*5rem));padding:1.25rem 1rem 2.75rem;background:radial-gradient(130% 60% at 12% 0,color-mix(in srgb,var(--bk-surface) 55%,transparent),transparent 70%),linear-gradient(var(--bk-accent) 58%,color-mix(in srgb,var(--bk-accent) 80%,var(--bk-ink)));color:var(--bk-ink)}
.t4bk h1{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3.4rem,17.5vw,5.5rem);line-height:1.08;color:var(--bk-primary);text-wrap:balance}
.t4bk-say{margin-top:.6rem;font-size:1.125rem;line-height:1.7;max-width:26rem}
.t4bk-pile{position:relative;margin-top:auto;padding-top:2rem}
.t4bk-pile::after{content:"";position:absolute;inset-inline:3%;bottom:-.55rem;height:1.4rem;border-radius:50%;background:color-mix(in srgb,var(--bk-ink) 62%,transparent);filter:blur(.6rem)}
.t4bk-book{position:relative;width:var(--w);margin-inline-start:var(--x)}
.t4bk-book a{position:relative;display:flex;align-items:center;justify-content:space-between;gap:1rem;height:calc(var(--u)*var(--k));padding-inline:1.7rem;overflow:hidden;border-radius:.3rem;font-family:var(--bk-font-display);line-height:1.4;color:var(--foil);box-shadow:0 .55rem .7rem -.3rem rgb(20 0 30/.6),inset 0 .1rem .1rem rgb(255 240 220/.28),inset 0 -.7rem .8rem -.5rem rgb(20 0 20/.5);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.t4bk-book a::before{content:"";position:absolute;inset-block:0;inset-inline:.85rem;border-inline:.28rem double var(--foil);opacity:.75}
.t4bk-book[data-foil=gold]{--foil:#ffdf9c}
.t4bk-book[data-foil=ink]{--foil:#330a14}
.t4bk-book img{z-index:-1}
.t4bk-book a{isolation:isolate}
.t4bk-title{position:relative;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800;font-size:1.25rem}
.t4bk-price{position:relative;flex:none;font-weight:800;font-size:1.125rem}
.t4bk-price small{font-size:.62em;font-weight:600}
.t4bk-book:nth-child(6n+1){--w:86%;--x:7%;--k:1;z-index:7}
.t4bk-book:nth-child(6n+2){--w:94%;--x:1%;--k:.9;z-index:6}
.t4bk-book:nth-child(6n+3){--w:90%;--x:6%;--k:1.04;z-index:5}
.t4bk-book:nth-child(6n+4){--w:95%;--x:2%;--k:.86;z-index:4}
.t4bk-book:nth-child(6n+5){--w:89%;--x:8%;--k:.96;z-index:3}
.t4bk-book:nth-child(6n){--w:93%;--x:3%;--k:.88;z-index:2}
.t4bk-book:last-child{--w:100%;--x:0%;--k:1.12;z-index:1}
.t4bk-book a:active{transform:translateX(var(--out))}
.t4bk{--out:1rem}.t4bk[data-rtl]{--out:-1rem}
@media (hover:hover){.t4bk-book a:hover{transform:translateX(var(--out))}}
@media (prefers-reduced-motion:no-preference){
.t4bk-book{animation:t4bk-drop .62s cubic-bezier(.3,.05,.5,1) backwards;animation-delay:calc(var(--from-floor)*95ms)}
.t4bk-pile::after{animation:t4bk-shade .7s ease-out backwards}
}
[data-bk-motion=reduce] :is(.t4bk-book,.t4bk-pile::after){animation:none}
@keyframes t4bk-drop{0%{transform:translateY(-105svh) rotate(var(--tilt,-2deg))}72%{transform:none}84%{transform:translateY(-.28rem)}}
.t4bk-book:nth-child(even){--tilt:2.5deg}
@keyframes t4bk-shade{from{opacity:0}}
@media (min-width:900px){
.t4bk{--u:clamp(3.3rem,8.7svh,5.4rem);--out:2.5rem;min-height:min(calc(100svh - 5rem),calc(24rem + var(--books)*5rem));padding:0 max(2.5rem,calc((100% - 80rem)/2)) 4rem;display:grid;grid-template-columns:1fr minmax(0,41rem);gap:3.5rem;align-items:end}
.t4bk[data-rtl]{--out:-2.5rem}
.t4bk-words{align-self:center}
.t4bk h1{font-size:clamp(5rem,8vw,8rem);line-height:1.05}
.t4bk-say{font-size:1.375rem;margin-top:1.25rem}
.t4bk-pile{margin:0;padding-top:3rem}
.t4bk-book a{padding-inline:2.75rem}
.t4bk-book a::before{inset-inline:1.35rem;border-inline-width:.36rem}
.t4bk-title{font-size:clamp(1.5rem,3.3svh,2.05rem)}
.t4bk-price{font-size:clamp(1.25rem,2.8svh,1.7rem)}
}
@media (prefers-reduced-motion:reduce){.t4bk-book a{transition:none}}
`;
