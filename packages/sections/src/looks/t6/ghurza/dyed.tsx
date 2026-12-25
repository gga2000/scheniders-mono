// White yarn photographed once and dyed in the browser: the colour is
// multiplied over the photo, so every strand and shadow stays real.

import { cn } from "../../../helpers/utils";
import { PHOTOS } from "./threads";

export function Dyed({ photo, dye, className }: { photo: "yarn" | "thread" | "thread-wide"; dye: string; className?: string }) {
  const image = `url(${PHOTOS}/${photo}.webp)`;
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none block bg-[length:100%_100%] bg-no-repeat bg-blend-multiply transition-[background-color] duration-500 [mask-repeat:no-repeat] [mask-size:100%_100%]", className)}
      style={{ backgroundColor: dye, backgroundImage: image, maskImage: image, WebkitMaskImage: image }}
    />
  );
}

/** One ball of yarn lying in the sun; the box it is given is the ball. */
export function YarnBall({ dye, className }: { dye: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none relative block aspect-square", className)}>
      <span
        className="absolute left-0 top-0 block aspect-square w-[162%] bg-[length:100%_100%] bg-no-repeat opacity-80"
        style={{ backgroundImage: `url(${PHOTOS}/yarn-shadow.webp)` }}
      />
      <Dyed photo="yarn" dye={dye} className="absolute inset-0" />
    </span>
  );
}
