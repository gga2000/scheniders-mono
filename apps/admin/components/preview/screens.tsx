import type { ReactNode } from "react";
import { KitSample } from "./kit-sample";
import { StatusSample } from "./status-sample";
import { MyWorkSample } from "@/components/my-work/my-work-sample";
import { WhoCanDoWhatSample } from "@/components/team/who-can-do-what-sample";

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
    key: "my-work",
    title: "My work",
    pkg: "Package 4",
    note: "Noor's Wednesday: one late call, two chats, three shops in trouble, a receipt, the day ring and the team.",
    render: () => <MyWorkSample />,
  },
  {
    key: "who-can-do-what",
    title: "Who can do what",
    pkg: "Package 4",
    note: "Team page tab: actions down the side, people across, Remove access under each person but you.",
    render: () => <WhoCanDoWhatSample />,
  },
];
