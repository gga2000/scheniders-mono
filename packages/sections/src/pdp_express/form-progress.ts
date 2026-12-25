// What the express form tells a form-aware sticky bar (spec §1.8): what is
// still missing — the option of a product sold by variant, then required
// fields — where the first one is and what it is called, and the submit's
// id and label. The option comes first because the submit asks for it
// first (it focuses the option before any field error). Pure, so the bar's
// four states are tested without a DOM.

import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { ADDRESS_STRINGS } from "../helpers/address-strings";
import type { FieldKey, FormState } from "../pdp_direct_order.client";
import {
  EXPRESS_REQUIRED_FIELDS,
  EXPRESS_SUBMIT_ID,
  type ExpressFormReport,
  type ExpressRequirement,
} from "../helpers/express-order-store";
import { EXPRESS_STRINGS } from "./strings";

/** Each field's visible label: «باقي {field}» names it the same way. */
const FIELD_LABEL = {
  phone: EXPRESS_STRINGS.phoneLabel,
  customer_name: EXPRESS_STRINGS.nameLabel,
  address_details: ADDRESS_STRINGS.label,
  governorate_code: ADDRESS_STRINGS.governorate,
  alt_phone: EXPRESS_STRINGS.altPhoneLabel,
} satisfies Record<FieldKey, unknown>;

export function formProgressReport(input: {
  form: FormState;
  /** The shared validator (`ExpressModel.fieldError`). */
  fieldError: (k: FieldKey, raw: string) => string | null;
  /** The express form's own, stricter phone check: 11 digits on a known
   *  operator. A number the express submit would refuse is still missing. */
  phoneComplete: boolean;
  /** The address box could not tell the governorate and is asking for it. */
  governorateAsked: boolean;
  fieldId: (k: FieldKey) => string;
  submitLabel: string;
  /** The option of a product sold by variant: still owed (`needed`), the
   *  prompt that names it («اختار الخيار»), and the id of the group the
   *  form renders for it — null when a picker section owns the choice. */
  variant: { needed: boolean; label: string; targetId: string | null };
  locale: LocaleCode;
}): ExpressFormReport {
  const fields: FieldKey[] = EXPRESS_REQUIRED_FIELDS.filter((k) => {
    const value = input.form[k];
    if (value.trim() === "" || input.fieldError(k, value) !== null) return true;
    return k === "phone" && !input.phoneComplete;
  });
  if (input.governorateAsked) fields.push("governorate_code");
  const missing: ExpressRequirement[] = input.variant.needed ? ["variant", ...fields] : fields;
  const first = missing[0];
  const submitLabel = input.submitLabel.trim();
  return {
    missing,
    firstMissingId:
      first === undefined ? null : first === "variant" ? input.variant.targetId : input.fieldId(first),
    firstMissingLabel:
      first === undefined
        ? null
        : first === "variant"
          ? input.variant.label
          : resolveI18n(FIELD_LABEL[first], input.locale),
    submitId: EXPRESS_SUBMIT_ID,
    submitLabel: submitLabel === "" ? null : submitLabel,
  };
}
