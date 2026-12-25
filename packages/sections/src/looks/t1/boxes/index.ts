// The Boxes look («علبة»): every product lives in a shoe box.

import { lookSections, type LookPack } from "../../types";
import { BoxCard, BoxCategoryHead, BoxHeading } from "./card";
import boxInside from "./box_inside";
import boxLids from "./box_lids";
import boxStack from "./box_stack";
import { BoxesFooter } from "./footer.lazy";
import { BoxesHeader } from "./header.lazy";

export const boxesLook: LookPack = {
  sections: lookSections(boxStack, boxLids, boxInside),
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
