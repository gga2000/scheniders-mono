// The state and handlers the express layout renders from. Built once by
// PdpDirectOrderRender so classic and express share one submit path, one
// validation, one price/discount computation and one pixel/stash flow —
// express only changes the markup around them.

import type { RefObject } from "react";
import type {
  GovernorateShippingConfig,
  LocaleCode,
  StoreContactConfig,
} from "@scheniders/shared";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import type { ClientSectionContext } from "../_types";
import type { Product } from "../types";
import type { OrderPress } from "../helpers/order-press";
import type { AddressFinder } from "../helpers/use-address-finder";
import type { SorryCredit } from "../helpers/use-sorry-credit";
import type { SelectedVariant } from "../helpers/variant-store";
import type { Props } from "../pdp_direct_order";
import type {
  FieldElement,
  FieldErrors,
  FieldKey,
  FormState,
  STRINGS,
  SubmitOptions,
  SubmitStatus,
} from "../pdp_direct_order.client";

/** The express form's visual field order — phone first, the backup number
 *  last — which is also the order submit walks to focus the first invalid
 *  field (passed to onSubmit as SubmitOptions.focusOrder). */
export const EXPRESS_FIELD_ORDER: readonly FieldKey[] = [
  "phone",
  "customer_name",
  "address_details",
  "governorate_code",
  "alt_phone",
];

export interface FieldA11yCore {
  id: string;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
  ref: (el: FieldElement | null) => void;
}

export interface ExpressModel {
  props: Props;
  ctx: ClientSectionContext;
  product: Product;
  locale: LocaleCode;
  s: (key: keyof typeof STRINGS) => string;
  price: number;
  compareAt: number | null;
  onSale: boolean;
  discountPct: number | null;
  qty: number;
  /** The unit price at this quantity (the merchant's ladder applied to
   *  `price`), as the order line posts it. */
  unitPrice: number;
  setQty: (update: (q: number) => number) => void;
  maxQty: number;
  atMinQty: boolean;
  atMaxQty: boolean;
  subtotal: number;
  /** The shop's offer, friend-code and points discounts already taken off
   *  `total` (0 = none). */
  offerAmount: number;
  referralAmount: number;
  pointsDiscount: number;
  /** The shop's sorry credit, taken off last. */
  creditAmount: number;
  sorryCredit: SorryCredit;
  /** Points this order earns on delivery, and the redeem rule they count
   *  toward (`per` points buy `value` IQD off); null while loyalty is off. */
  pointsEarn: { points: number; per: number; value: number } | null;
  /** Redeeming points: a previous order number proves the phone is the
   *  shopper's, then their balance can come off this order. Null while
   *  loyalty is off or the phone is not yet a valid number. */
  pointsRedeem: {
    orderNumber: string;
    setOrderNumber: (v: string) => void;
    /** Null until the store confirms the phone + order number pair. */
    balance: number | null;
    /** The fewest points that can be spent at once. */
    min: number;
    using: boolean;
    setUsing: (on: boolean) => void;
  } | null;
  delivery: number | null;
  total: number;
  shipping: GovernorateShippingConfig | null | undefined;
  /** The delivery time «الوصول المتوقع» counts from, in promised hours: the
   *  picked governorate's, else the slowest when every governorate has one
   *  (governorateDeliveryHours); null = the shop set none. */
  arrivalHours: number | null;
  /** The settings the address box reads: the delivery times and late roads. */
  promises: PromiseSettings;
  /** The one the store knew before this visit: the road bar on top speaks to it. */
  rememberedGovernorate: string | undefined;
  reviewCount: number;
  avgRating: number;
  form: FormState;
  /** Where the address is: it fills `form.governorate_code` by itself. */
  finder: AddressFinder;
  set: (k: FieldKey, v: string) => void;
  /** The optional note for the merchant, posted as `notes`. */
  notes: string;
  setNotes: (v: string) => void;
  fieldErrors: FieldErrors;
  fieldError: (k: FieldKey, raw: string) => string | null;
  validateOnBlur: (k: FieldKey) => void;
  fieldA11yCore: (k: FieldKey) => FieldA11yCore;
  errorId: (k: FieldKey) => string;
  /** Already carries `focusOrder: EXPRESS_FIELD_ORDER`; callers add only
   *  their own options. */
  onSubmit: (
    e: React.FormEvent<HTMLFormElement>,
    opts?: SubmitOptions,
  ) => Promise<void>;
  onFormFocus: (e: React.FocusEvent<HTMLFormElement>) => void;
  /** The order form, for what was typed before the scripts ran. */
  formRef: React.RefObject<HTMLFormElement | null>;
  status: SubmitStatus;
  errorMsg: string | null;
  submitting: boolean;
  /** The order on its way or just placed: what the submit shows and why it is shut. */
  press: OrderPress | null;
  submitErrorId: string;
  oos: boolean;
  /** Units left for the chosen variant (or the product), or null while a
   *  product sold by variant still awaits a choice — there is no stock to
   *  count yet, so callers must not treat a placeholder as real. */
  stockLeft: number | null;
  urgency: string | null;
  /** The order prefilled to the store's WhatsApp; null = no WhatsApp tile. */
  waHref: string | null;
  /** The same order, prefilled, to the store's WhatsApp — offered when a
   *  submit ends `unconfirmed`, even where the WhatsApp tile is off. Null =
   *  the store has no WhatsApp number. */
  waFallbackHref: string | null;
  galleryImages: string[];
  priceRowRef: RefObject<HTMLDivElement | null>;
  priceFlashAt: number | null;
  chosen: SelectedVariant;
  variantError: boolean;
  setVariantError: (v: boolean) => void;
  variantPillsRef: RefObject<HTMLDivElement | null>;
  /** Ask for the variant: show the choose-an-option message and focus the
   *  picker (this form's pills, or the picker section that owns the
   *  choice). What a submit does while a choice is still owed. */
  focusVariantChoice: () => void;
  /** The reassurance as the door-check slot rule decides it
   *  (doorCheckSlot); "" = none. */
  reassurance: string;
  /** The reassurance is the merchant's words (editable in place), not the
   *  platform's door-check line. */
  reassuranceOwn: boolean;
  /** Promise band row 1's return line (`return_promise_i18n`); "" = none. */
  returnPromise: string;
  /** Promise band row 1's «الشروط» target id; undefined = no link. */
  guaranteeAnchorId: string | undefined;
  /** The store's `commerce.contact` when the section shows who calls —
   *  the contact line (`show_contact_line`) or the express promise band's
   *  row 3 (`promise_layout: "band"`); undefined = neither. */
  contactConfig: StoreContactConfig | undefined;
  /** The delivery time: the merchant's words (`delivery_sla_i18n`), else
   *  the time they set in the settings; "" = none. */
  deliverySla: string;
  /** The delivery time is the merchant's words, not the settings' line. */
  deliverySlaOwn: boolean;
  featureCards: { image_url?: string; title: string; body: string }[];
  featureCardsTitle: string;
  /** The trust chips the store shows, each label decided by its settings
   *  (shownLabel). `field` names the label inline editing writes back;
   *  unset for a line the store writes from its settings. */
  trustChips: { icon: string; label: string; field: string | undefined }[];
  /** The consent line under the phone field, or null when the merchant has
   *  not opted in to half-filled phone capture. */
  captureConsent: string | null;
}
