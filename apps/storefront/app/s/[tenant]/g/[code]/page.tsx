import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { resolveGovernorate, resolveI18n, type LocaleCode } from "@scheniders/shared";
import { GROUP_BASKET_DAYS, GROUP_BASKET_PEOPLE, groupBasketPath, groupPicturePath, groupPreview, groupTitle } from "@scheniders/shared/group-basket";
import { toSectionTenant } from "@scheniders/sections";
import { gs } from "@scheniders/sections/group-basket/strings";
import { SOFT_QUIET } from "@scheniders/sections/helpers/soft-commerce";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { cn } from "@scheniders/sections/helpers/utils";
import { resolveTenantWhatsapp, whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { BASKET_BODY, BASKET_PAGE } from "@/components/baskets/basket-page";
import { BillLines, BillTotal, type Bill } from "@/components/baskets/bill";
import { GroupHead } from "@/components/baskets/group-head";
import { GroupInside } from "@/components/baskets/group-inside";
import { GroupJoin } from "@/components/baskets/group-join";
import { GroupKeeper } from "@/components/baskets/group-keeper";
import { SeeStore } from "@/components/baskets/group-links";
import { GroupPeople } from "@/components/baskets/group-people";
import { groupPeople, gw } from "@/components/baskets/group-strings";
import { BasketNote } from "@/components/baskets/note";
import { BasketReceipt } from "@/components/baskets/receipt";
import { S } from "@/components/baskets/strings";
import { StoreFrame } from "@/components/store-frame";
import { groupMember, memberBasket, readGroupBasket, viewGroupBasket } from "@/lib/group-basket";
import { storeCardPicture } from "@/lib/made-share-picture";
import { orderPageGrants } from "@/lib/order-page";
import { listCategories } from "@/lib/queries";
import { requireStoreTenant, resolveStoreTenant } from "@/lib/route-guards";
import { getStorefrontBase, storeDisplayName } from "@/lib/seo";
import { shareCard, storeDescription, storeTitle } from "@/lib/share-card";

type Props = { params: Promise<{ tenant: string; code: string }> };

// Whoever opens it sees their own place in it, at this minute's prices and stock: never cached or indexed.
export const dynamic = "force-dynamic";

/** The card under the message in the chat. Chat apps read it without cookies, so in the store's own language. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant: tenantParam, code } = await params;
  const tenant = await resolveStoreTenant(tenantParam);
  const basket = tenant && (await readGroupBasket(tenant.id, code));
  if (!tenant || !basket) return {};
  const { baseUrl } = await getStorefrontBase(tenantParam);
  const locale = tenant.store_config_v2?.default_locale ?? "ar";
  const card =
    basket.state === "open"
      ? {
          ...groupPreview(basket.owner, storeDisplayName(tenant), locale),
          picture: { url: `${baseUrl}${groupPicturePath(code, String(basket.version))}`, type: "image/jpeg" as const },
        }
      : { title: storeTitle(tenant), line: storeDescription(tenant), picture: await storeCardPicture(tenant, baseUrl) };
  return {
    title: `${groupTitle(basket.owner, locale)} — ${storeDisplayName(tenant)}`,
    description: card.line,
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    ...shareCard({ tenant, title: card.title, description: card.line, url: `${baseUrl}${groupBasketPath(code)}`, picture: card.picture }),
  };
}

export default async function GroupBasketPage({ params }: Props) {
  const { tenant: tenantParam, code } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const basket = await readGroupBasket(tenant.id, code);
  if (!basket) notFound();
  const [view, served, categories, grants, { baseUrl }, jar] = await Promise.all([
    groupMember(tenant.id).then((member) => viewGroupBasket(tenant, basket, member)),
    memberBasket(tenant.id),
    listCategories(tenant.id),
    orderPageGrants(tenant.id),
    getStorefrontBase(tenantParam),
    cookies(),
  ]);
  const whatsapp = resolveTenantWhatsapp(tenant);
  const url = `${baseUrl}${groupBasketPath(code)}`;
  const names = basket.people.map((person) => person.name);
  const me = view.people.findIndex((person) => person.me);

  const body = (locale: LocaleCode, voice: (line: string) => string) => {
    const say = (key: keyof typeof S) => voice(resolveI18n(S[key], locale));
    const title = groupTitle(basket.owner, locale);
    const people = groupPeople(names.length, locale);

    if (basket.state === "ended") {
      return me < 0 ? (
        <BasketNote icon="schedule" title={gs("over", locale, { basket: title })} body={gw("endedBody", locale, voice, { days: String(GROUP_BASKET_DAYS) })} locale={locale} voice={voice} />
      ) : (
        <BasketNote icon="schedule" title={gs("over", locale, { basket: title })} body={voice(gs("overBody", locale))} locale={locale} voice={voice} link={{ href: "/cart", label: gw("cart", locale, voice) }} />
      );
    }

    if (basket.state === "ordered") {
      const went = gs("went", locale, { basket: title });
      const { order } = view;
      if (!order) {
        // The shop deleted the order since.
        return <BasketNote icon="shopping_basket" title={went} body={say("orderedBody")} locale={locale} voice={voice} whatsappHref={whatsappLink(whatsapp, `${resolveI18n(S.sayAbout, locale)}\n${url}`)} />;
      }
      const mine = grants.some((grant) => grant.orderId === basket.orderId);
      // What came off the order, the payer's credit in it.
      const bill: Bill = { off: order.discount, credit: 0, delivery: { known: true, fee_iqd: order.deliveryFee }, total: order.total };
      return (
        <div className={BASKET_PAGE}>
          <div className={BASKET_BODY}>
            <GroupHead title={went} names={names} line={mine || !order.by ? gw("oneDelivery", locale, voice, { people }) : gw("inName", locale, voice, { people, name: order.by })} locale={locale} />
            <GroupPeople people={view.people} changing={false} locale={locale} voice={voice} />
            <div className="mt-3">
              <BasketReceipt>
                <BillLines bill={bill} delivery={gw("delivery", locale, voice)} locale={locale} />
                <BillTotal bill={bill} atDoor={mine} locale={locale} />
              </BasketReceipt>
            </div>
            {mine ? <StoreLink href="/my-order" className={cn(SOFT_QUIET, "mt-3")}>{say("mineAction")}</StoreLink> : <SeeStore locale={locale} />}
          </div>
        </div>
      );
    }

    const pieces = <GroupPeople people={view.people} changing locale={locale} voice={voice} />;
    if (me < 0) {
      const inside = served?.state === "open" ? groupTitle(served.group.owner, locale) : null;
      return (
        <GroupJoin tenantId={tenant.id} code={code} title={title} names={names} inside={inside} locale={locale}>
          {pieces}
        </GroupJoin>
      );
    }
    const alone = names.length === 1;
    return (
      <GroupInside
        tenant={toSectionTenant(tenant, tenant.store_config_v2?.brand_kit?.identity)}
        code={code}
        mark={view.mark}
        url={url}
        name={names[me]}
        role={alone ? "alone" : me === 0 ? "host" : "member"}
        full={names.length >= GROUP_BASKET_PEOPLE}
        items={view.items}
        governorate={resolveGovernorate(jar.get("sb_gov")?.value ?? "")?.code ?? null}
        whatsapp={whatsapp}
        locale={locale}
      >
        <GroupHead title={title} names={names} line={alone ? gw("alone", locale, voice) : gw("together", locale, voice, { people })} locale={locale} />
        {pieces}
      </GroupInside>
    );
  };

  return (
    <>
      <GroupKeeper tenantId={tenant.id} code={code} version={basket.version} state={basket.state} served={served} />
      <StoreFrame tenant={tenant} categories={categories} quiet>
        {body}
      </StoreFrame>
    </>
  );
}
