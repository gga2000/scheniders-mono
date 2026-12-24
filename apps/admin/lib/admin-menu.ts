/*
 * The console's menu: six places named in words, and Settings at the foot.
 *
 * It had fifteen links in two lists ("Navigation", "Analytics"), opened as
 * icons with no words, and called leads "Prospects". Pages that are opened
 * once a month sit one level down, under the place they belong to, and show
 * when that place is open: two clicks away, never gone. A page reached only by
 * typing its address (Lead numbers) is on the menu now.
 */

import { hasPermission } from "./admin-permissions";
import type { AdminAction, AdminRole } from "@/types/admin";

export type MenuIcon = "mywork" | "dashboard" | "merchants" | "leads" | "support" | "money" | "numbers" | "settings";

/** Work waiting on staff, counted beside a place on the menu. */
export type MenuCount = "leads" | "support" | "payments";

/** The badge beside a place: how many wait, or null when the count could not be read. */
export interface MenuBadge {
  count: number | null;
  label: string;
}

/**
 * One badge from its count's read. A failed count is not 0: the badge says
 * "?" so a queue does not look empty exactly when its read is failing.
 * `counted` follows the number ("3 receipts to check"); `queue` names what
 * could not be read ("Could not check the receipts").
 *
 * With `errorUpdateCount` (how often the read failed), a count that never
 * answered keeps its "?" while it is asked again: TanStack sets such a read
 * back to pending, with no error, for every try, so the badge read 0 for each
 * poll's try (round 25 UX new 1).
 */
export function waitingBadge(
  read: { data: number | undefined; isError: boolean; errorUpdateCount?: number },
  counted: string,
  queue: string,
): MenuBadge {
  const failedBefore = read.data === undefined && (read.errorUpdateCount ?? 0) > 0;
  if (read.isError || failedBefore) return { count: null, label: `Could not check ${queue}` };
  const count = read.data ?? 0;
  return { count, label: `${count} ${counted}` };
}

export interface MenuLink {
  label: string;
  href: string;
  /** The step the page's read needs (lib/admin-permissions); a login without it is not shown the link. */
  needs?: AdminAction;
}

export interface MenuSection {
  label: string;
  /** Where a click on the place goes: its first page. */
  href: string;
  icon: MenuIcon;
  /** The pages under the place; empty when the place is one page. */
  links: MenuLink[];
  count?: MenuCount;
}

export const MENU: readonly MenuSection[] = [
  { label: "Dashboard", href: "/", icon: "dashboard", links: [] },
  {
    label: "Merchants",
    href: "/merchants",
    icon: "merchants",
    links: [
      { label: "All merchants", href: "/merchants" },
      { label: "Trials", href: "/trials" },
      // Round 1 (24 Dec 2026): set a new shop up with the owner on the phone.
      { label: "Set-up calls", href: "/setup", needs: "set_up_shops" },
      { label: "Paying shops", href: "/paying" },
      { label: "Shops at risk", href: "/health" },
      // Fermi B12 item 6: about the fees we are owed, so admins only, as its read (api/delivered-rate-watch).
      { label: "Delivered rate", href: "/delivered-rate", needs: "manage_subscription" },
      // Build plan package 5: every shop's orders and customers in one place. Super admins only.
      { label: "All orders", href: "/all-orders", needs: "view_all_stores" },
      { label: "All customers", href: "/all-customers", needs: "view_all_stores" },
    ],
  },
  {
    label: "Leads",
    href: "/leads",
    icon: "leads",
    count: "leads",
    links: [
      { label: "All leads", href: "/leads" },
      { label: "Lead numbers", href: "/leads/analytics" },
    ],
  },
  { label: "Support", href: "/support", icon: "support", links: [], count: "support" },
  {
    label: "Money",
    href: "/payments",
    icon: "money",
    count: "payments",
    links: [
      { label: "Payments to check", href: "/payments" },
      // api/billing needs adjust_balance: support staff landed on "Your login cannot open the wallets".
      { label: "Wallets", href: "/billing", needs: "adjust_balance" },
      { label: "WhatsApp costs", href: "/whatsapp" },
      // Build plan package 6: what each plan costs and holds. Only Ali changes it.
      { label: "Plans and prices", href: "/plans", needs: "update_settings" },
    ],
  },
  {
    label: "Numbers",
    href: "/revenue",
    icon: "numbers",
    links: [
      { label: "Our fees", href: "/revenue" },
      { label: "Orders by hour", href: "/usage" },
      // Fermi B12 item 5: new shops, trials, first orders, paying and churn by Baghdad week.
      { label: "Weekly numbers", href: "/weekly-numbers" },
      // Build plan package 6: the paying goal, messages to a group of shops, where shops come from.
      { label: "Grow", href: "/grow", needs: "update_settings" },
    ],
  },
];

export const SETTINGS_SECTION: MenuSection = {
  label: "Settings",
  href: "/settings",
  icon: "settings",
  links: [
    { label: "General", href: "/settings" },
    { label: "Team", href: "/team" },
    { label: "Activity log", href: "/activity" },
    // Build plan package 1: is every part of Fermi working, open to all staff.
    { label: "System status", href: "/status" },
    // Build plan package 2: the WhatsApp texts staff send; all staff read them, a super admin edits.
    { label: "WhatsApp texts", href: "/texts" },
    // Build plan base: new screens with sample data before they go live. Super admins only.
    { label: "Previews", href: "/preview", needs: "update_settings" },
  ],
};

/**
 * My work (admin app package 4, idea 10): what is the signed-in person's
 * today. Kept apart from MENU so the places other packages add merge
 * cleanly; `menuFor` puts it first for support staff and after Dashboard for
 * super admins.
 */
export const MY_WORK_SECTION: MenuSection = { label: "My work", href: "/my-work", icon: "mywork", links: [] };

/** The menu's pages in Arabic, for the Arabic pages that name them (System status). The menu itself is English. */
const PAGE_NAMES_AR: Readonly<Record<string, string>> = {
  "/": "الرئيسية",
  "/my-work": "شغلي",
  "/merchants": "المتاجر",
  "/merchants/[id]": "صفحة متجر",
  "/merchants/[id]/import": "استيراد لمتجر",
  "/leads/[id]": "صفحة عميل محتمل",
  "/team/[id]": "صفحة موظف",
  "/trials": "التجارب",
  "/paying": "المتاجر الدافعة",
  "/health": "متاجر بخطر",
  "/delivered-rate": "نسبة التوصيل",
  "/all-orders": "كل الطلبات",
  "/all-customers": "كل الزباين",
  "/leads": "العملاء المحتملين",
  "/leads/analytics": "أرقام العملاء المحتملين",
  "/support": "الدعم",
  "/payments": "الفلوس",
  "/billing": "المحافظ",
  "/whatsapp": "كلفة الواتساب",
  "/plans": "الباقات والأسعار",
  "/revenue": "الأرقام",
  "/usage": "الطلبات حسب الساعة",
  "/weekly-numbers": "أرقام الأسبوع",
  "/grow": "النمو",
  "/settings": "الإعدادات",
  "/team": "الفريق",
  "/activity": "سجل الشغل",
  "/status": "حالة النظام",
  "/texts": "نصوص الواتساب",
  "/preview": "المعاينات",
};

/** A menu page's name in Arabic, or null for a page off the menu. */
export function pageNameAr(page: string): string | null {
  return PAGE_NAMES_AR[page] ?? null;
}

/** The places on the menu, in the order `role` sees them. */
export function menuFor(role: AdminRole | null): readonly MenuSection[] {
  if (role === "support_staff") return [MY_WORK_SECTION, ...MENU];
  const [first, ...rest] = MENU;
  return [first, MY_WORK_SECTION, ...rest];
}

const ALL_SECTIONS: readonly MenuSection[] = [...MENU, MY_WORK_SECTION, SETTINGS_SECTION];

/**
 * The pages under a place that `role` may open. While the role is not known
 * yet every link shows, so a super admin's menu never grows under the
 * pointer; the page itself still says when a login cannot open it.
 */
export function linksFor(section: MenuSection, role: AdminRole | null): MenuLink[] {
  if (role === null) return section.links;
  return section.links.filter((link) => !link.needs || hasPermission(role, link.needs));
}

/** Whether `pathname` is `href` or a page inside it ("/merchants/123" is in "/merchants"). */
function within(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The page link that `pathname` is on: the longest match, so "/leads/analytics"
 * is Lead numbers and not All leads.
 */
export function activeLink(pathname: string): string | null {
  let best: string | null = null;
  for (const section of ALL_SECTIONS) {
    for (const href of [section.href, ...section.links.map((l) => l.href)]) {
      if (within(pathname, href) && (best === null || href.length > best.length)) best = href;
    }
  }
  return best;
}

/** The place on the menu that `pathname` belongs to, or null for a page off the menu. */
export function activeSection(pathname: string): MenuSection | null {
  const link = activeLink(pathname);
  if (link === null) return null;
  return ALL_SECTIONS.find((s) => s.href === link || s.links.some((l) => l.href === link)) ?? null;
}

/**
 * What the top bar and the browser tab call the page at `pathname`: the menu's
 * word for it ("Wallets", "Lead numbers"), the place's own name for its first
 * page ("Merchants", not "All merchants"), or null for a page off the menu.
 */
export function pageTitle(pathname: string): string | null {
  const link = activeLink(pathname);
  const section = activeSection(pathname);
  if (link === null || section === null) return null;
  if (link === section.href) return section.label;
  return section.links.find((l) => l.href === link)?.label ?? section.label;
}

/** Every page on the menu once, with the place it sits under: what the command palette lists. */
export function menuPages(role: AdminRole | null = null): { label: string; href: string; section: MenuSection }[] {
  const seen = new Set<string>();
  const pages: { label: string; href: string; section: MenuSection }[] = [];
  for (const section of ALL_SECTIONS) {
    for (const href of [section.href, ...linksFor(section, role).map((l) => l.href)]) {
      if (seen.has(href)) continue;
      seen.add(href);
      pages.push({ label: pageTitle(href) ?? section.label, href, section });
    }
  }
  return pages;
}
