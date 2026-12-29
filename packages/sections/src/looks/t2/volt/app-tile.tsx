// A picture as a phone draws an app: a round white square, our own cut-outs
// stand in it and a shop's photo covers it. `before`: the size it had in the
// folder; that file is there already and stands in until the larger one is.

import { cn } from "../../../helpers/utils";
import { isCutOut, Pic } from "../pic";

export function AppTile({ src, name, sizes, before }: { src: string | null; name: string; sizes: string; before?: string }) {
  const room = cn(isCutOut(src) && "p-[11%]");
  return (
    <span className="vh-tile vh-round relative block aspect-square overflow-hidden">
      {before && <Pic src={src} alt="" sizes={before} className={room} />}
      <Pic src={src} alt="" name={name} sizes={sizes} className={room} />
    </span>
  );
}
