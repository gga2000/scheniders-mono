// The sunny wall at the top of a page: the header lies on it, a page's name
// stands on the table's edge, and the table fades into the page. A category
// shows the shadow of a perfume bottle and the light that came through it.

import type { ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import { ScenePhoto } from "../shared";

const PHOTOS = "/example-products/looks/t3_mist";

// `--sun-edge` is how high the table's edge stands above the photo's end.
// The light comes from the left, so the words stand on the right, in the
// shade; a page read from the left turns the whole wall around.
const CSS = `
[data-store-root]{--sun-edge:22.1vw;--sun-title:3.6rem}
.sun-top{position:relative;isolation:isolate;display:flex;flex-direction:column;justify-content:flex-end;min-height:min(82vw,24rem);padding:5rem 1.25rem 0;color:#fff3dc}
.sun-top-photo{position:absolute;inset:0;z-index:-1;overflow:hidden}
.sun-top[data-from-left] .sun-top-photo{transform:scaleX(-1)}
.sun-top-photo::before{content:"";position:absolute;inset:0;z-index:1;background:linear-gradient(to left,rgb(70 30 5/.5),transparent 62%)}
.sun-top-photo::after{content:"";position:absolute;inset:auto 0 0;z-index:1;height:75%;max-height:calc(var(--sun-edge)*.8);background:linear-gradient(to bottom,transparent,var(--bk-surface) 94%)}
.sun-title{max-width:8.2em;text-shadow:0 .03em .4em rgb(70 30 5/.4);margin-bottom:-.33em;font-size:var(--sun-title);line-height:.98}
.sun-title[data-long]{font-size:calc(var(--sun-title)*.7)}
.sun-note{min-height:var(--sun-edge);padding-top:calc(var(--sun-title)*.33 + .4rem);color:var(--bk-ink)}
.sun-bleed{margin:calc(-1*var(--bk-section-y)) calc(50% - 50vw) 0}
.sun-low{min-height:56vw}
@media (min-width:640px){[data-store-root]{--sun-edge:13.6vw}.sun-low{min-height:16rem}}
@media (min-width:1024px){
[data-store-root]{--sun-title:min(8rem,8.4vw)}
.sun-top{min-height:min(40vw,max(36rem,30vw),78svh);padding:8rem max(2rem,calc(50vw - 36rem)) 0}
.sun-low{min-height:min(24vw,24rem)}
.sun-top-photo::before{background:linear-gradient(to left,rgb(70 30 5/.45),transparent 56%)}
}
`;

export function SunTop({
  photo = "shadow",
  src,
  wide,
  rtl,
  priority = true,
  className,
  children,
}: {
  photo?: "shadow" | "bag" | "empty" | "gift";
  /** Photos of the merchant's own, in place of ours. */
  src?: string;
  wide?: string;
  rtl: boolean;
  priority?: boolean;
  /** `sun-bleed`: reach the page's edges from inside a padded section.
   *  `sun-low`: a strip instead of a wall. */
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div data-sun-top="" data-from-left={rtl ? undefined : ""} className={cn("sun-top", className)}>
      <style href="bk-sun-top" precedence="bk-sections">{CSS}</style>
      <div aria-hidden="true" className="sun-top-photo">
        <ScenePhoto
          src={src ?? `${PHOTOS}/${photo}.webp`}
          wide={src ? wide : `${PHOTOS}/${photo}-wide.webp`}
          wideFrom={640}
          priority={priority}
          className="object-bottom"
        />
      </div>
      {children}
    </div>
  );
}
