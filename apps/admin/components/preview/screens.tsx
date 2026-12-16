import type { ReactNode } from "react";
import { KitSample } from "./kit-sample";
import { StatusSample } from "./status-sample";
import { StaffTextsSample, TrialToolsSample } from "./trial-tools-sample";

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
    key: "trial-track",
    title: "7-day trial track",
    pkg: "Package 2",
    note: "Trials page: the month in the dark band, every trial shop on its 7 days (stuck and ending first), why shops left, and the reminders, all off. Invented shops; do not press the save buttons.",
    render: () => <TrialToolsSample />,
  },
  {
    key: "whatsapp-texts",
    title: "WhatsApp texts",
    pkg: "Package 2",
    note: "Every text staff send owners, as the owner reads it. A super admin edits one for everyone; one is shown changed.",
    render: () => <StaffTextsSample />,
  },
];
