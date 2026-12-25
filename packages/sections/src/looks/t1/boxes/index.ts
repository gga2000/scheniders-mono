// The Boxes look («علبة»): every product lives in a shoe box.

import type { LookPack } from "../../types";
import { BoxCard, BoxCategoryHead, BoxHeading } from "./card";
import { BoxesFooter } from "./footer.lazy";
import { BoxesHeader } from "./header.lazy";

export const boxesLook: LookPack = {
  grids: {
    t1_boxes: {
      Card: BoxCard,
      gridClassName: "grid grid-cols-2 gap-x-3 gap-y-7 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4 lg:gap-x-6 lg:gap-y-10",
      boxClassName: "mx-auto max-w-[var(--look-room,72rem)]",
      Heading: BoxHeading,
      CategoryHead: BoxCategoryHead,
    },
  },
  headers: { t1_boxes: BoxesHeader },
  footers: { t1_boxes: BoxesFooter },
};
