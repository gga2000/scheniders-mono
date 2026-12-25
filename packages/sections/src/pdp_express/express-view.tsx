"use client";

// =====================================================================
// pdp_direct_order — express layout
// =====================================================================
// The compact first-screen funnel: hero stage → identity label → price
// plate → offer clock → progressive form → quantity/payment line → total
// + CTA. Opt-in via `layout: "express"`; it renders from the same model
// as classic (one submit path, one validation, one pixel flow) and only
// changes the markup.
// =====================================================================

import { useCallback, useState } from "react";
import { cn, resolveI18n, qtyLabel, perStepLabel } from "@scheniders/shared";
import { ChapterHeading } from "../helpers/chapter-heading";
import { PagePartsBlock, partsAt, withPartsAround } from "../helpers/page-parts-block";
import { EARLY_FORM } from "../helpers/early-form";
import { EXPRESS_VARIANTS_ID, useFormWatched } from "../helpers/express-order-store";
import { formatPrice } from "../helpers/format";
import { MaterialIcon } from "../helpers/primitives";
import { LG_CONTENT_BOX } from "../helpers/utils";
import { stockLeftFor, variantPickerAnchor } from "../helpers/variant-store";
import { DEFAULT_DECK_ROTATE_MS } from "../pdp_constants";
import { DIRECT_ORDER_FORM_ID } from "../pdp_direct_order.client";
import { CheckoutRow } from "./checkout-row";
import { DealPoster, dealEndMs } from "./deal-poster";
import { DescriptionBlock } from "./description-block";
import { ExpressForm } from "./express-form";
import { ExpressMotion } from "./express-motion";
import { EXPRESS_GUTTER } from "./gutter";
import { HeroStage } from "./hero-stage";
import { IdentityLabel, displayNameOf } from "./identity-label";
import type { ExpressModel } from "./model";
import { OfferCards } from "./offer-cards.client";
import { OfferClock } from "./offer-clock";
import { OrderLine } from "./order-line";
import { phoneDigits, phoneIssue } from "./phone";
import { OrdersProof } from "./orders-proof";
import { PricePlate } from "./price-plate";
import { ScrollHint } from "./scroll-hint";
import { buildScentCard } from "./scent-card";
import { ScentCardBlock } from "./scent-card-block";
import { buildScentJourney } from "./scent-journey";
import { ScentJourneyBlock } from "./scent-journey-block";
import { NoteRow } from "./note-row";
import { readsRtl, xs } from "./text";
import { expressWhatsappHref } from "./whatsapp-href";

export function PdpExpress({ model: m }: { model: ExpressModel }) {
  const { props, product, locale } = m;
  const [landmark, setLandmark] = useState("");
  // The option pills carry the id a form-aware bar focuses only while one
  // watches, so server markup (and every page without that bar) is as before.
  const variantsWatched = useFormWatched(product.id);
  const showGallery = props.show_gallery !== false;
  const clock = props.offer_clock;
  // deal_spotlight: the dated deal poster takes the plate's and the clock's
  // slots while the product is on sale and the end is a real date; when its
  // clock reaches zero the page shows today's plate again.
  const deal = props.deal_spotlight;
  const dealEnd = dealEndMs(deal?.ends_at);
  const [dealOver, setDealOver] = useState(false);
  const endDeal = useCallback(() => setDealOver(true), []);
  const dealOn =
    deal !== undefined &&
    dealEnd !== null &&
    !dealOver &&
    m.onSale &&
    m.compareAt !== null &&
    m.discountPct !== null;
  // Express owns the landmark, so it builds the WhatsApp link: the message
  // carries the same "<address> - <landmark>" the order posts.
  const waHref = expressWhatsappHref(m, landmark);
  // The unconfirmed-submit fallback carries the landmark too, so WhatsApp
  // gets the same address the order would have posted.
  const waFallbackHref = expressWhatsappHref({ ...m, waHref: m.waFallbackHref }, landmark);
  // On in express unless the merchant turns it off; pointless without a
  // form to scroll to (sold out).
  const showScrollHint = props.show_scroll_hint !== false && !m.oos;
  // scent_layout "card" (F07): one «بصمة العطر» card replaces «عن العطر»,
  // «رحلة العطر» and the note cards. Null (nothing drawn) when the product
  // has no tiers, facts, lead or story.
  const cardConfig = props.scent_layout === "card" ? props.scent_card : undefined;
  const scentCard = cardConfig
    ? buildScentCard({
        product,
        config: cardConfig,
        locale,
        description: props.show_description ? (product.description ?? null) : null,
      })
    : null;
  // Opt-in: the product's own attributes as the «رحلة العطر» block; null
  // (no block) when the product carries none of the configured keys.
  const journey =
    !cardConfig && props.scent_journey
      ? buildScentJourney(product.attributes, props.scent_journey, locale)
      : null;
  // heading_style "chapter": the lower blocks' headings at the chapter step.
  const chapter = props.heading_style === "chapter";
  const rtl = readsRtl(locale);

  return (
    <section className="pb-bk-md" data-pdp-layout="express">
      <ExpressMotion />
      {/* Computer screens (lg): photos and the buying column side by side,
          the photos staying in view while the column scrolls. Below lg this
          wrapper adds nothing, so the phone page is unchanged. */}
      <div
        data-pdp-wide
        className={cn(
          // The columns keep to the header's content box. A floating
          // (overlay) store header takes no space, so the columns start
          // under it instead of beneath the photo's top edge.
          LG_CONTENT_BOX,
          "lg:pt-bk-md lg:[body:has(header.absolute)_&]:pt-24",
          showGallery &&
            "lg:grid lg:items-start lg:gap-x-14",
          // The photos sit on the reading side's start: the right in Arabic.
          showGallery &&
            (rtl
              ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
              : "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"),
        )}
      >
      {showGallery && (
        <div className={cn("lg:sticky lg:top-24", rtl && "lg:col-start-2 lg:row-start-1")}>
          <HeroStage
            images={m.galleryImages}
            product={product}
            alt={displayNameOf(product)}
            locale={locale}
            intervalMs={props.deck_rotate_ms ?? DEFAULT_DECK_ROTATE_MS}
          />
        </div>
      )}

      <div className={`mx-auto max-w-2xl space-y-bk-sm ${EXPRESS_GUTTER.pad} pt-bk-sm lg:px-0 ${showGallery ? `lg:max-w-none lg:pt-0${rtl ? " lg:col-start-1 lg:row-start-1" : ""}` : ""}`}>
        <IdentityLabel
          product={product}
          locale={locale}
          reviewCount={m.reviewCount}
          avgRating={m.avgRating}
          showRating={
            props.identity_rating === "summary_link" || !!resolveI18n(props.rating_chip_i18n, locale)
          }
          ratingLink={props.identity_rating === "summary_link"}
          tagline={resolveI18n(props.tagline_i18n, locale)}
        />

        {props.show_price_row && (
          <div className="space-y-2">
            {/* The poster and the plate share one slot (and the clock keeps
                its own), so every config without a deal keeps the same tree. */}
            {dealOn && deal && dealEnd !== null && m.compareAt !== null && m.discountPct !== null ? (
              <DealPoster
                title={resolveI18n(deal.title_i18n, locale)}
                tag={resolveI18n(deal.tag_i18n, locale)}
                endMs={dealEnd}
                clockLabel={resolveI18n(deal.clock_label_i18n, locale) || xs("dealEndsIn", locale)}
                compareLabel={resolveI18n(deal.compare_label_i18n, locale) || xs("dealBefore", locale)}
                price={m.price}
                compareAt={m.compareAt}
                discountPct={m.discountPct}
                qty={m.qty}
                showSavings={props.show_savings === true}
                locale={locale}
                flash={m.priceFlashAt !== null}
                plateRef={m.priceRowRef}
                onEnd={endDeal}
              />
            ) : (
              <PricePlate
                price={m.price}
                compareAt={m.compareAt}
                discountPct={m.discountPct}
                qty={m.qty}
                showSavings={props.show_savings === true}
                compareLabel={resolveI18n(props.compare_label_i18n, locale)}
                priceLabel={resolveI18n(props.price_label_i18n, locale)}
                locale={locale}
                flash={m.priceFlashAt !== null}
                plateRef={m.priceRowRef}
                colorLock={props.color_lock === true}
              />
            )}
            {perStepLabel(product, locale) && (
              <p data-unit-price className="text-sm font-semibold text-bk-ink-soft">{perStepLabel(product, locale)}</p>
            )}
            {clock && !dealOn && m.onSale && m.discountPct !== null && (
              <OfferClock clock={clock} locale={locale} colorLock={props.color_lock === true} />
            )}
            {props.orders_proof === "week" && (
              <OrdersProof
                count={m.ctx.public_stats?.orders_7d}
                min={props.orders_proof_min}
                locale={locale}
                colorLock={props.color_lock === true}
              />
            )}
          </div>
        )}

        <form
          ref={m.formRef}
          id={DIRECT_ORDER_FORM_ID}
          {...EARLY_FORM}
          suppressHydrationWarning // data-early-submit (helpers/early-form)
          noValidate
          onSubmit={(e) => {
            // The express phone check is stricter than the shared one (it
            // also knows the operator ranges): a number it rejects never
            // posts, and focus goes back to the field showing why.
            const issue = phoneIssue(phoneDigits(m.form.phone), true);
            if (m.form.phone.trim() !== "" && issue && issue !== "short") {
              e.preventDefault();
              document.getElementById(m.fieldA11yCore("phone").id)?.focus();
              return;
            }
            void m.onSubmit(e, { addressSuffix: landmark });
          }}
          onFocusCapture={m.onFormFocus}
          className="scroll-mt-24 space-y-bk-md pt-bk-xs"
        >
          {/* The offer cards share the form's slot (on only when asked for),
              so every config without them keeps the same tree and ids. */}
          {m.oos ? null : props.offer_cards ? (
            <>
              <OfferCards
                product={product}
                basePrice={m.price}
                maxQty={m.maxQty}
                qty={m.qty}
                setQty={m.setQty}
                locale={locale}
              />
              <ExpressForm m={m} landmark={landmark} setLandmark={setLandmark} />
            </>
          ) : (
            <ExpressForm m={m} landmark={landmark} setLandmark={setLandmark} />
          )}

          {m.chosen.variants.length > 1 && !m.chosen.pickerMounted && (
            <div
              ref={m.variantPillsRef}
              id={variantsWatched ? EXPRESS_VARIANTS_ID : undefined}
              {...variantPickerAnchor(product.id)}
              data-layer="variants"
              data-layer-label="Options"
              role="group"
              aria-label={m.s("chooseVariant")}
              className="space-y-bk-xs"
            >
              <div className="flex flex-wrap gap-bk-xs">
                {m.chosen.variants.map((v) => {
                  const left = stockLeftFor(product, v);
                  const active = m.chosen.variant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={active}
                      disabled={left <= 0}
                      onClick={() => {
                        m.chosen.select(v.id);
                        m.setVariantError(false);
                      }}
                      className={cn(
                        "min-h-11 rounded-bk-pill border-bk-bold px-4 font-bk-display text-sm font-black transition-colors duration-bk-fast",
                        active
                          ? "border-bk-ink bg-bk-ink text-bk-surface"
                          : "border-bk-ink bg-bk-surface text-bk-ink",
                        left <= 0 && "opacity-50 line-through",
                      )}
                    >
                      {v.name}
                      {v.price !== product.price && (
                        <span className="ms-1.5 font-bk-body text-xs font-bold tabular-nums">
                          <bdi>{formatPrice(v.price, locale)}</bdi>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {m.variantError && (
                <p role="alert" className="font-bk-body text-xs font-bold text-bk-danger">
                  {m.s("chooseVariantFirst")}
                </p>
              )}
            </div>
          )}

          {!m.oos && (
            <OrderLine
              locale={locale}
              qty={m.qty}
              setQty={m.setQty}
              maxQty={m.maxQty}
              atMinQty={m.atMinQty}
              atMaxQty={m.atMaxQty}
              decreaseLabel={m.s("decrease")}
              increaseLabel={m.s("increase")}
              soon={props.payment_soon ?? []}
              idBase={m.submitErrorId}
              paymentTag={props.payment_tag}
              qtyText={qtyLabel(m.product, m.qty, locale)}
            />
          )}

          <CheckoutRow m={m} locale={locale} waHref={waHref} waFallbackHref={waFallbackHref} />
        </form>

        {/* One child slot for the card or the description: React's useId
            path counts sibling slots, so a new slot here would renumber
            every id below it and change the baselines. The shop's own parts
            placed above or under the description share that slot. */}
        {withPartsAround(
          cardConfig
            ? scentCard && (
                <ScentCardBlock
                  card={scentCard}
                  product={product}
                  locale={locale}
                  reviewCount={m.reviewCount}
                  avgRating={m.avgRating}
                  ratingLink={props.identity_rating === "summary_link"}
                />
              )
            : props.show_description &&
              product.description && (
                <DescriptionBlock text={product.description} rich={product.description_rich} title={product.description_title || resolveI18n(props.description_title_i18n, locale)} locale={locale} chapter={chapter} />
              ),
          partsAt(product.page_parts, "top"),
          partsAt(product.page_parts, "description"),
          (parts) => <PagePartsBlock parts={parts} locale={locale} look="express" chapter={chapter} />,
        )}

        {journey && (
          <ScentJourneyBlock
            journey={journey}
            title={
              resolveI18n(props.scent_journey?.title_i18n, locale) || xs("scentJourney", locale)
            }
            locale={locale}
            chapter={chapter}
          />
        )}

        {!cardConfig && m.featureCards.length > 0 && props.feature_cards_layout === "row" && (
          <NoteRow
            cards={m.featureCards}
            title={m.featureCardsTitle}
            locale={locale}
            chapter={chapter}
          />
        )}

        {!cardConfig && m.featureCards.length > 0 && props.feature_cards_layout !== "row" && (
          <div className="space-y-bk-sm border-t border-bk-divider pt-bk-md">
            {m.featureCardsTitle &&
              (chapter ? (
                <ChapterHeading
                  title={m.featureCardsTitle}
                  locale={locale}
                  titleField="feature_cards_title_i18n"
                />
              ) : (
                <h2
                  className="text-center font-bk-display text-lg font-black"
                  data-i18n-field="feature_cards_title_i18n"
                >
                  {m.featureCardsTitle}
                </h2>
              ))}
            <div className="grid grid-cols-1 gap-bk-sm sm:grid-cols-2">
              {m.featureCards.map((c, i) => (
                <div
                  key={`${c.title}-${i}`}
                  className="flex items-start gap-3 rounded-bk-card border-bk border-bk-divider bg-bk-surface-alt p-3"
                >
                  {c.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element -- arbitrary tenant-hosted note art, small fixed size (same as classic)
                    <img
                      src={c.image_url}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-bk-input object-cover"
                      loading="lazy"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-bk-body text-sm font-bold text-bk-ink">{c.title}</p>
                    <p className="font-bk-body text-xs leading-relaxed text-bk-ink-soft">
                      {c.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {partsAt(product.page_parts, "end").length > 0 && (
          <PagePartsBlock parts={partsAt(product.page_parts, "end")} locale={locale} look="express" chapter={chapter} />
        )}

        {m.trustChips.length > 0 &&
          props.trust_chips_placement !== "under_cta" &&
          props.promise_layout !== "band" && (
          <div className="flex flex-wrap items-start justify-center gap-bk-md border-t border-bk-divider pt-bk-md">
            {m.trustChips.map((c, i) => (
              <div key={`${c.icon}-${i}`} className="flex w-20 flex-col items-center gap-1 text-center">
                <span aria-hidden="true" className="text-bk-ink">
                  <MaterialIcon name={c.icon} className="text-2xl" />
                </span>
                <span
                  className="font-bk-body text-[11px] font-bold leading-tight text-bk-ink-soft"
                  data-i18n-field={c.field}
                >
                  {c.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>

      {showScrollHint && (
        <ScrollHint
          label={resolveI18n(props.scroll_hint_i18n, locale) || xs("scrollHint", locale)}
          targetId={DIRECT_ORDER_FORM_ID}
          rtl={readsRtl(locale)}
        />
      )}
    </section>
  );
}
