"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useCan } from "@/hooks/use-admin-auth";
import { ArrowLeft, Loader2, Package, Phone, Search, Store, Truck, UserRound, X } from "lucide-react";
import { ToneChip, TONE, type Tone } from "@/components/shared/kit";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { orderStatus } from "@/components/merchants/detail/recent-orders-section";
import { useFind } from "@/hooks/use-my-work";
import { countAr, formatCount, formatDayTime, formatIQD, formatWhen, ORDERS_AR } from "@/lib/format";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { FIND_MAX_LENGTH, findHint, itemsLine, type FoundCustomer, type FoundOrder, type FoundShop } from "@/lib/my-work";
import { cityName } from "@/lib/shop-city";
import { storeStatusWord } from "@/lib/trial-checks";
import { statusLabel } from "@/types/admin";
import { cn } from "@/lib/utils";

/*
 * The top search (admin app package 4, idea 23): one box on every page that
 * takes a shop's name or number, an order number, or any 6+ digits of a
 * customer's phone, and answers in three groups: Shops, Orders, Customers.
 * An order opens a read-only order card with its shop's name. Phones come
 * half hidden for support staff (the database hides them, not this box).
 */

const ORDER_TONE: Record<"neutral" | "moving" | "done" | "lost", Tone> = {
  neutral: "grey",
  moving: "amber",
  done: "green",
  lost: "red",
};

const SHOP_DOT: Record<string, string> = {
  active: "bg-emerald-500",
  trial: "bg-indigo-500",
  limited: "bg-amber-500",
  suspended: "bg-red-500",
  cancelled: "bg-gray-400",
};

export function FindAnything({ onOpenCommandPalette }: { onOpenCommandPalette?: () => void }) {
  const router = useRouter();
  const t = useT();
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<FoundOrder | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // Ask 250 ms after the last key, so a typed number is one search, not ten.
  useEffect(() => {
    const id = setTimeout(() => setAsked(text.trim().slice(0, FIND_MAX_LENGTH)), 250);
    return () => clearTimeout(id);
  }, [text]);

  const hint = findHint(asked);
  const fullPhones = useCan()("see_full_phones");
  // 4 or 5 digits still search order and shop numbers; the phone hint shows only when nothing matches.
  const read = useFind(asked, hint !== "too_short");
  const typing = text.trim() !== asked;

  useEffect(() => {
    function outside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, []);

  function go(href: string) {
    setOpen(false);
    setOrder(null);
    setText("");
    router.push(href);
  }

  const result = read.data && read.data.query === asked ? read.data : undefined;
  const nothing = result && result.shops.length + result.orders.length + result.customers.length === 0;
  const busy = typing || (read.isFetching && !result);

  return (
    <div ref={boxRef} className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted" aria-hidden="true" />
      {busy && text.trim().length >= 2 && (
        <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-foreground-muted" aria-label={t("Searching", "دا ندوّر")} />
      )}
      <input
        type="search"
        role="combobox"
        aria-expanded={open && asked.length >= 2}
        aria-controls="find-anything-results"
        aria-label={t("Find a shop, order number or phone", "دوّر متجر، رقم طلب أو تلفون")}
        placeholder={t("Find a shop, order number or phone", "دوّر متجر، رقم طلب أو تلفون")}
        value={text}
        maxLength={FIND_MAX_LENGTH}
        onChange={(e) => {
          setText(e.target.value);
          setOrder(null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        className="h-10 w-full rounded-xl border border-transparent bg-black/5 pl-10 pr-16 text-sm text-foreground transition-colors placeholder:text-foreground-muted focus:border-[var(--primary)] focus:outline-none dark:bg-white/5 [&::-webkit-search-cancel-button]:hidden"
      />
      {text && !busy && (
        <button
          type="button"
          onClick={() => {
            setText("");
            setOrder(null);
          }}
          aria-label={t("Clear the search", "امسح البحث")}
          title={t("Clear", "امسح")}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {!text && onOpenCommandPalette && (
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label={t("Open the command list", "افتح قائمة الصفحات")}
          className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1 text-xs text-foreground/70 transition-colors hover:text-foreground"
        >
          <kbd className="rounded bg-foreground/5 px-1.5 py-0.5 font-mono">⌘K</kbd>
        </button>
      )}

      {open && text.trim().length >= 2 && (
        <div
          id="find-anything-results"
          className="absolute left-1/2 top-full z-50 mt-2 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] shadow-2xl shadow-black/10"
        >
          {order ? (
            <OrderCard order={order} onBack={() => setOrder(null)} onOpenShop={() => go(`/merchants/${order.tenant_id}`)} />
          ) : read.isError && !result && !typing ? (
            <LoadFailedLine className="justify-center px-4 py-4" what={t("the search results", "نتايج البحث")} onRetry={() => void read.refetch()} />
          ) : !result ? (
            <Quiet icon={Search}>{t("Searching shops, orders and phones…", "دا ندوّر بالمتاجر والطلبات والتلفونات…")}</Quiet>
          ) : nothing && hint === "phone_short" ? (
            <Quiet icon={Phone}>{t("Nothing found for", "ماكو شي لـ")} “<bdi>{result.query}</bdi>”. {fullPhones ? t("Type 6 digits or more to find a phone.", "اكتب 6 أرقام أو أكثر حتى تلكى تلفون.") : t("Type the whole phone number to find a customer.", "اكتب رقم التلفون كامل حتى تلكى زبون.")}</Quiet>
          ) : nothing ? (
            <Quiet icon={Search}>
              {t("Nothing found for", "ماكو شي لـ")} “<bdi>{result.query}</bdi>”.{" "}
              {result.phone_search
                ? fullPhones
                  ? t("No order carries this number.", "ماكو طلب بهذا الرقم.")
                  : t("A customer is found by their whole phone number.", "الزبون ينلكى برقم تلفونه كامل.")
                : fullPhones
                  ? t("Try an order number, a shop number or 6+ digits of a phone.", "جرّب رقم طلب، رقم متجر أو 6 أرقام وأكثر من تلفون.")
                  : t("Try an order number, a shop number or a whole phone number.", "جرّب رقم طلب، رقم متجر أو رقم تلفون كامل.")}
            </Quiet>
          ) : (
            <div className="max-h-[min(70vh,620px)] overflow-y-auto py-1" aria-busy={read.isFetching}>
              <StaleLine read={read} what={t("the search results", "نتايج البحث")} kept="list" className="mx-4 my-2" />
              {result.shops.length > 0 && (
                <Group title={t("Shops", "المتاجر")} count={result.shops.length}>
                  {result.shops.map((shop) => (
                    <ShopRow key={shop.id} shop={shop} onPick={() => go(`/merchants/${shop.id}`)} />
                  ))}
                </Group>
              )}
              {result.orders.length > 0 && (
                <Group title={t("Orders", "الطلبات")} count={result.orders.length} more={result.orders_more ? t("Newest 20 shown", "آخر 20 بس") : undefined}>
                  {result.orders.map((o) => (
                    <OrderRow key={o.id} order={o} onPick={() => setOrder(o)} />
                  ))}
                </Group>
              )}
              {result.customers.length > 0 && (
                <Group title={t("Customers", "الزبائن")} count={result.customers.length}>
                  {result.customers.map((c, i) => (
                    <CustomerRow key={`${c.phone}-${i}`} customer={c} />
                  ))}
                </Group>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Quiet({ icon: Icon, children }: { icon: typeof Search; children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 px-5 py-5 text-center text-[13px] text-foreground/70">
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="name-dir">{children}</span>
    </p>
  );
}

function Group({ title, count, more, children }: { title: string; count: number; more?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="py-1">
      <h3 className="flex items-center gap-2 px-4 pb-1 pt-2 text-xs font-semibold text-foreground/70">
        {title}
        <span className="tabular-nums">{count}</span>
        {more && <span className="name-dir ml-auto">{more}</span>}
      </h3>
      <ul>{children}</ul>
    </section>
  );
}

const ROW = "flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:outline-none";

const COURIERS: Record<string, string> = { prime: "Prime", waseet: "Al-Waseet", alwaseet: "Al-Waseet" };

/** The delivery company as people say it ("prime" is stored, "Prime" is read). */
function courierName(courier: string | null): string | null {
  if (!courier) return null;
  return COURIERS[courier.toLowerCase()] ?? courier;
}

/** A shop result's second line: city, owner phone, demo; the address when there is nothing else. */
function shopLine(shop: FoundShop, lang: ConsoleLang): string {
  return [shop.city && cityName(shop.city, lang), shop.phone, shop.is_demo ? (lang === "ar" ? "متجر العرض" : "Demo store") : null].filter(Boolean).join(" · ") || shop.slug || "";
}

function ShopBadge({ name, number }: { name: string; number: number | null }) {
  return (
    <span className="inline-flex max-w-[260px] items-center gap-1.5 rounded-lg bg-foreground/[0.05] px-2 py-0.5 text-[13px] text-foreground/80" title={name}>
      <Store className="h-3.5 w-3.5 shrink-0 text-foreground/70" aria-hidden="true" />
      <span className="name-dir min-w-0 truncate" title={name}>{name}</span>
      {number !== null && <span className="shrink-0 tabular-nums text-foreground/70">#{number}</span>}
    </span>
  );
}

function ShopRow({ shop, onPick }: { shop: FoundShop; onPick: () => void }) {
  const lang = useConsoleLang();
  return (
    <li>
      <button type="button" onClick={onPick} className={ROW}>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONE.blue.soft)} aria-hidden="true">
          <Store className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-semibold text-foreground name-dir" title={shop.name}>{shop.name}</span>
            {shop.number !== null && <span className="shrink-0 text-[13px] tabular-nums text-foreground/70">#{shop.number}</span>}
          </span>
          <span className="block truncate text-[13px] text-foreground/70" title={shopLine(shop, lang)}>
            {shopLine(shop, lang)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-foreground/70">
          <span className={cn("h-2 w-2 rounded-full", SHOP_DOT[shop.status] ?? "bg-gray-400")} aria-hidden="true" />
          {lang === "ar" ? storeStatusWord(shop.status, lang) : statusLabel(shop.status)}
        </span>
      </button>
    </li>
  );
}

function OrderRow({ order, onPick }: { order: FoundOrder; onPick: () => void }) {
  const lang = useConsoleLang();
  const t = useT();
  const status = orderStatus({ status: order.status, is_return: order.is_return ?? false }, lang);
  return (
    <li>
      <button type="button" onClick={onPick} className={ROW}>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONE[ORDER_TONE[status.tone]].soft)} aria-hidden="true">
          <Package className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{order.order_id}</span>
            <span className="truncate text-sm text-foreground/80 name-dir" title={order.customer_name ?? undefined}>{order.customer_name ?? t("No name", "بلا اسم")}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <ShopBadge name={order.shop_name} number={order.shop_number} />
            <span className="truncate text-[13px] tabular-nums text-foreground/70" title={[order.phone, order.city].filter(Boolean).join(" · ")}>
              {[order.phone, order.city].filter(Boolean).join(" · ")}
            </span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <ToneChip tone={ORDER_TONE[status.tone]} className="py-0.5">{status.word}</ToneChip>
          <span className="text-[13px] tabular-nums text-foreground/70">
            {formatIQD(order.price)} · <bdi>{formatWhen(order.created_at, new Date(), lang)}</bdi>
          </span>
        </span>
      </button>
    </li>
  );
}

function CustomerRow({ customer }: { customer: FoundCustomer }) {
  const lang = useConsoleLang();
  const t = useT();
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONE.violet.soft)} aria-hidden="true">
        <UserRound className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-sm font-semibold text-foreground name-dir" title={customer.name ?? undefined}>
            {customer.name ?? t("No name", "بلا اسم")}
          </span>
          <span className="shrink-0 text-[13px] tabular-nums text-foreground/70">{customer.phone}</span>
        </span>
        <span className="mt-1 flex flex-wrap gap-1.5">
          {customer.shop_list.slice(0, 3).map((s) => (
            <ShopBadge key={s.id} name={s.name} number={s.number} />
          ))}
          {customer.shop_list.length > 3 && <span className="text-[13px] text-foreground/70">+{customer.shop_list.length - 3}</span>}
        </span>
      </span>
      <span className="shrink-0 text-right text-[13px] tabular-nums text-foreground/70">
        <span className="block font-semibold text-foreground">{formatIQD(customer.spent)}</span>
        <span className="name-dir">
          {lang === "ar"
            ? `${countAr(customer.orders, ORDERS_AR)} · واصل ${formatCount(customer.delivered)}`
            : `${formatCount(customer.orders)} ${customer.orders === 1 ? "order" : "orders"} · ${formatCount(customer.delivered)} delivered`}
        </span>
      </span>
    </li>
  );
}

/** One order, read only: who, what, where, how much, and which shop. */
function OrderCard({ order, onBack, onOpenShop }: { order: FoundOrder; onBack: () => void; onOpenShop: () => void }) {
  const lang = useConsoleLang();
  const t = useT();
  const status = orderStatus({ status: order.status, is_return: order.is_return ?? false }, lang);
  const tone = ORDER_TONE[status.tone];
  const items = itemsLine(order.items);
  const facts: { icon: typeof Phone; label: string; value: ReactNode }[] = [
    { icon: Phone, label: t("Phone", "التلفون"), value: [order.phone, order.secondary_phone].filter(Boolean).join(" · ") || t("None", "ماكو") },
    { icon: Truck, label: t("Delivery", "التوصيل"), value: [order.city, order.address, courierName(order.courier)].filter(Boolean).join(" · ") || t("Not set", "ما محدد") },
    { icon: Package, label: t("Items", "المنتجات"), value: items || t("No items listed", "ماكو منتجات مكتوبة") },
  ];
  return (
    <article aria-label={`${t("Order", "طلب")} ${order.order_id}`} className="flex">
      <div className={cn("w-2.5 shrink-0", TONE[tone].strip)} aria-hidden="true" />
      <div className="min-w-0 flex-1 p-5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label={t("Back to the results", "ارجع للنتايج")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-foreground/70 hover:bg-foreground/5 hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-[17px] font-bold tabular-nums text-foreground">{t("Order", "طلب")} {order.order_id}</span>
              <ToneChip tone={tone}>{status.word}</ToneChip>
              {order.is_test && <ToneChip tone="grey">{t("Test", "تجربة")}</ToneChip>}
              {order.is_replacement && <ToneChip tone="violet">{t("Replacement", "تبديل")}</ToneChip>}
            </p>
            <p className="mt-1 text-[13px] text-foreground/70">
              {formatDayTime(order.created_at, new Date(), lang)}
              {order.delivered_at && ` · ${t("delivered", "وصل")} ${formatDayTime(order.delivered_at, new Date(), lang)}`}
              {order.cancelled_at && ` · ${t("cancelled", "انلغى")} ${formatDayTime(order.cancelled_at, new Date(), lang)}`}
            </p>
          </div>
          <span className="shrink-0 text-right">
            <span className="block text-[20px] font-bold tabular-nums text-foreground">{formatIQD(order.price)}</span>
            {order.delivery_fee ? <span className="text-[13px] tabular-nums text-foreground/70">{t(`incl. delivery ${formatIQD(order.delivery_fee)}`, `وياها التوصيل ${formatIQD(order.delivery_fee)}`)}</span> : null}
          </span>
        </div>

        {/* Under the title, past the back button. */}
        <div className="pl-11">
          <p className="mt-4 text-[15px] font-semibold text-foreground name-dir">{order.customer_name ?? t("No name", "بلا اسم")}</p>
          <dl className="mt-2 grid gap-2">
            {facts.map((f) => (
              <div key={f.label} className="flex items-start gap-2.5 text-[13px]">
                <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-foreground/70" aria-hidden="true" />
                <dt className="sr-only">{f.label}</dt>
                <dd className="min-w-0 text-foreground/80">{f.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-foreground/[0.04] px-3 py-2.5">
            <ShopBadge name={order.shop_name} number={order.shop_number} />
            {order.is_demo && <ToneChip tone="grey">{t("Demo store", "متجر العرض")}</ToneChip>}
            <button
              type="button"
              onClick={onOpenShop}
              className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1E1E1E] px-3 text-[13px] font-semibold text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E]"
            >
              <Store className="h-4 w-4" aria-hidden="true" />
              {t("Open shop", "افتح المتجر")}
            </button>
          </div>
          <p className="mt-3 text-[13px] text-foreground/70">{t("Read only. The shop changes its orders in its own app.", "للقراءة بس. المتجر يغيّر طلباته من تطبيقه.")}</p>
        </div>
      </div>
    </article>
  );
}
