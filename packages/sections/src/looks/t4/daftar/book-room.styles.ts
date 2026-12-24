import { ROOM } from "./styles";

// The words stand on the room's bare wall. The wall goes on above the photo
// in its own colour, so any number of words fits before the shelves begin.
export const ROOM_CSS = `
.t4br{position:relative;overflow:clip;background:#4a0f14;color:var(--bk-surface)}
.t4br-words{position:relative;z-index:1;max-width:80rem;margin-inline:auto;padding:5rem 1.25rem 0}
.t4br h2{font-family:var(--bk-font-display);font-weight:900;font-size:clamp(3.1rem,15vw,7.5rem);line-height:1.15;color:var(--bk-secondary);text-wrap:balance}
.t4br-say{margin-top:.5rem;font-size:1.125rem;line-height:1.8;max-width:34rem}
.t4br ol{display:grid;gap:1.35rem;margin-top:1.75rem}
.t4br li b{display:block;font-family:var(--bk-font-display);font-weight:800;font-size:1.45rem;line-height:1.5}
.t4br li p{line-height:1.8;opacity:.9;max-width:26rem}
.t4br-photo{position:relative;aspect-ratio:1000/1781;margin-top:-32vw;-webkit-mask:linear-gradient(transparent,#000 24%);mask:linear-gradient(transparent,#000 24%)}
.t4br-photo::after{content:"";position:absolute;inset:auto 0 0;height:16%;background:linear-gradient(transparent,${ROOM})}
.t4br-wide{display:none}
@media (min-width:760px){
.t4br-tall{display:none}.t4br-wide{display:block;aspect-ratio:2000/1123;margin-top:-13vw}
.t4br-words{padding:7rem 2.5rem 0}
.t4br ol{grid-template-columns:repeat(3,1fr);gap:3rem;margin-top:2.75rem}
.t4br li b{font-size:1.75rem}
.t4br li p{font-size:1.0625rem}
}
`;
