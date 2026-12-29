import type { ShopperRequest } from "@scheniders/shared/order-page-schemas";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** "Linen dress (M)" */
export const pieceName = (l: { name: string; variant_name: string | null }) => (l.variant_name ? `${l.name} (${l.variant_name})` : l.name);

/** What the shopper asked for, as one sentence the shop can read or send on. */
export function shopperRequestText(request: ShopperRequest, t: Translate, language: string): string {
    switch (request.kind) {
        case "not_home": {
            const d = request.details;
            if (d.choice === "other_person") return t("orders.shopperRequest.text.other_person", { name: d.name, phone: d.phone });
            if (d.choice === "driver_note") return d.note;
            const day = new Intl.DateTimeFormat(language === "ar" ? "ar-u-nu-latn" : "en", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" }).format(
                new Date(`${d.day}T00:00:00Z`),
            );
            return t("orders.shopperRequest.text.other_day", { day });
        }
        case "exchange": {
            const { back, want, reason, note } = request.details;
            const line = t("orders.shopperRequest.text.exchange", { back: pieceName(back), want: pieceName(want), reason: t(`orders.shopperRequest.reason.${reason}`) });
            return note ? `${line} ${note}` : line;
        }
        case "problem": {
            const { problem, note } = request.details;
            const what = t(`orders.shopperRequest.problem.${problem}`);
            return note ? `${what}: ${note}` : what;
        }
        case "cancel":
            return t(`orders.shopperRequest.cancel.${request.details.reason}`);
    }
}
