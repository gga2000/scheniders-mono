import type { ReactNode } from "react";
import { AllCustomersSample, AllOrdersSample, CustomerWindowSample } from "@/components/all-stores/all-stores-sample";
import { KitSample } from "./kit-sample";
import { GrowSample } from "./grow-sample";
import { Package3Sample } from "./package-3-sample";
import { PlansSample } from "./plans-sample";
import { StatusSample } from "./status-sample";
import { SetupSample } from "@/components/setup/setup-sample";
import { CloseDaySample } from "@/components/payments/close-day-sample";
import { ReceiptReadsSample } from "@/components/payments/receipt-reads-sample";
import { MyWorkSample } from "@/components/my-work/my-work-sample";
import { WhoCanDoWhatSample } from "@/components/team/who-can-do-what-sample";
import { StaffTextsSample, TrialToolsSample } from "./trial-tools-sample";
import { UnfinishedSignupsSample } from "./unfinished-signups-sample";

/**
 * A screen on the Previews page: drawn by its real view component with
 * invented data, so a super admin sees it before it touches real shops
 * (build plan base). Each package registers its views here.
 */
export interface PreviewScreen {
  /** Stable, in the page's address: ?screen=<key>. */
  key: string;
  title: string;
  /** The live page this screen is on now, or null while it is only shown here. */
  page: string | null;
  /** One line on what to look at. */
  note: string;
  render: () => ReactNode;
}

export const PREVIEW_SCREENS: readonly PreviewScreen[] = [
  {
    key: "kit",
    title: "Screen kit",
    page: null,
    note: "Every shared part once: the dark band, cards with a strip, chips, bars and empty lists.",
    render: () => <KitSample />,
  },
  {
    key: "status",
    title: "System status",
    page: "/status",
    note: "Prime refusing our login for 90 minutes, two receipts waiting too long, WhatsApp not watched. The buttons change nothing here.",
    render: () => <StatusSample />,
  },
  {
    key: "my-work",
    title: "My work",
    page: "/my-work",
    note: "Noor's Wednesday: one late call, two chats, three shops in trouble, two receipts, the day ring and the team.",
    render: () => <MyWorkSample />,
  },
  {
    key: "setup",
    title: "Set-up calls",
    page: "/setup",
    note: "Noor on the phone with a new perfume shop: products and logo done, delivery prices next. Save prices and Send work on this page only.",
    render: () => <SetupSample />,
  },
  {
    key: "close-day",
    title: "Close the day",
    page: "/payments",
    note: "Payments, Today tab: type what the Qi and Zain Cash apps say beside our receipts. Yesterday is 25,000 apart; press the days at the top.",
    render: () => <CloseDaySample />,
  },
  {
    key: "receipt-reads",
    title: "Receipts are read automatically",
    page: "/payments",
    note: "Payments, Receipts tab: one receipt was added automatically and waits for a second look; the other has two red checks, so a person decides. The buttons save nothing here.",
    render: () => <ReceiptReadsSample />,
  },
  {
    key: "who-can-do-what",
    title: "Who can do what",
    page: "/team",
    note: "Team page tab: actions down the side, people across, Remove access under each person but you.",
    render: () => <WhoCanDoWhatSample />,
  },
  {
    key: "trial-track",
    title: "7-day trial track",
    page: "/trials",
    note: "Trials page: the month in the dark band, every trial shop on its 7 days (stuck and ending first), why shops left, and the reminders, all off. Invented shops; do not press the save buttons.",
    render: () => <TrialToolsSample />,
  },
  {
    key: "unfinished-signups",
    title: "People who left the sign-up",
    page: "/trials",
    note: "Trials page, Didn't finish sign-up: who gave a WhatsApp number and left, the message that brings them back, and one who came back. Invented people; the numbers belong to nobody.",
    render: () => <UnfinishedSignupsSample />,
  },
  {
    key: "whatsapp-texts",
    title: "WhatsApp texts",
    page: "/texts",
    note: "Every text staff send owners, as the owner reads it. A super admin edits one for everyone; one is shown changed.",
    render: () => <StaffTextsSample />,
  },
  {
    key: "shop-window-new-parts",
    title: "Shop window: four facts, calls, take back, owner login",
    page: "/merchants",
    note: "The new parts of the shop window with an invented shop: the four facts in each state, the take-back ring, the owner's login steps and the call form. Arabic first; EN on the switch.",
    render: () => <Package3Sample />,
  },
  {
    key: "all-orders",
    title: "All orders",
    page: "/all-orders",
    note: "Every shop's orders as they come in: today in the dark band, status chips, the stream with the shop on each card, busiest shops and the map. Press the chips and the map.",
    render: () => <AllOrdersSample />,
  },
  {
    key: "all-customers",
    title: "All customers",
    page: "/all-customers",
    note: "Every shop's customers as people: the band, who buys from 2+ shops, and each person's shops, delivered share and spend. Sort by a column head.",
    render: () => <AllCustomersSample />,
  },
  {
    key: "customer-window",
    title: "Customer window",
    page: "/all-customers",
    note: "One person across every shop: every order as a square, spend per shop, numbers with Show number, Same person and Undo. Type two letters in Same person.",
    render: () => <CustomerWindowSample />,
  },
  {
    key: "plans",
    title: "Plans and prices",
    page: "/plans",
    note: "The Team price going from 25,000 to 29,000: who it touches and when. Two shops trying Price tests. Nothing here is saved.",
    render: () => <PlansSample />,
  },
  {
    key: "grow",
    title: "Grow",
    page: "/grow",
    note: "A goal of 50 paying shops, a message to the 3 trials ending soon on its way to Ali's phone first, and where shops come from. Nothing here is sent.",
    render: () => <GrowSample />,
  },
];
