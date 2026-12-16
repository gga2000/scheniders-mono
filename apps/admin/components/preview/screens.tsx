import type { ReactNode } from "react";
import { KitSample } from "./kit-sample";
import { GrowSample } from "./grow-sample";
import { PlansSample } from "./plans-sample";
import { StatusSample } from "./status-sample";

/**
 * A screen on the Previews page: drawn by its real view component with
 * invented data, so a super admin sees it before it touches real shops
 * (build plan base). Each package registers its views here.
 */
export interface PreviewScreen {
  /** Stable, in the page's address: ?screen=<key>. */
  key: string;
  title: string;
  /** "Base", "Package 1", ... */
  pkg: string;
  /** One line on what to look at. */
  note: string;
  render: () => ReactNode;
}

export const PREVIEW_SCREENS: readonly PreviewScreen[] = [
  {
    key: "kit",
    title: "Screen kit",
    pkg: "Base",
    note: "Every shared part once: the dark band, cards with a strip, chips, bars and empty lists.",
    render: () => <KitSample />,
  },
  {
    key: "status",
    title: "System status",
    pkg: "Package 1",
    note: "Prime refusing our login for 90 minutes, WhatsApp off on purpose, everything else running. The buttons change nothing here.",
    render: () => <StatusSample />,
  },
  {
    key: "plans",
    title: "Plans and prices",
    pkg: "Package 6",
    note: "The Team price going from 25,000 to 29,000: who it touches and when. Two shops trying Price tests. Nothing here is saved.",
    render: () => <PlansSample />,
  },
  {
    key: "grow",
    title: "Grow",
    pkg: "Package 6",
    note: "A goal of 50 paying shops, a message to the 3 trials ending soon on its way to Ali's phone first, and where shops come from. Nothing here is sent.",
    render: () => <GrowSample />,
  },
];
