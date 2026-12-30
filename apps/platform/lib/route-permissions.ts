import { PERMISSIONS, TENANT_ROLES, type PermissionKey, type UserRole } from "@/lib/permissions";

/**
 * Who may open a dashboard route: any of `roles`, or — when `permission` is
 * set — anyone whose effective permissions include it (a role default or a
 * per-user override). The role is the caller's role in the current tenant
 * (see `resolveEffectiveRole`).
 */
export interface RouteRule {
    roles: readonly UserRole[];
    permission?: PermissionKey;
}

const ADMINS: readonly UserRole[] = ["admin", "super_admin"];
const STAFF: readonly UserRole[] = ["admin", "super_admin", "employee"];
const EVERYONE: readonly UserRole[] = ["admin", "super_admin", "employee", "viewer"];

/** Money pages: salaries, expenses and the wallet. (Full-data backups live in Settings, which is admin-only.) */
const FINANCIALS: RouteRule = { roles: ADMINS, permission: PERMISSIONS.VIEW_FINANCIALS };

export const ROUTE_PERMISSIONS: Readonly<Record<string, RouteRule>> = {
    "/admin/data-import": { roles: ADMINS },
    "/settings": { roles: ADMINS },
    "/reports": { roles: ADMINS },
    "/team": { roles: ADMINS },
    "/finances": FINANCIALS,
    "/ads": FINANCIALS,
    // Debts and prices of the shops that buy in dozens. Shown only to a store that sells wholesale (hooks/use-nav-sections.ts).
    "/wholesale": FINANCIALS,
    "/salaries": FINANCIALS,
    "/printing": { roles: STAFF },
    "/prime": { roles: STAFF },
    // The returns page takes parcels in (stock and status): staff only.
    "/returns": { roles: STAFF },
    // The phone scanner the returns desk and the packing station pair with,
    // open to every member as before the returns page existed. An exact rule,
    // so it wins over the "/returns" prefix above.
    "/returns/scan": { roles: EVERYONE },
    // Shops & rules, inside the till section. Staff open it to set their till PIN
    // (owner sections need shops.manage), so it is wider than the till itself.
    // An exact rule, so it wins over the "/till" prefix below.
    "/till/shops": { roles: STAFF },
    "/till": { roles: ADMINS, permission: PERMISSIONS.TILL_SELL },
    "/shipping-export": { roles: STAFF },
    "/products": { roles: EVERYONE },
    "/orders": { roles: EVERYONE },
    // Messages customers in the shop's name: staff only. An exact rule, so it wins over "/customers".
    "/customers/win-back": { roles: STAFF },
    "/customers": { roles: EVERYONE },
    // Members read bookings like orders; RLS holds the writes to orders.create / orders.edit.
    "/bookings": { roles: EVERYONE },
    // Members read offers and their numbers; RLS holds writes to products.edit.
    "/offers": { roles: EVERYONE },
};

/** The rule for `pathname` (exact match, else the route it is nested under), or null when ungated. */
export function getRouteRule(pathname: string): RouteRule | null {
    const exact = ROUTE_PERMISSIONS[pathname];
    if (exact) return exact;
    for (const [route, rule] of Object.entries(ROUTE_PERMISSIONS)) {
        if (pathname.startsWith(`${route}/`)) return rule;
    }
    return null;
}

/** Whether a user with `role` and `permissions` may open `pathname`. No role opens no gated route. */
export function canAccessRoute(
    pathname: string,
    role: string | null | undefined,
    permissions: readonly string[],
): boolean {
    const rule = getRouteRule(pathname);
    if (!rule) return true;
    if (!role) return false;
    if (rule.roles.includes(role as UserRole)) return true;
    return rule.permission !== undefined && permissions.includes(rule.permission);
}

/**
 * Whether `pathname` is closed to some tenant role. Such a page must not be
 * rendered until the user's role is known, or it flashes to people who will be
 * turned away.
 */
export function isRestrictedRoute(pathname: string): boolean {
    const rule = getRouteRule(pathname);
    return rule !== null && !TENANT_ROLES.every((r) => rule.roles.includes(r));
}

/**
 * The navigation links a user may follow: every link whose route
 * `canAccessRoute` opens to them, so a link is never shown for a page that
 * would turn them away. `href` may carry a query string (`/finances?tab=cash`);
 * only its path is checked.
 */
export function filterNavItems<T extends { href: string }>(
    items: readonly T[],
    role: string | null | undefined,
    permissions: readonly string[],
): T[] {
    return items.filter((item) => canAccessRoute(item.href.split("?")[0], role, permissions));
}

/**
 * As `filterNavItems`, per titled section, dropping sections left with no
 * links. A link's own sub-links are filtered the same way, so a sub-link that
 * needs more than its parent (the till's selling screen under Shops & rules)
 * is shown only to those it opens to.
 */
export function filterNavSections<S extends { href: string }, I extends { href: string; subItems?: readonly S[] }>(
    sections: readonly { titleKey: string; items: readonly I[] }[],
    role: string | null | undefined,
    permissions: readonly string[],
): { titleKey: string; items: I[] }[] {
    return sections
        .map((section) => ({
            titleKey: section.titleKey,
            items: filterNavItems(section.items, role, permissions).map((item) =>
                item.subItems ? { ...item, subItems: filterNavItems(item.subItems, role, permissions) } : item,
            ),
        }))
        .filter((section) => section.items.length > 0);
}
