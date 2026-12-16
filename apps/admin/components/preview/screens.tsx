import type { ReactNode } from "react";
import { KitSample } from "./kit-sample";
import { Package3Sample } from "./package-3-sample";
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
    key: "shop-window-new-parts",
    title: "Shop window: four facts, calls, take back, owner login",
    pkg: "Package 3",
    note: "The new parts of the shop window with an invented shop: the four facts in each state, the take-back ring, the owner's login steps and the call form. Arabic first; EN on the switch.",
    render: () => <Package3Sample />,
  },
];
