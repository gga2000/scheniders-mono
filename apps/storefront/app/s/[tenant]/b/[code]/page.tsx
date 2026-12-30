import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { baghdadMidnight, maskIraqiMobileLastTwo, resolveI18n, type LocaleCode } from "@scheniders/shared";
import { BASKET_LINK_DAYS, basketLinkPath, basketMark, basketPicturePath, basketPreview, type CheckedLine } from "@scheniders/shared/basket-link";
import { withRoadNow } from "@scheniders/shared/road-notice";
import { lineQuantityText, qtyLabel } from "@scheniders/shared/sell-unit";
import { governorateDeliveryHours, type PromiseSettings } from "@scheniders/shared/service-promises";
import { cs } from "@scheniders/sections/cart_checkout.strings";
import { resolveTenantWhatsapp, whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { BasketForm } from "@/components/baskets/basket-form";
import { BasketOpened } from "@/components/baskets/basket-opened";
import { BasketNote } from "@/components/baskets/note";
import { BasketPhotos } from "@/components/baskets/photos";
import { Amount, BasketReceipt, OffLine, ReceiptLine, TotalLine } from "@/components/baskets/receipt";
import { S } from "@/components/baskets/strings";
import { StoreFrame } from "@/components/store-frame";
import { agreedDay, basketPhotos, basketProducts, basketRecipient, readBasketLink, type BasketLink } from "@/lib/basket-link";
import { storeCardPicture } from "@/lib/made-share-picture";
import { orderPageGrants } from "@/lib/order-page";
import { listCategories } from "@/lib/queries";
import { QUIET_VIEW_PARAM } from "@/lib/quiet-view";
import { requireStoreTenant, resolveStoreTenant } from "@/lib/route-guards";
import { getStorefrontBase, storeDisplayName } from "@/lib/seo";
import { shareCard, storeDescription, storeTitle } from "@/lib/share-card";
import type { Tenant } from "@/lib/types";

type Props = {
  params: Promise<{ tenant: string; code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's basket, at this minute's prices and stock: never cached or indexed.
export const dynamic = "force-dynamic";

/** The card under the team's message in the chat. Chat apps read it without cookies, so in the store's own language. */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { tenant: tenantParam, code } = await params;
  const tenant = await resolveStoreTenant(tenantParam);
  const link = tenant && (await readBasketLink(tenant.id, code));
  if (!tenant || !link) return {};
  const { baseUrl } = await getStorefrontBase(tenantParam);
  const locale = tenant.store_config_v2?.default_locale ?? "ar";
  const card =
    link.state === "ready"
      ? { ...basketPreview(link.checked, locale), picture: { url: `${baseUrl}${basketPicturePath(code, basketMark(link.checked))}`, type: "image/jpeg" as const } }
      : { title: storeTitle(tenant), line: storeDescription(tenant), picture: await storeCardPicture(tenant, baseUrl) };
  return {
    title: `${resolveI18n(S.ready, locale)} — ${storeDisplayName(tenant)}`,
    description: card.line,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    ...shareCard({ tenant, title: card.title, description: card.line, url: `${baseUrl}${basketLinkPath(code)}`, picture: card.picture }),
  };
}

const HOUR_MS = 3_600_000;

/** When it arrives: on the day the team agreed with this customer, else as the store promises every order. */
function promisesFor(tenant: Tenant, { basket }: BasketLink): PromiseSettings {
  const now = Date.now();
  const day = agreedDay(basket, now);
  if (day) {
    const hours = (baghdadMidnight(day) - now) / HOUR_MS + 12;
    return { delivery_promise: { baghdad_hours: hours, provinces_hours: hours } };
  }
  const { shipping, delivery_promise, road_now } = withRoadNow(tenant.store_config_v2?.commerce, new Date(now)) ?? {};
  return { shipping, delivery_promise, road_now };
}

function BasketLine({ line: { line, state, title, price, quantity }, locale }: { line: CheckedLine; locale: LocaleCode }) {
  const gone = state === "gone";
  return (
    <ReceiptLine locale={locale} value={gone ? null : <Amount of={price * quantity} locale={locale} />}>
      <p className={gone ? "text-bk-ink-faint line-through" : undefined}>
        {[title, line.variant_name].filter(Boolean).join(locale === "en" ? ", " : "، ")}
        {!gone && (quantity > 1 || line.unit) ? <>{" "}<bdi className="whitespace-nowrap tabular-nums">{lineQuantityText({ ...line, quantity }, locale)}</bdi></> : null}
      </p>
      {state === "ready" ? null : (
        <p className="text-[13px] font-bold text-bk-danger">
          {gone ? resolveI18n(S.soldOut, locale) : resolveI18n(S.onlyLeft, locale).replace("{n}", () => qtyLabel({ sell_unit: line.unit, unit_step: line.unit_step }, quantity, locale))}
        </p>
      )}
    </ReceiptLine>
  );
}

export default async function BasketLinkPage({ params, searchParams }: Props) {
  const { tenant: tenantParam, code } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const link = await readBasketLink(tenant.id, code);
  if (!link) notFound();
  const { checked, state } = link;
  const [categories, grants, photos, asked, { baseUrl }] = await Promise.all([
    listCategories(tenant.id),
    orderPageGrants(tenant.id),
    basketPhotos(tenant.id, basketProducts(checked)),
    searchParams,
    getStorefrontBase(tenantParam),
  ]);
  // The team opens what they sent from their own list: that is not the customer looking at it.
  const byTeam = asked[QUIET_VIEW_PARAM] === "1";
  const whatsapp = resolveTenantWhatsapp(tenant);
  const url = `${baseUrl}${basketLinkPath(code)}`;

  const body = (locale: LocaleCode, voice: (line: string) => string) => {
    const say = (key: keyof typeof S) => voice(resolveI18n(S[key], locale));
    // The customer's own message to the shop.
    const chat = (key: keyof typeof S) => whatsappLink(whatsapp, `${resolveI18n(S[key], locale)}\n${url}`);
    if (state === "ordered") {
      return grants.some((grant) => grant.orderId === link.orderId) ? (
        <BasketNote icon="check_circle" title={say("mine")} body={say("mineBody")} locale={locale} voice={voice} link={{ href: "/my-order", label: say("mineAction") }} />
      ) : (
        <BasketNote icon="shopping_basket" title={say("ordered")} body={say("orderedBody")} locale={locale} voice={voice} whatsappHref={chat("sayAbout")} />
      );
    }
    if (state === "ended") {
      return <BasketNote icon="schedule" title={say("ended")} body={say("endedBody").replace("{days}", String(BASKET_LINK_DAYS))} locale={locale} voice={voice} whatsappHref={chat("sayRenew")} />;
    }
    if (state === "gone") return <BasketNote icon="shopping_basket" title={say("gone")} body={say("goneBody")} locale={locale} voice={voice} whatsappHref={chat("sayOther")} />;

    const known = basketRecipient(link.basket);
    const promises = promisesFor(tenant, link);
    const lead = !known.name || !known.phone ? "writeDetails" : known.address ? "allThere" : "writeAddress";
    const products = basketProducts(checked).length;
    return (
      <BasketForm
        tenantId={tenant.id}
        code={code}
        mark={basketMark(checked)}
        url={url}
        locale={locale}
        known={{
          // Whoever holds the link reads this page: no name, no address, and only the number's last two digits.
          name: known.name !== null,
          phone: maskIraqiMobileLastTwo(known.phone),
          address: known.address !== null,
          arrivalHours: known.address && known.governorate ? governorateDeliveryHours(promises, known.governorate) : null,
          governorate: known.governorate,
        }}
        promises={promises}
        receipt={{
          items: checked.lines.filter((l) => l.quantity > 0).map((l) => ({ name: l.title, variant: l.line.variant_name, qty: l.quantity, price: l.price })),
          subtotal: checked.goods - checked.discount - checked.credit,
          delivery_fee: checked.delivery,
          total: checked.total,
        }}
        whatsapp={whatsapp}
      >
        <h1 className="text-balance font-bk-display text-[28px] font-black leading-tight">{say("ready")}</h1>
        <p className="mt-0.5 text-pretty font-bk-body text-[15px] text-bk-ink-soft">{say(lead)}</p>
        <BasketPhotos photos={photos} products={products} locale={locale} />
        <BasketReceipt>
          {checked.lines.map((line, i) => (
            <BasketLine key={i} line={line} locale={locale} />
          ))}
          <OffLine name={say("discount")} of={checked.discount} locale={locale} />
          <OffLine name={cs("credit", locale)} of={checked.credit} locale={locale} />
          <ReceiptLine locale={locale} value={<Amount of={checked.delivery} locale={locale} />}>
            <p>{say("delivery")}</p>
          </ReceiptLine>
          <TotalLine
            locale={locale}
            total={checked.total}
            atDoor={!checked.paid}
            beside={checked.paid ? <span className="rounded-bk-pill bg-bk-success/15 px-2 py-0.5 text-xs">{say("paid")}</span> : null}
          />
        </BasketReceipt>
      </BasketForm>
    );
  };

  return (
    <>
      {!byTeam && (state === "ready" || state === "gone") ? <BasketOpened tenantId={tenant.id} code={code} /> : null}
      <StoreFrame tenant={tenant} categories={categories} quiet>
        {body}
      </StoreFrame>
    </>
  );
}
