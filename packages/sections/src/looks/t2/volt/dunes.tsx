// The phone's wallpaper, in the brand colour: on the home screen of folders,
// behind the menu and over a category's page. The photo is the land alone,
// cut along its crest; the sky over it is drawn (HOME_SCREEN in css.ts).

import { cn } from "../../../helpers/utils";
import { Pic } from "../pic";

const PHOTOS = "/example-products/looks/t2_volt";
export const DUNES = { tall: `${PHOTOS}/wallpaper.webp`, wide: `${PHOTOS}/wallpaper-wide.webp` };

export function Dunes({ photo, sizes, className }: { photo: keyof typeof DUNES; sizes: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("vh-wall absolute inset-0 -z-10", className)}>
      <span className="vh-land absolute inset-x-0 bottom-0">
        <Pic src={DUNES[photo]} alt="" mode="fill" sizes={sizes} />
      </span>
    </span>
  );
}
