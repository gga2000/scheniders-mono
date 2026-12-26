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
import type { ConsoleLang } from "./console-lang";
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
 * poll's try (round 25 UX new 1). `lang` is the language `counted` and
 * `queue` are written in.
 */
export function waitingBadge(
  read: { data: number | undefined; isError: boolean; errorUpdateCount?: number },
  counted: string,
  queue: string,
  lang: ConsoleLang = "en",
): MenuBadge {
  const failedBefore = read.data === undefined && (read.errorUpdateCount ?? 0) > 0;
  if (read.isError || failedBefore) return { count: null, label: lang === "ar" ? `ما كدرنا نشوف ${queue}` : `Could not check ${queue}` };
  const count = read.data ?? 0;
  return { count, label: `${count} ${counted}` };
}

export interface MenuLink {
  label: string;
  /** The page's name in Arabic: the word its own Arabic title uses. */
  labelAr: string;
  href: string;
  /** The step the page's read needs (lib/admin-permissions); a login without it is not shown the link. */
  needs?: AdminAction;
}

export interface MenuSection {
  label: string;
  labelAr: string;
  /** Where a click on the place goes: its first page. */
  href: string;
  icon: MenuIcon;
  /** The pages under the place; empty when the place is one page. */
  links: MenuLink[];
  count?: MenuCount;
}

export const MENU: readonly MenuSection[] = [
  { label: "Dashboard", labelAr: "الرئيسية", href: "/", icon: "dashboard", links: [] },
  {
    label: "Merchants",
    labelAr: "المتاجر",
    href: "/merchants",
    icon: "merchants",
    links: [
      { label: "All merchants", labelAr: "كل المتاجر", href: "/merchants" },
      { label: "Trials", labelAr: "التجارب", href: "/trials" },
      // Round 1 (24 Dec 2026): set a new shop up with the owner on the phone.
      { label: "Set-up calls", labelAr: "اتصالات التجهيز", href: "/setup", needs: "set_up_shops" },
      { label: "Paying shops", labelAr: "المتاجر الدافعة", href: "/paying" },
      { label: "Shops at risk", labelAr: "متاجر بخطر", href: "/health" },
      // Fermi B12 item 6: about the fees we are owed, so admins only, as its read (api/delivered-rate-watch).
      { label: "Delivered rate", labelAr: "نسبة التوصيل", href: "/delivered-rate", needs: "manage_subscription" },
      // Build plan package 5: every shop's orders and customers in one place. Super admins only.
      { label: "All orders", labelAr: "كل الطلبات", href: "/all-orders", needs: "view_all_stores" },
      { label: "All customers", labelAr: "كل الزبائن", href: "/all-customers", needs: "view_all_stores" },
    ],
  },
  {
    label: "Leads",
    labelAr: "العملاء المحتملين",
    href: "/leads",
    icon: "leads",
    count: "leads",
    links: [
      { label: "All leads", labelAr: "كل العملاء المحتملين", href: "/leads" },
      { label: "Lead numbers", labelAr: "أرقام العملاء المحتملين", href: "/leads/analytics" },
    ],
  },
  { label: "Support", labelAr: "الدعم", href: "/support", icon: "support", links: [], count: "support" },
  {
    label: "Money",
    labelAr: "الفلوس",
    href: "/payments",
    icon: "money",
    count: "payments",
    links: [
      { label: "Payments to check", labelAr: "الدفعات", href: "/payments" },
      // api/billing needs adjust_balance: support staff landed on "Your login cannot open the wallets".
      { label: "Wallets", labelAr: "المحافظ", href: "/billing", needs: "adjust_balance" },
      { label: "WhatsApp costs", labelAr: "كلفة الواتساب", href: "/whatsapp" },
      // Build plan package 6: what each plan costs and holds. Only Ali changes it.
      { label: "Plans and prices", labelAr: "الباقات والأسعار", href: "/plans", needs: "update_settings" },
    ],
  },
  {
    label: "Numbers",
    labelAr: "الأرقام",
    href: "/revenue",
    icon: "numbers",
    links: [
      { label: "Our fees", labelAr: "أجورنا", href: "/revenue" },
      { label: "Orders by hour", labelAr: "الطلبات حسب الساعة", href: "/usage" },
      // Fermi B12 item 5: new shops, trials, first orders, paying and churn by Baghdad week.
      { label: "Weekly numbers", labelAr: "أرقام الأسبوع", href: "/weekly-numbers" },
      // Build plan package 6: the paying goal, messages to a group of shops, where shops come from.
      { label: "Grow", labelAr: "النمو", href: "/grow", needs: "update_settings" },
    ],
  },
];

export const SETTINGS_SECTION: MenuSection = {
  label: "Settings",
  labelAr: "الإعدادات",
  href: "/settings",
  icon: "settings",
  links: [
    { label: "General", labelAr: "عام", href: "/settings" },
    { label: "Team", labelAr: "الفريق", href: "/team" },
    { label: "Activity log", labelAr: "سجل الشغل", href: "/activity" },
    // Build plan package 1: is every part of Fermi working, open to all staff.
    { label: "System status", labelAr: "حالة النظام", href: "/status" },
    // Build plan package 2: the WhatsApp texts staff send; all staff read them, a super admin edits.
    { label: "WhatsApp texts", labelAr: "نصوص الواتساب", href: "/texts" },
    // Build plan base: new screens with sample data before they go live. Super admins only.
    { label: "Previews", labelAr: "المعاينات", href: "/preview", needs: "update_settings" },
  ],
};

/**
 * My work (admin app package 4, idea 10): what is the signed-in person's
 * today. Kept apart from MENU so the places other packages add merge
 * cleanly; `menuFor` puts it first for support staff and after Dashboard for
 * super admins.
 */
export const MY_WORK_SECTION: MenuSection = { label: "My work", labelAr: "شغلي", href: "/my-work", icon: "mywork", links: [] };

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

/** A place's or a page's name in the frame's language. */
export function menuLabel(item: Pick<MenuLink, "label" | "labelAr">, lang: ConsoleLang): string {
  return lang === "ar" ? item.labelAr : item.label;
}

/**
 * The one place whose first page has a name of its own in Arabic: under
 * «الفلوس» the page itself is titled «الدفعات», as its heading says.
 */
const FIRST_PAGE_AR: Readonly<Record<string, string>> = { "/payments": "الدفعات" };

/**
 * What the top bar and the browser tab call the page at `pathname`: the menu's
 * word for it ("Wallets", "Lead numbers"), the place's own name for its first
 * page ("Merchants", not "All merchants"), or null for a page off the menu.
 */
export function pageTitle(pathname: string, lang: ConsoleLang = "en"): string | null {
  const link = activeLink(pathname);
  const section = activeSection(pathname);
  if (link === null || section === null) return null;
  if (link === section.href) return (lang === "ar" ? FIRST_PAGE_AR[link] : undefined) ?? menuLabel(section, lang);
  return menuLabel(section.links.find((l) => l.href === link) ?? section, lang);
}

/** The pages of one shop, one lead and one person, which are not on the menu, for System status. */
const ONE_PAGE_AR: Readonly<Record<string, string>> = {
  "/merchants/[id]": "صفحة متجر",
  "/merchants/[id]/import": "استيراد لمتجر",
  "/leads/[id]": "صفحة عميل محتمل",
  "/team/[id]": "صفحة موظف",
};

/** A page's name in Arabic by its address, or null for a page off the menu. */
export function pageNameAr(page: string): string | null {
  return ONE_PAGE_AR[page] ?? pageTitle(page, "ar");
}

/** Every page on the menu once, with the place it sits under: what the command palette lists. */
export function menuPages(role: AdminRole | null = null): { label: string; labelAr: string; href: string; section: MenuSection }[] {
  const seen = new Set<string>();
  const pages: { label: string; labelAr: string; href: string; section: MenuSection }[] = [];
  for (const section of ALL_SECTIONS) {
    for (const href of [section.href, ...linksFor(section, role).map((l) => l.href)]) {
      if (seen.has(href)) continue;
      seen.add(href);
      pages.push({ label: pageTitle(href) ?? section.label, labelAr: pageTitle(href, "ar") ?? section.labelAr, href, section });
    }
  }
  return pages;
}
