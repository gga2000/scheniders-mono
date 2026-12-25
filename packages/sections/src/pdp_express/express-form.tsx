"use client";

// Express form: one page, one POST, asked a step at a time. Only the
// mobile number shows first — grouped "0780 230 1677" as it is typed, with
// a specific reason when it cannot be an Iraqi mobile, and a hint that the
// rest opens once it is complete. Then the details open in stages:
//
//   phone → name → governorate + area/street → landmark + backup number
//
// The name stage opens on a valid number; the address stage once the name
// has 2+ letters and the shopper paused or left the field; the last stage
// once a governorate is chosen and an address typed. Every field stays in
// the DOM (a closed stage is collapsed and inert), and each stage's
// openness is derived from the current values, errors and focus — never a
// one-way latch on typing — so a restored form or a submit error inside a
// stage opens it (and every stage before it), and a stage stays open while
// a field inside it has focus. The greeting waits for the shopper to leave
// the name field, so it never greets a half-typed name.

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  IRAQ_GOVERNORATES,
  governorateLabel,
  cn,
  resolveI18n,
} from "@scheniders/shared";
import {
  EXPRESS_VARIANTS_ID,
  useExpressOrderStore,
} from "../helpers/express-order-store";
import { NOTES_MAX_LENGTH } from "../helpers/order-notes";
import { StoreCodeEntry, hasStoreCodeEntry } from "../helpers/store-code-entry";
import { EARLY_OPEN_ATTR, EARLY_ROOM_ATTR, NAME_SETTLE_MS } from "../helpers/early-steps";
import { FloatingField } from "../helpers/floating-field";
import { RoadNotice } from "../helpers/road-notice";
import { MaterialIcon } from "../helpers/primitives";
import type { FieldElement, FieldKey } from "../pdp_direct_order.client";
import { formProgressReport } from "./form-progress";
import type { ExpressModel } from "./model";
import {
  IRAQI_MOBILE_DIGITS,
  phoneDigits,
  phoneIssue,
  type PhoneIssue,
} from "./phone";
import { firstName, readsRtl, xs } from "./text";
import { usePhoneInput } from "./use-phone-input";

const inputCls =
  "h-[52px] w-full rounded-bk-input border-bk border-bk-divider bg-bk-surface px-4 font-bk-body text-base text-bk-ink placeholder:text-bk-ink-faint transition-colors duration-bk-fast focus-visible:border-bk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus aria-[invalid=true]:border-bk-danger motion-reduce:transition-none";
const errorCls = "mt-1 font-bk-body text-xs font-bold text-bk-danger";
/** Grouped phone digits read left to right in every locale. */
const phoneInputCls = "pr-10 text-left tabular-nums";

const ISSUE_KEY: Record<
  PhoneIssue,
  "phoneShort" | "phoneLong" | "phonePrefix" | "phoneOperator"
> = {
  short: "phoneShort",
  long: "phoneLong",
  prefix: "phonePrefix",
  operator: "phoneOperator",
};

type StageStep = "name" | "address" | "extras";

/** A collapsible step: grid rows 0fr → 1fr, inert while closed. The clip
 *  box is widened by the inner padding so focus rings are not cut off.
 *  It reports focus entering and leaving it, so the form can keep a stage
 *  open under the field being edited. */
function Stage({
  open,
  step,
  stageRef,
  onFocusWithin,
  children,
}: {
  open: boolean;
  step: StageStep;
  stageRef?: RefObject<HTMLDivElement | null>;
  onFocusWithin: (step: StageStep, inside: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div
      ref={stageRef}
      data-stage={step}
      {...{ [EARLY_ROOM_ATTR]: "" }}
      suppressHydrationWarning // opened before the scripts ran (helpers/early-steps)
      data-open={open ? "true" : "false"}
      className="grid transition-[grid-template-rows] duration-bk-base ease-out motion-reduce:transition-none"
      style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      onFocus={() => onFocusWithin(step, true)}
      onBlur={(e) => {
        const next = e.relatedTarget;
        if (!(next instanceof Node && e.currentTarget.contains(next))) {
          onFocusWithin(step, false);
        }
      }}
    >
      <div className="-mx-1 min-h-0 overflow-hidden" inert={!open} suppressHydrationWarning>
        <div className="space-y-bk-sm px-1 pb-1 pt-bk-sm">{children}</div>
      </div>
    </div>
  );
}

/** One block inside a stage, rising in as the stage opens; `late` blocks
 *  follow a beat behind the first so the pair reads as a sequence. */
function StageItem({
  open,
  late = false,
  className,
  children,
}: {
  open: boolean;
  late?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-stage-item=""
      className={cn(
        "transition-[opacity,transform] duration-bk-base ease-out motion-reduce:transition-none",
        open ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
        // The beat is motion too: the tenant motion-off toggle zeroes
        // durations but not delays, so it zeroes this one itself (the OS
        // setting already drops the transition via motion-reduce).
        late &&
          open &&
          "delay-[var(--bk-duration-fast)] [[data-bk-motion=reduce]_&]:delay-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ExpressForm({
  m,
  landmark,
  setLandmark,
}: {
  m: ExpressModel;
  landmark: string;
  setLandmark: (v: string) => void;
}) {
  const { locale, form, fieldErrors } = m;
  const rtl = readsRtl(locale);
  const [altOpen, setAltOpen] = useState(false);
  const [phoneBlurred, setPhoneBlurred] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>(
    {},
  );
  // The governorate a returning shopper's cookie prefilled: it is not
  // something typed this visit, so it alone does not open its stage.
  const [initialGovernorate] = useState(form.governorate_code);

  // The name as it stood when the shopper last paused or left the field.
  // It only opens the address stage: a pause can land mid-word.
  const [settledName, setSettledName] = useState("");
  // The name as it stood when the shopper last LEFT the field — the only
  // moment it is known to be finished, so the greeting is built from it.
  const [greetedName, setGreetedName] = useState("");
  const name = form.customer_name.trim();
  useEffect(() => {
    if (name.length < 2 || name === settledName) return;
    const timer = window.setTimeout(() => setSettledName(name), NAME_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [name, settledName]);

  // The address opened before the page's scripts ran: the name had settled.
  const addressStage = useRef<HTMLDivElement | null>(null);
  const nameId = m.fieldA11yCore("customer_name").id;
  useLayoutEffect(() => {
    const typed = document.getElementById(nameId);
    if (addressStage.current?.hasAttribute(EARLY_OPEN_ATTR) && typed instanceof HTMLInputElement) {
      setSettledName(typed.value.trim());
    }
  }, [nameId]);

  const phone = usePhoneInput(form.phone, (v) => m.set("phone", v));
  const altPhone = usePhoneInput(form.alt_phone, (v) => m.set("alt_phone", v));

  const digits = phoneDigits(form.phone);
  const liveIssue = phoneIssue(digits, phoneBlurred);
  const phoneComplete =
    digits.length === IRAQI_MOBILE_DIGITS && phoneIssue(digits, true) === null;

  // Tell a form-aware sticky bar how far the shopper is (spec §1.8). The
  // report runs after every render; the store drops one that changes
  // nothing, so the bar re-renders only when the progress moves.
  const productId = m.product.id;
  const registerForm = useExpressOrderStore((st) => st.registerForm);
  const reportForm = useExpressOrderStore((st) => st.reportForm);
  // Registered under this mount's own token: a second express form for the
  // same product (a duplicate section) unmounting never removes this entry.
  const owner = useId();
  useEffect(
    () => registerForm(productId, owner),
    [registerForm, productId, owner],
  );
  const progress = formProgressReport({
    form,
    fieldError: m.fieldError,
    phoneComplete,
    fieldId: (k) => m.fieldA11yCore(k).id,
    submitLabel: resolveI18n(m.props.submit_label_i18n, locale),
    // The option is owed first, as the submit asks for it first; the form's
    // pills carry the id only while a bar watches (express-view).
    variant: {
      needed: m.chosen.needsVariant,
      label: m.s("chooseVariant"),
      targetId: m.chosen.pickerMounted ? null : EXPRESS_VARIANTS_ID,
    },
    locale,
  });
  useEffect(() => {
    reportForm(productId, progress);
  });

  // The stage holding focus. A stage never closes under the field being
  // edited: a submit error can be the only thing holding a stage open, and
  // typing clears that error — collapsing (and inerting) the stage there
  // would drop focus and close the mobile keyboard mid-correction.
  const [focusStage, setFocusStage] = useState<StageStep | null>(null);
  const onStageFocus = (step: StageStep, inside: boolean) =>
    setFocusStage((cur) => (inside ? step : cur === step ? null : cur));

  // Stage openness, last stage first: a stage with content, an error or
  // focus opens itself and every stage before it.
  const hasError = (k: FieldKey) => !!fieldErrors[k];
  const extrasOpen =
    (form.governorate_code !== "" && form.address_details.trim() !== "") ||
    landmark !== "" ||
    form.alt_phone !== "" ||
    m.notes !== "" ||
    hasError("alt_phone") ||
    focusStage === "extras";
  const nameReady = name.length >= 2 && settledName.length >= 2;
  const addressOpen =
    nameReady ||
    form.address_details !== "" ||
    form.governorate_code !== initialGovernorate ||
    hasError("governorate_code") ||
    hasError("address_details") ||
    focusStage === "address" ||
    extrasOpen;
  const nameOpen =
    phoneComplete ||
    form.customer_name !== "" ||
    hasError("customer_name") ||
    focusStage === "name" ||
    addressOpen;
  // collapsible_fields: the shopper folds name and address away to keep
  // only the number showing. A field error always reopens them, so a failed
  // submit can focus the field it names.
  const [folded, setFolded] = useState(false);
  const hideRest =
    folded &&
    !hasError("customer_name") &&
    !hasError("governorate_code") &&
    !hasError("address_details") &&
    !hasError("alt_phone");
  const altVisible = altOpen || form.alt_phone !== "" || hasError("alt_phone");

  // The backup number field replaces the button that opened it, so focus
  // moves into the field instead of falling back to the page.
  const altEl = useRef<HTMLInputElement | null>(null);
  const focusAltOnOpen = useRef(false);
  useLayoutEffect(() => {
    if (altVisible && focusAltOnOpen.current) {
      focusAltOnOpen.current = false;
      altEl.current?.focus();
    }
  }, [altVisible]);

  // The greeting uses the name as it was when the shopper left the field,
  // and only while it still matches the CURRENT first word: editing the
  // first word drops it back to the title until the field is left again.
  const greetedFirst = firstName(greetedName);
  const greetName =
    greetedFirst.length >= 2 && firstName(name) === greetedFirst
      ? greetedFirst
      : "";
  const title =
    resolveI18n(m.props.express_form_title_i18n, locale) ||
    xs("formTitle", locale);
  const heading = greetName
    ? (
        resolveI18n(m.props.greeting_i18n, locale) || xs("greeting", locale)
      ).replace("{name}", greetName)
    : title;
  const prompt = greetName
    ? (
        resolveI18n(m.props.address_prompt_i18n, locale) ||
        xs("addressPromptNamed", locale)
      ).replace("{name}", greetName)
    : xs("addressPrompt", locale);

  function onBlur(k: FieldKey) {
    m.validateOnBlur(k);
    setTouched((prev) => (prev[k] ? prev : { ...prev, [k]: true }));
    if (k === "customer_name") {
      setSettledName(name);
      setGreetedName(name);
    }
  }

  /** Success tick, derived from the current value: shown only for a
   *  touched field whose value passes validation right now. */
  function isValidNow(k: FieldKey): boolean {
    const v = form[k];
    if (
      !touched[k] ||
      v.trim() === "" ||
      fieldErrors[k] ||
      m.fieldError(k, v) !== null
    ) {
      return false;
    }
    // The backup number gets the same operator check as the main one.
    return k !== "alt_phone" || phoneIssue(phoneDigits(v), true) === null;
  }

  /** The check icon. LTR phone inputs pin it right (their digits start on
   *  the left in every locale); other inputs put it on the end side. One that
   *  `waits` is in the page unseen, for helpers/early-steps to show. */
  function tick(show: boolean, ltrInput: boolean, waits = false) {
    return show || waits ? (
      <span
        aria-hidden="true"
        data-tick={waits ? "" : undefined}
        className={cn(
          !show && "hidden",
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-bk-success",
          ltrInput || !rtl ? "right-3" : "left-3",
        )}
      >
        <MaterialIcon name="check_circle" className="text-xl" />
      </span>
    ) : null;
  }

  function err(k: FieldKey) {
    const e = fieldErrors[k];
    return e ? (
      <p id={m.errorId(k)} role="alert" className={errorCls}>
        {e}
      </p>
    ) : null;
  }

  const text = rtl ? "text-right" : "text-left";
  const iconPad = rtl ? "pl-10" : "pr-10";
  const phoneA11y = m.fieldA11yCore("phone");
  const altA11y = m.fieldA11yCore("alt_phone");
  // A live reason wins over the generic submit-time message.
  const phoneMessage = liveIssue
    ? xs(ISSUE_KEY[liveIssue], locale, { count: digits.length })
    : (fieldErrors.phone ?? null);
  const hintId = `${phoneA11y.id}-next`;
  const showNextHint =
    digits.length > 0 && !phoneComplete && !phoneMessage && !nameOpen;

  return (
    <div data-layer="form" data-layer-label="Order form">
      {/* Stable live region: only the inner span is swapped (and animated)
          when the greeting replaces the title. */}
      <h2
        aria-live="polite"
        className={cn(
          "font-bk-display text-[17px] font-black leading-snug text-bk-ink",
          text,
        )}
      >
        <span
          key={heading}
          className="block motion-safe:animate-[bk-fade-up_var(--bk-duration-base)_ease-out_both]"
        >
          {heading}
        </span>
      </h2>

      <div className={cn("mt-bk-sm", text)}>
        <FloatingField
          label={`${xs("phoneLabel", locale)} (${xs("phoneHint", locale)})`}
          htmlFor={phoneA11y.id}
          filled={form.phone !== ""}
          rtl={rtl}
        >
          <input
            type="tel"
            name="phone"
            required
            dir="ltr"
            inputMode="tel"
            autoComplete="tel-national"
            enterKeyHint="next"
            placeholder={m.s("phonePlaceholder")}
            value={form.phone}
            onChange={phone.onChange}
            onBlur={() => {
              setPhoneBlurred(true);
              onBlur("phone");
            }}
            className={cn(
              inputCls,
              phoneInputCls,
              "text-[17px] font-bold tracking-wide",
            )}
            id={phoneA11y.id}
            aria-invalid={phoneMessage ? true : undefined}
            aria-describedby={
              phoneMessage
                ? m.errorId("phone")
                : showNextHint
                  ? hintId
                  : undefined
            }
            ref={(el: FieldElement | null) => {
              phoneA11y.ref(el);
              phone.bind(el instanceof HTMLInputElement ? el : null);
            }}
          />
          {tick(phoneComplete && !fieldErrors.phone, true, true)}
        </FloatingField>
        {phoneMessage ? (
          <p id={m.errorId("phone")} role="alert" className={errorCls}>
            {phoneMessage}
          </p>
        ) : showNextHint ? (
          <p
            id={hintId}
            className={cn(
              "mt-1 flex items-center gap-1 font-bk-body text-xs text-bk-ink-soft motion-safe:animate-[bk-fade-up_var(--bk-duration-base)_ease-out_both]",
              rtl && "flex-row-reverse",
            )}
          >
            <MaterialIcon name="arrow_downward" className="text-base" />
            <span>{xs("phoneNextHint", locale)}</span>
          </p>
        ) : null}
        {m.captureConsent && (
          <p
            data-capture-consent=""
            data-i18n-field="capture_consent_i18n"
            className="mt-1 font-bk-body text-xs text-bk-ink-faint"
          >
            {m.captureConsent}
          </p>
        )}
      </div>

      {/* In the page from the start, so a name step opened before the scripts
          ran (helpers/early-steps) has it too and nothing moves later. */}
      {m.props.collapsible_fields === true && (
        <button
          type="button"
          data-fold-fields=""
          aria-expanded={!hideRest}
          onClick={() => setFolded((f) => !f)}
          className={cn(
            "mt-1 min-h-11 w-full items-center gap-1.5 font-bk-body text-sm font-bold text-bk-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
            nameOpen ? "flex" : "hidden",
            rtl && "flex-row-reverse",
          )}
        >
          <MaterialIcon
            name={hideRest ? "expand_more" : "expand_less"}
            className="text-lg"
          />
          {xs(hideRest ? "showFields" : "hideFields", locale)}
        </button>
      )}

      <Stage
        open={nameOpen && !hideRest}
        step="name"
        onFocusWithin={onStageFocus}
      >
        <StageItem open={nameOpen && !hideRest} className={text}>
          <FloatingField
            label={xs("nameLabel", locale)}
            htmlFor={m.fieldA11yCore("customer_name").id}
            filled={form.customer_name !== ""}
            rtl={rtl}
          >
            <input
              type="text"
              name="name"
              required
              dir="auto"
              autoComplete="name"
              enterKeyHint="next"
              value={form.customer_name}
              onChange={(e) => m.set("customer_name", e.target.value)}
              onBlur={() => onBlur("customer_name")}
              className={cn(inputCls, text, iconPad)}
              {...m.fieldA11yCore("customer_name")}
            />
            {tick(isValidNow("customer_name"), false)}
          </FloatingField>
          {err("customer_name")}
        </StageItem>
      </Stage>

      <Stage
        open={addressOpen && !hideRest}
        step="address"
        stageRef={addressStage}
        onFocusWithin={onStageFocus}
      >
        <StageItem open={addressOpen && !hideRest}>
          <p
            className={cn(
              "flex items-center gap-1.5 font-bk-display text-[15px] font-black text-bk-ink",
              rtl && "flex-row-reverse",
            )}
          >
            <MaterialIcon
              name="local_shipping"
              className="text-lg text-bk-ink-soft"
            />
            {prompt}
          </p>
        </StageItem>

        <StageItem open={addressOpen && !hideRest} className={text}>
          <FloatingField
            label={xs("governorateLabel", locale)}
            htmlFor={m.fieldA11yCore("governorate_code").id}
            filled={form.governorate_code !== ""}
            rtl={rtl}
          >
            <select
              name="governorate"
              required
              autoComplete="address-level1"
              value={form.governorate_code}
              onChange={(e) => m.set("governorate_code", e.target.value)}
              onBlur={() => onBlur("governorate_code")}
              className={cn(inputCls, "appearance-none", text, iconPad)}
              {...m.fieldA11yCore("governorate_code")}
            >
              <option value="" disabled>
                {m.s("governoratePlaceholder")}
              </option>
              {IRAQ_GOVERNORATES.map((g) => (
                <option key={g.code} value={g.code}>
                  {governorateLabel(g.code, locale)}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-1/2 -translate-y-1/2 text-bk-ink-faint",
                rtl ? "left-3" : "right-3",
              )}
            >
              <MaterialIcon name="expand_more" className="text-xl" />
            </span>
          </FloatingField>
          {err("governorate_code")}
          <RoadNotice settings={m.promises} governorate={m.governorate} barSaysFor={m.rememberedGovernorate} locale={locale} className="mt-2" />
        </StageItem>

        <StageItem open={addressOpen && !hideRest} late className={text}>
          <FloatingField
            label={xs("addressLabel", locale)}
            htmlFor={m.fieldA11yCore("address_details").id}
            filled={form.address_details !== ""}
            rtl={rtl}
          >
            <input
              type="text"
              name="address"
              required
              dir="auto"
              autoComplete="street-address"
              enterKeyHint="next"
              placeholder={xs("addressPlaceholder", locale)}
              value={form.address_details}
              onChange={(e) => m.set("address_details", e.target.value)}
              onBlur={() => onBlur("address_details")}
              className={cn(inputCls, text, iconPad)}
              {...m.fieldA11yCore("address_details")}
            />
            {tick(isValidNow("address_details"), false)}
          </FloatingField>
          {err("address_details")}
        </StageItem>
      </Stage>

      <Stage
        open={extrasOpen && !hideRest}
        step="extras"
        onFocusWithin={onStageFocus}
      >
        <StageItem open={extrasOpen && !hideRest} className={text}>
          <FloatingField
            label={`${xs("landmarkLabel", locale)} (${xs("optional", locale)})`}
            htmlFor={`${m.submitErrorId}-landmark`}
            filled={landmark !== ""}
            rtl={rtl}
          >
            <input
              id={`${m.submitErrorId}-landmark`}
              type="text"
              name="landmark"
              dir="auto"
              autoComplete="off"
              enterKeyHint="done"
              placeholder={xs("landmarkPlaceholder", locale)}
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              className={cn(inputCls, text)}
            />
          </FloatingField>
        </StageItem>

        <StageItem
          open={extrasOpen && !hideRest}
          late
          className={altVisible ? text : undefined}
        >
          {altVisible ? (
            <>
              <FloatingField
                label={`${xs("altPhoneLabel", locale)} (${xs("optional", locale)})`}
                htmlFor={altA11y.id}
                filled={form.alt_phone !== ""}
                rtl={rtl}
              >
                <input
                  type="tel"
                  name="alt_phone"
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder={m.s("phonePlaceholder")}
                  value={form.alt_phone}
                  onChange={altPhone.onChange}
                  onBlur={() => onBlur("alt_phone")}
                  className={cn(inputCls, phoneInputCls)}
                  id={altA11y.id}
                  aria-invalid={altA11y["aria-invalid"]}
                  aria-describedby={altA11y["aria-describedby"]}
                  ref={(el: FieldElement | null) => {
                    altA11y.ref(el);
                    const input = el instanceof HTMLInputElement ? el : null;
                    altPhone.bind(input);
                    altEl.current = input;
                  }}
                />
                {tick(isValidNow("alt_phone"), true)}
              </FloatingField>
              {err("alt_phone")}
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                focusAltOnOpen.current = true;
                setAltOpen(true);
              }}
              className={cn(
                "flex min-h-11 w-full items-center gap-1.5 font-bk-body text-sm font-bold text-bk-ink-soft",
                rtl && "flex-row-reverse",
              )}
            >
              <MaterialIcon name="add_circle" className="text-lg" />
              {xs("addAltPhone", locale)}
            </button>
          )}
        </StageItem>

        {hasStoreCodeEntry(m.ctx.tenant, m.product.id) && (
          <StageItem open={extrasOpen && !hideRest} late>
            <StoreCodeEntry tenant={m.ctx.tenant} productId={m.product.id} locale={locale} />
          </StageItem>
        )}

        <StageItem open={extrasOpen && !hideRest} late className={text}>
          <FloatingField
            label={`${xs("notesLabel", locale)} (${xs("optional", locale)})`}
            htmlFor={`${m.submitErrorId}-notes`}
            filled={m.notes !== ""}
            rtl={rtl}
          >
            <textarea
              id={`${m.submitErrorId}-notes`}
              name="notes"
              rows={2}
              dir="auto"
              maxLength={NOTES_MAX_LENGTH}
              placeholder={xs("notesPlaceholder", locale)}
              value={m.notes}
              onChange={(e) => m.setNotes(e.target.value)}
              className={cn(inputCls, text, "resize-none")}
            />
          </FloatingField>
        </StageItem>
      </Stage>
    </div>
  );
}
