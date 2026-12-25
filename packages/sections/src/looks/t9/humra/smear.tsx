// One swipe of a lipstick, photographed in grey and coloured here: the photo
// gives the grooves and the dry end, the page gives the colour.

import { cn } from "../../../helpers/utils";
import { PHOTOS } from "./shades";

const PICTURE = `url(${PHOTOS}/smear.webp)`;

export function Smear({ colour, className }: { colour: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block aspect-[222/900] bg-[length:100%_100%] [mask-size:100%_100%]", className)}
      style={{ backgroundColor: colour, backgroundImage: PICTURE, backgroundBlendMode: "hard-light", maskImage: PICTURE, WebkitMaskImage: PICTURE }}
    />
  );
}
