"use client";

import { useMemo, useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import type { CustomerFilters, OrderFilters } from "@/hooks/use-all-stores";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import type {
  CustomerDetail,
  CustomerRow,
  CustomersPage,
  CustomersSummary,
  OrdersStrip,
  StoreShopOption,
  StreamOrder,
} from "@/lib/all-stores";
import { AllCustomersView } from "./all-customers-view";
import { AllOrdersView } from "./all-orders-view";
import { CustomerWindowView } from "./customer-window-view";

/*
 * Invented shops, orders and people for the Previews page (build plan base):
 * the All stores screens drawn by their real views before they touch real
 * shops. Nothing here is real; the phones are made up and already hidden.
 */

const SHOPS: StoreShopOption[] = [
  { id: "5a1c0d2e-0000-4000-8000-000000000001", name: "عطور الرافدين", code: "100231", logo: null, orders: 412 },
  { id: "6b2d1e3f-0000-4000-8000-000000000002", name: "ساعات دجلة", code: "100187", logo: null, orders: 268 },
  { id: "7c3e2f40-0000-4000-8000-000000000003", name: "موبايلات الكرادة", code: "100244", logo: null, orders: 151 },
  { id: "8d4f3051-0000-4000-8000-000000000004", name: "Baby Corner", code: "100260", logo: null, orders: 64 },
];
const shop = (i: number) => {
  const s = SHOPS[i] ?? SHOPS[0];
  return { id: s?.id ?? "", name: s?.name ?? null, code: s?.code ?? null, logo: null };
};

const NOW = new Date("2026-12-16T17:42:00+03:00");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

const PEOPLE = ["زينب علي", "حسين كاظم", "مريم جاسم", "علي حسن", "نور الهدى", "مصطفى عباس", "سارة محمد", "حيدر فاضل", "فاطمة كريم", "عباس جبار", "رقية سلمان", "أحمد ستار"];
const CITIES: Array<[string, string]> = [["الكرادة", "BGD"], ["البصرة", "BAS"], ["النجف", "NJF"], ["كربلاء", "KRB"], ["الحلة", "BBL"], ["المنصور", "BGD"], ["الناصرية", "NAS"], ["الموصل", "MOS"]];
const ITEMS = [["عطر عود ملكي", 34750], ["ساعة كلاسيك", 52000], ["كفر ايفون 15", 9000], ["سماعة لاسلكية", 27500], ["عطر فانيلا", 29750], ["حقيبة أطفال", 18000]] as const;
const STATUSES: Array<[string, string]> = [["new", "new"], ["confirmed", "confirmed"], ["in_transit", "courier"], ["delivered", "delivered"], ["new", "new"], ["rejected", "refused"], ["no_response", "no_answer"], ["delivered", "delivered"], ["in_transit", "courier"], ["cancelled", "cancelled"]];

function sampleOrder(i: number): StreamOrder {
  const [status, group] = STATUSES[i % STATUSES.length] ?? ["new", "new"];
  const [city, gov] = CITIES[i % CITIES.length] ?? ["", "BGD"];
  const first = ITEMS[i % ITEMS.length] ?? ITEMS[0];
  const second = ITEMS[(i + 2) % ITEMS.length] ?? ITEMS[1];
  const two = i % 3 === 0;
  return {
    id: `0000${i}`.slice(-4) + "e0a-0000-4000-8000-000000000000",
    code: `ORD-${4870 - i}`,
    at: ago(2 + i * 7),
    status,
    group,
    name: PEOPLE[i % PEOPLE.length] ?? null,
    phone: `07${70 + (i % 9)}0 ••• ${String(4412 + i * 37).slice(-4)}`,
    second_phone: i % 5 === 1,
    city,
    gov,
    price: first[1] + (two ? second[1] : 0) + 5000,
    is_return: false,
    is_replacement: i === 6,
    source: "storefront",
    items: [
      { name: first[0], qty: 1, image: null, variant: null },
      ...(two ? [{ name: second[0], qty: 2, image: null, variant: null }] : []),
    ],
    item_lines: two ? 2 : 1,
    shop: shop(i % 4),
    person: `9${i}aa0000-0000-4000-8000-000000000000`.slice(0, 36),
  };
}

const ORDERS: StreamOrder[] = Array.from({ length: 10 }, (_, i) => sampleOrder(i));

const STRIP: OrdersStrip = {
  today: {
    orders: 184,
    value: 6_412_500,
    last_week_same_time: 157,
    shops: 9,
    hours: [3, 1, 0, 0, 1, 2, 4, 7, 9, 12, 14, 16, 15, 13, 12, 14, 17, 21, 5, 0, 0, 0, 0, 0],
    hour_now: 18,
  },
  shops_total: 12,
  delivered_30d: { delivered: 2_310, ended: 2_694 },
  range: {
    orders: 184,
    value: 6_412_500,
    shops: 9,
    groups: { new: 41, confirmed: 38, courier: 52, delivered: 27, refused: 6, cancelled: 9, no_answer: 11, on_hold: 0, refunded: 0, returns: 3, all: 187 },
    top_shops: SHOPS.map((s, i) => ({ id: s.id, name: s.name, code: s.code, logo: null, orders: [71, 48, 33, 14][i] ?? 0, value: [2_450_000, 2_100_000, 1_200_000, 300_000][i] ?? 0 })),
    governorates: [
      { code: "BGD", orders: 69 }, { code: "BAS", orders: 24 }, { code: "NJF", orders: 15 }, { code: "KRB", orders: 13 },
      { code: "BBL", orders: 11 }, { code: "MOS", orders: 10 }, { code: "NAS", orders: 9 }, { code: "ARB", orders: 8 },
      { code: "ANB", orders: 6 }, { code: "DWN", orders: 5 }, { code: "KOT", orders: 4 }, { code: "AMA", orders: 3 },
      { code: "SAH", orders: 3 }, { code: "DYL", orders: 2 }, { code: "SMH", orders: 1 },
    ],
  },
  refreshed_at: ago(4),
};

const SUMMARY: CustomersSummary = {
  people: 18_420,
  many_shops: 611,
  buyers: 12_904,
  repeat: 2_877,
  spent: 498_350_000,
  usual_order: 36_750,
  refuse_often: 143,
  new_week: 1_092,
  top_line: 140_000,
  governorates: [{ code: "BGD", people: 7_210 }, { code: "BAS", people: 2_340 }, { code: "NJF", people: 1_120 }],
  refreshed_at: ago(4),
};

function sampleRow(i: number): CustomerRow {
  const [city, gov] = CITIES[i % CITIES.length] ?? ["", "BGD"];
  const shops = i % 4 === 0 ? 3 : i % 3 === 0 ? 2 : 1;
  const orders = 14 - i;
  const delivered = Math.max(0, orders - (i % 3) - 1);
  const refused = i % 5 === 2 ? 3 : i % 3;
  const spent = delivered * (31_000 + i * 900);
  const part = (k: number) => [0.6, 0.3, 0.1][k] ?? 0;
  const list = Array.from({ length: shops }, (_, k) => ({ ...shop((i + k) % 4), spent: Math.round(spent * part(k)), orders: Math.max(1, Math.round(orders * part(k))) }));
  return {
    key: `${i}bb00000-0000-4000-8000-000000000000`.slice(0, 36),
    name: PEOPLE[i % PEOPLE.length] ?? null,
    phone: `07${70 + (i % 9)}0 ••• ${String(1203 + i * 53).slice(-4)}`,
    phones: i % 4 === 1 ? 2 : 1,
    city,
    gov,
    first_at: ago(60 * 24 * (200 - i * 9)),
    last_at: ago(60 * (3 + i * 11)),
    orders,
    delivered,
    refused,
    open: i % 2,
    spent,
    shops,
    top: i < 3,
    shop_list: list,
  };
}

const PAGE: CustomersPage = { total: 18_420, rows: Array.from({ length: 10 }, (_, i) => sampleRow(i)) };

const PERSON: CustomerDetail = (() => {
  const timeline = [
    ["delivered", "delivered", 0], ["delivered", "delivered", 1], ["rejected", "refused", 0], ["delivered", "delivered", 2],
    ["delivered", "delivered", 0], ["cancelled", "cancelled", 1], ["delivered", "delivered", 0], ["delivered", "delivered", 1],
    ["no_response", "no_answer", 2], ["delivered", "delivered", 0], ["in_transit", "courier", 0], ["new", "new", 1],
  ] as const;
  const order_list = timeline
    .map(([status, group, s], i) => ({
      id: `${i}cc00000-0000-4000-8000-000000000000`.slice(0, 36),
      code: `ORD-${3100 + i * 41}`,
      at: ago(60 * 24 * (300 - i * 25)),
      status,
      group,
      price: [34_750, 52_000, 29_750, 27_500][i % 4] ?? 30_000,
      is_return: false,
      city: "الكرادة",
      items: [{ name: ITEMS[i % ITEMS.length]?.[0] ?? null, qty: 1, image: null, variant: null }],
      shop: shop(s),
    }))
    .reverse();
  return {
    key: "0bb00000-0000-4000-8000-000000000000",
    name: "زينب علي",
    city: "الكرادة",
    gov: "BGD",
    first_at: ago(60 * 24 * 300),
    last_at: ago(60 * 24 * 25),
    orders: 12,
    delivered: 7,
    refused: 1,
    open: 2,
    spent: 248_250,
    shops: 3,
    usual_order: 34_750,
    names: ["زينب علي", "ام حسين", "زينب"],
    phones: [
      { id: "0bb00000-0000-4000-8000-000000000000", masked: "0770 ••• 4412", main: true, how: "main", link: null },
      { id: "1bb00000-0000-4000-8000-000000000001", masked: "0781 ••• 0935", main: false, how: "order", link: null },
      { id: "2bb00000-0000-4000-8000-000000000002", masked: "0750 ••• 2208", main: false, how: "link", link: { id: "3dd00000-0000-4000-8000-000000000000", at: ago(60 * 24 * 3), by: "Ali" } },
    ],
    shop_list: [
      { ...shop(0), spent: 139_000, orders: 6, delivered: 4, refused: 0, first_at: ago(60 * 24 * 300), last_at: ago(60 * 24 * 25) },
      { ...shop(1), spent: 79_500, orders: 4, delivered: 2, refused: 0, first_at: ago(60 * 24 * 270), last_at: ago(60 * 24 * 50) },
      { ...shop(2), spent: 29_750, orders: 2, delivered: 1, refused: 1, first_at: ago(60 * 24 * 250), last_at: ago(60 * 24 * 100) },
    ],
    order_list,
    refreshed_at: ago(4),
  };
})();

function useSampleLang() {
  const [lang, setLang] = useMerchantsLang();
  return { lang, langSwitch: <MerchantsLangSwitch lang={lang} onChange={setLang} /> };
}

/** All orders with invented shops: filters move, nothing is asked of the server. */
export function AllOrdersSample() {
  const { lang, langSwitch } = useSampleLang();
  const [filters, setFilters] = useState<OrderFilters>({ shop: null, gov: null, group: null, q: "", range: "today" });
  const orders = useMemo(
    () => ORDERS.filter((o) => (!filters.group || o.group === filters.group) && (!filters.shop || o.shop.id === filters.shop) && (!filters.gov || o.gov === filters.gov)),
    [filters],
  );
  const [fresh, setFresh] = useState(3);
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <AllOrdersView
          filters={filters}
          onFilters={setFilters}
          strip={STRIP}
          stripError={null}
          onRetryStrip={() => undefined}
          shops={SHOPS}
          orders={orders}
          ordersError={null}
          onRetryOrders={() => undefined}
          fresh={fresh}
          gap={false}
          onShowFresh={() => setFresh(0)}
          arrived={new Set()}
          hasMore
          olderLoading={false}
          olderFailed={false}
          onLoadOlder={() => undefined}
          revealed={{}}
          revealing={null}
          onReveal={() => undefined}
          onOpenPerson={() => undefined}
          now={NOW}
          langSwitch={langSwitch}
        />
      </div>
    </ConsoleLangProvider>
  );
}

/** All customers with invented people. */
export function AllCustomersSample() {
  const { lang, langSwitch } = useSampleLang();
  const [filters, setFilters] = useState<CustomerFilters>({ q: "", gov: null, shop: null, segment: null, sort: "spent", dir: "desc" });
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <AllCustomersView
          filters={filters}
          onFilters={setFilters}
          offset={0}
          onOffset={() => undefined}
          summary={SUMMARY}
          summaryError={null}
          onRetrySummary={() => undefined}
          shops={SHOPS}
          page={PAGE}
          pageError={null}
          onRetryPage={() => undefined}
          pageLoading={false}
          onOpen={() => undefined}
          now={NOW}
          langSwitch={langSwitch}
        />
      </div>
    </ConsoleLangProvider>
  );
}

/** One invented person's window, drawn in place of the pop-up. */
export function CustomerWindowSample() {
  const { lang, langSwitch } = useSampleLang();
  const [query, setQuery] = useState("");
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang} className="space-y-3">
        <div className="flex justify-end">{langSwitch}</div>
        <div className="h-[860px] overflow-hidden rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.25)]">
          <CustomerWindowView
            person={PERSON}
            now={NOW}
            revealed={null}
            revealing={false}
            revealError={null}
            onReveal={() => undefined}
            undoing={null}
            undoError={null}
            onUndo={() => undefined}
            picker={{
              query,
              onQuery: setQuery,
              results: query.trim().length >= 2 ? PAGE.rows.slice(3, 6) : null,
              searching: false,
              onJoin: () => undefined,
              joining: false,
              error: null,
            }}
            onClose={() => undefined}
          />
        </div>
      </div>
    </ConsoleLangProvider>
  );
}
