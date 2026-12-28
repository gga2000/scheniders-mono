// The sunny wall behind a product page: the same wall and table as the home
// page's. On a phone the photo stands on it and the words follow on the
// page; on a computer the words stand on the wall too, in its shade.

import { ScenePhoto } from "../shared";

const PHOTOS = "/example-products/looks/t3_mist";

/** Cream on the shaded wall: every colour the buy box draws with. */
const SHADE = "--bk-ink:#fff3dc;--bk-ink-soft:rgb(255 243 220/.84);--bk-surface:#613211;--bk-surface-alt:rgb(255 243 220/.16);--bk-primary:#fff3dc;--bk-on-primary:#2b1505;--bk-divider:rgb(255 243 220/.34);--bk-danger:#ffc2a3;--bk-danger-text:#ffc2a3";

/** The buy bar at the foot of the screen is drawn in here, over a wall that
 *  hangs behind everything. So the whole stands as high as that bar does
 *  (`SCREEN_BAR_LAYER`): any lower, and the parts further down the page are
 *  drawn over the bar. The header stays above it. */
const CSS = `
.sunlit{position:relative;z-index:35}
.sunlit-wall{position:absolute;inset:0 0 auto;z-index:-1;height:calc(4.75rem + 97.5vw + 30vw);overflow:hidden}
.sunlit-wall::after{content:"";position:absolute;inset:auto 0 0;height:24vw;background:linear-gradient(to bottom,transparent,var(--bk-surface) 96%)}
@media (min-width:1024px){
.sunlit{min-height:min(100vh,62rem)}
.sunlit-wall{height:auto;bottom:0}
.sunlit-wall::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(to right,transparent 44%,rgb(70 30 5/.55) 62%)}
.sunlit-wall::after{z-index:1;height:9rem}
.sunlit-words{${SHADE};color:#fff3dc}
.sunlit-words .fixed{--bk-ink:#2b1505;--bk-surface:#f8eddb;--bk-primary:#6f2e08;--bk-on-primary:#fff3dc;--bk-divider:rgb(43 21 5/.14)}
}
`;

export function SunnyWall() {
  return (
    <>
      <style href="bk-sunlit" precedence="bk-sections">{CSS}</style>
      <div aria-hidden="true" className="sunlit-wall">
        <ScenePhoto src={`${PHOTOS}/wall.webp`} wide={`${PHOTOS}/wall-wide.webp`} priority className="object-bottom" />
      </div>
    </>
  );
}
