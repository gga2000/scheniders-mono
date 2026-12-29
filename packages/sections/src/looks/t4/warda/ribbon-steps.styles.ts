import { titleSize } from "../shell/title-size";

// The ribbon has one bend for each step, so its box is as high as the rows
// together and starts a little above them: every step then stands in the
// middle of its bend. The first one also leaves room for the bow.
export const RIBBON_CSS = `
.t4rs{position:relative;color:var(--bk-ink);padding:3.5rem 0 4rem;overflow:hidden}
.t4rs>h2{font-family:var(--bk-font-display);font-weight:700;font-size:${titleSize("clamp(2.9rem,13.5vw,6.5rem)", "89vw")};line-height:1.3;text-align:center;padding-inline:1rem;text-wrap:balance}
.t4rs-run{--rows:4.75rem;position:relative;max-width:58rem;margin:1rem auto 0}
.t4rs-bow{position:absolute;z-index:1;top:0;left:50%;translate:-50% 0;width:11rem;height:auto;overflow:visible}
.t4rs-silk{position:absolute;top:3.5rem;left:0;width:100%;height:calc(100% - var(--rows));overflow:visible}
.t4rs-ltr .t4rs-silk{transform:scaleX(-1)}
.t4rs-silk path{fill:none;vector-effect:non-scaling-stroke}
.t4rs ol{position:relative;padding-top:var(--rows);display:grid;grid-auto-rows:1fr}
.t4rs li{min-height:13.5rem;width:62%;padding:2.1rem 1.25rem;display:flex;flex-direction:column;justify-content:center}
.t4rs li:first-child{justify-content:flex-start;padding-top:4.25rem}
.t4rs li:nth-child(even){margin-inline-start:auto;padding-inline-start:0;width:60%}
.t4rs li h3{font-family:var(--bk-font-display);font-weight:700;font-size:1.65rem;line-height:1.5}
.t4rs li p{line-height:1.8;margin-top:.15rem}
@media (min-width:900px){.t4rs{padding:6rem 0}.t4rs-run{--rows:6.75rem}.t4rs li{min-height:15rem;width:50%;padding-block:1.5rem}.t4rs li:first-child{padding-top:4rem}.t4rs li h3{font-size:2.4rem}.t4rs li p{font-size:1.15rem;max-width:24rem}.t4rs-bow{width:16rem}.t4rs-silk{top:5.25rem}.t4rs li:nth-child(even){width:46%}}
`;
