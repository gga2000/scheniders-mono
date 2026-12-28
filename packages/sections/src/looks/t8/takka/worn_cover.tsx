"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "../../../helpers/utils";
import { FillPhoto } from "../../t3/shared";

/** How wide a round sample draws its cover: the small photo of both. */
export const SAMPLE_SIZES = "(min-width:1024px) 128px, 78px";

export const WORN_CSS = `
.spin-shine{background:linear-gradient(105deg,transparent 36%,rgb(255 255 255/.38) 48%,rgb(255 255 255/.08) 56%,transparent 64%) calc(50% + var(--shine,0%)) 0/240% 100% no-repeat;-webkit-mask-size:100% 100%;mask-size:100% 100%;animation:spin-shine 400ms backwards}
@keyframes spin-shine{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.spin-shine{animation:none}}
`;

const onLoad = (tell: () => void) => {
  window.addEventListener("load", tell, { once: true });
  return () => window.removeEventListener("load", tell);
};

/** Not `whenIdle`: other parts of the page bring that helper too, and a scene
 *  that shares it is asked for under a name no file has
 *  (apps/storefront/scripts/page-files.mjs). The phone then turns a second later. */
export const usePageLoaded = () =>
  useSyncExternalStore(
    onLoad,
    () => document.readyState === "complete",
    () => false,
  );

/** A cover on the phone's back, and the light that runs over it. Only the
 *  first one's photo loads with the page; the others come after it, or when
 *  they are put on. Until then a cover shows the small photo its round sample
 *  already brought, so the phone never comes round bare. */
export function WornCover({ image, first, shown, pageLoaded }: { image: string; first: boolean; shown: boolean; pageLoaded: boolean }) {
  const back = useRef<HTMLSpanElement>(null);
  const [asked, setAsked] = useState(first);
  if (!asked && (shown || pageLoaded)) setAsked(true);
  // The light is cut to the cover's outline with the very file its photo came
  // in: the one the shop uploaded can weigh many times more.
  const [file, setFile] = useState("");

  useEffect(() => {
    // Its own photo lies over the small one.
    const photo = asked ? [...(back.current?.querySelectorAll("img") ?? [])].at(-1) : undefined;
    if (!photo) return;
    let gone = false;
    const lay = (src: string) => {
      if (!gone) setFile(src);
    };
    const loaded = () => {
      const src = photo.currentSrc;
      // One that can't be drawn leaves the small photo where it is.
      photo.decode().then(() => lay(src), () => lay(""));
    };
    if (photo.naturalWidth > 0) loaded();
    photo.addEventListener("load", loaded);
    return () => {
      gone = true;
      photo.removeEventListener("load", loaded);
    };
  }, [asked, image]);

  const cut = file ? `url("${file}")` : undefined;
  return (
    <span ref={back} className={cn("absolute inset-0", !shown && "invisible")}>
      {!first && !file && <FillPhoto src={image} sizes={SAMPLE_SIZES} className="object-fill" />}
      {asked && <FillPhoto src={image} sizes="(min-width:1024px) 330px, 52vw" priority={first} className="object-fill" />}
      {cut && <span className="spin-shine absolute inset-0" style={{ maskImage: cut, WebkitMaskImage: cut }} />}
    </span>
  );
}
