"use client";

// =====================================================================
// «عنوانك»: the whole address in one box
// =====================================================================
// The shopper writes it like telling the driver and sees what was understood
// under it: the governorate and the area large, the landmark, the day it
// arrives. The list of governorates is one tap away in every state: «غيّره»
// and «غيرها» open the phone's own list. What is understood is decided in
// use-address-finder.ts; each order form owns the fields it writes to.
// =====================================================================

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { IRAQ_GOVERNORATES, governorateLabel, resolveGovernorate, type GovernorateCode } from "@scheniders/shared/governorates";
import { roadNoticeFor } from "@scheniders/shared/road-notice";
import { governorateDeliveryHours, type PromiseSettings } from "@scheniders/shared/service-promises";
import { useArrivalDay } from "../pdp_express/arrival-day";
import { MaterialIcon } from "./primitives";
import { readingRowClass, readingTextClass, readsRtl } from "./reading";
import { RoadNotice } from "./road-notice";
import type { AddressFinder } from "./use-address-finder";
import { cn } from "./utils";

const ADDRESS_STRINGS = {
  label: { en: "Your address", ar: "عنوانك", ku: "ناونیشانەکەت" },
  // The mark after the colon holds it at the end of its line: an empty box draws its text left to right.
  placeholder: {
    en: "Write it the way you tell the driver:\nBaghdad, Karrada, near Hurriya Square",
    ar: "اكتبه مثل ما تكوله للمندوب:\u200f\nبغداد، الكرادة، قرب ساحة الحرية",
    ku: "وەک چۆن بە شۆفێرەکە دەڵێیت بینووسە:\u200f\nهەولێر، عەنکاوە، نزیک کڵێسا",
  },
  governorate: { en: "Governorate", ar: "المحافظة", ku: "پارێزگا" },
  change: { en: "Change", ar: "غيّره", ku: "بیگۆڕە" },
  arrives: { en: "Arrives: {day}", ar: "يوصلك {day}", ku: "{day} دەگات" },
  looking: { en: "Finding your area…", ar: "دا ندوّر منطقتك…", ku: "بەدوای ناوچەکەتدا دەگەڕێین…" },
  whereIs: { en: "Which governorate is {area} in?", ar: "{area} بأي محافظة؟", ku: "{area} لە کام پارێزگایە؟" },
  where: { en: "Which governorate?", ar: "بأي محافظة؟", ku: "لە کام پارێزگایت؟" },
  inSeveral: { en: "There is more than one. Pick it once.", ar: "موجود بأكثر من وحدة، اختار مرة وحدة.", ku: "لە زیاتر لە یەکێکدا هەیە، یەک جار هەڵیبژێرە." },
  other: { en: "Another", ar: "غيرها", ku: "هی تر" },
  pick: { en: "Choose your governorate", ar: "اختار محافظتك", ku: "پارێزگاکەت هەڵبژێرە" },
} satisfies Record<string, I18nString>;

/** A field drawn as one box with its name inside: spread on its <label>, so a
 *  tap anywhere in the box starts writing. */
export const FIELD_BOX =
  "block cursor-text rounded-bk-input border-bk border-bk-divider bg-bk-surface px-3.5 pb-3 pt-2.5 transition-colors duration-bk-fast focus-within:border-bk-ink focus-within:ring-[3px] focus-within:ring-bk-focus has-[[aria-invalid=true]]:border-bk-danger motion-reduce:transition-none";
export const FIELD_BOX_NAME = "block font-bk-body text-[13px] font-bold text-bk-ink-soft";
export const FIELD_BOX_INPUT =
  "mt-0.5 block w-full border-0 bg-transparent p-0 font-bk-body text-base leading-normal text-bk-ink outline-none placeholder:text-bk-ink-faint";
export const FIELD_ERROR = "mt-1 font-bk-body text-xs font-bold text-bk-danger";
/** «غيّره» beside what it changes: a full-height tap area that moves nothing. */
export const CHANGE_LINK = "-my-3 min-h-11 shrink-0 items-center px-1 font-bk-body text-sm font-bold text-bk-ink";

const CHIP =
  "inline-flex min-h-11 items-center rounded-bk-pill border-bk px-4 font-bk-body text-sm font-bold text-bk-ink transition-colors duration-bk-fast motion-reduce:transition-none";

/** A field as the form that owns it names it: id, error marks, ref. */
type FieldProps<T extends "textarea" | "select"> = Pick<ComponentProps<T>, "id" | "aria-invalid" | "aria-describedby" | "ref">;

export interface AddressBoxProps {
  finder: AddressFinder;
  value: string;
  onChange: (text: string) => void;
  onBlur?: () => void;
  locale: LocaleCode;
  /** The store's delivery times and late roads, for the day it arrives. */
  promises: PromiseSettings;
  /** The governorate a notice on top of this page already speaks to. */
  barSaysFor?: string | null;
  field: FieldProps<"textarea">;
  error?: ReactNode;
  /** The list of governorates, wherever it stands now. */
  governorateField?: FieldProps<"select">;
  governorateError?: ReactNode;
}

export function AddressBox({ finder, value, onChange, onBlur, locale, promises, barSaysFor, field, error, governorateField, governorateError }: AddressBoxProps) {
  const side = readingTextClass(locale);
  const found = finder.shown.state === "found" ? finder.shown.governorate : null;
  // A late road says the day itself, and why.
  const late = roadNoticeFor(promises, found) !== null && barSaysFor !== found;
  const day = useArrivalDay(found && !late ? governorateDeliveryHours(promises, found) : null, locale);
  const say = (key: keyof typeof ADDRESS_STRINGS) => resolveI18n(ADDRESS_STRINGS[key], locale);

  // What was understood opens under the box, where the page's button bar may
  // cover it. Once they stop writing it is brought on the screen to be checked.
  const card = useRef<HTMLDivElement>(null);
  const left = useRef(false);
  const showCard = () => {
    if (!left.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  };
  useEffect(showCard, [finder.shown.state]);

  return (
    <div data-address-box="">
      <label className={FIELD_BOX}>
        <span className={cn(FIELD_BOX_NAME, side)}>{say("label")}</span>
        <textarea
          name="address"
          required
          rows={2}
          dir="auto"
          autoComplete="street-address"
          enterKeyHint="done"
          placeholder={say("placeholder")}
          value={value}
          onFocus={() => {
            left.current = false;
            finder.wake();
          }}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => {
            finder.leave();
            onBlur?.();
            // On their way to another field, the page follows them there.
            left.current = e.relatedTarget === null;
            showCard();
          }}
          // One address, not a letter: Enter is «done» and puts the keyboard away.
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.blur();
          }}
          // As tall as its text, two lines at least, so the first line typed moves nothing.
          className={cn(FIELD_BOX_INPUT, "max-h-40 min-h-12 resize-none [field-sizing:content] [unicode-bidi:plaintext]", side)}
          {...field}
        />
      </label>
      {error ? <p id={field["aria-describedby"]} role="alert" className={cn(FIELD_ERROR, side)}>{error}</p> : null}
      <div ref={card} aria-live="polite" className="scroll-mb-32">
        <Understood finder={finder} locale={locale} day={day} governorateField={governorateField} governorateError={governorateError} />
        <RoadNotice settings={promises} governorate={found} barSaysFor={barSaysFor} locale={locale} className="mt-2" />
      </div>
    </div>
  );
}

/** Where the order goes, and the day it arrives: a soft card with one thing to change. */
export function PlaceCard({ title, sub, change, day, locale, large = false, children }: {
  title: ReactNode;
  sub?: ReactNode;
  /** «غيّره» (CHANGE_LINK). */
  change?: ReactNode;
  day?: string | null;
  locale: LocaleCode;
  /** The place itself, in the store's display letters. */
  large?: boolean;
  children?: ReactNode;
}) {
  const row = readingRowClass(locale);
  const side = readingTextClass(locale);
  return (
    <div className="rounded-bk-card bg-bk-surface-alt px-4 py-3.5 text-bk-ink">
      <div className={cn("flex items-start gap-3", row)}>
        <MaterialIcon name="location_on" className="shrink-0 text-[22px]" />
        <div className={cn("min-w-0 flex-1", side)}>
          <p className={cn(large ? "text-balance font-bk-display text-xl font-bold leading-tight" : "font-bk-body text-[15px] font-bold leading-snug", side)}>{title}</p>
          {sub ? <p className={cn("mt-0.5 font-bk-body text-sm text-bk-ink-soft", side)}>{sub}</p> : null}
        </div>
        {change}
      </div>
      {children}
      {day ? (
        <div className={cn("mt-3 flex items-center gap-3 border-t border-dashed border-bk-ink/20 pt-2.5", row)}>
          <MaterialIcon name="local_shipping" className="shrink-0 text-[22px]" />
          <p className={cn("font-bk-body text-sm font-bold", side)}>{resolveI18n(ADDRESS_STRINGS.arrives, locale).replace("{day}", () => day)}</p>
        </div>
      ) : null}
    </div>
  );
}

/** What the text was understood as, or the one question left. */
function Understood({ finder, locale, day, governorateField, governorateError }: Pick<AddressBoxProps, "finder" | "locale" | "governorateField" | "governorateError"> & { day: string | null }) {
  const { shown } = finder;
  const say = (key: keyof typeof ADDRESS_STRINGS) => resolveI18n(ADDRESS_STRINGS[key], locale);
  if (shown.state === "quiet") return null;

  const wrong = governorateError ? (
    <p id={governorateField?.["aria-describedby"]} role="alert" className={cn(FIELD_ERROR, readingTextClass(locale))}>
      {governorateError}
    </p>
  ) : null;
  const list = { finder, locale, field: governorateField };

  let card: ReactNode;
  if (shown.state === "looking") {
    card = <PlaceCard title={<span className="font-normal text-bk-ink-soft">{say("looking")}</span>} locale={locale} />;
  } else if (shown.state === "found") {
    const { governorate, place, landmark } = shown;
    // The customer's own name for it («الموصل»), in the language they wrote it in.
    const name = locale === "ar" ? shown.governorateName : governorateLabel(governorate, locale);
    card = (
      <PlaceCard
        large
        title={[name, place].filter(Boolean).join(readsRtl(locale) ? "، " : ", ")}
        sub={landmark}
        change={
          <GovernorateList {...list} value={governorate} className={CHANGE_LINK}>
            <span className="underline underline-offset-4">{say("change")}</span>
          </GovernorateList>
        }
        day={day}
        locale={locale}
      >
        {wrong}
      </PlaceCard>
    );
  } else {
    const area = shown.state === "ask" ? shown.word : null;
    card = (
      <PlaceCard large title={area ? say("whereIs").replace("{area}", () => area) : say("where")} sub={area ? say("inSeveral") : null} locale={locale}>
        {wrong}
        {shown.state === "ask" ? (
          <div className={cn("mt-3 flex flex-wrap gap-2", readingRowClass(locale))}>
            {shown.options.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => finder.pick(code)}
                className={cn(CHIP, "border-bk-divider bg-bk-surface active:bg-bk-ink active:text-bk-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus")}
              >
                {governorateLabel(code, locale)}
              </button>
            ))}
            <GovernorateList {...list} value="" className={cn(CHIP, "border-dashed border-bk-ink/40")}>
              {say("other")}
            </GovernorateList>
          </div>
        ) : (
          <GovernorateList
            {...list}
            value=""
            className={cn("mt-3 min-h-[52px] w-full items-center justify-between gap-2 rounded-bk-input border-bk border-bk-divider bg-bk-surface px-4 font-bk-body text-base text-bk-ink-soft", readingRowClass(locale))}
          >
            {say("pick")}
            <MaterialIcon name="expand_more" className="text-xl" />
          </GovernorateList>
        )}
      </PlaceCard>
    );
  }
  // Keyed by what it is: another answer comes in, a longer landmark just changes.
  return (
    <div key={shown.state} data-address={shown.state} className="mt-2.5 motion-safe:animate-[bk-fade-up_var(--bk-duration-base)_ease-out_both]">
      {card}
    </div>
  );
}

/** The phone's own list of the 18 governorates, opened by whatever is drawn over it. */
function GovernorateList({ finder, locale, value, field, className, children }: {
  finder: AddressFinder;
  locale: LocaleCode;
  value: GovernorateCode | "";
  field?: FieldProps<"select">;
  className: string;
  children: ReactNode;
}) {
  const label = resolveI18n(ADDRESS_STRINGS.governorate, locale);
  return (
    <span className={cn("relative inline-flex has-[:focus-visible]:outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-bk-focus", className)}>
      {children}
      <select
        name="governorate"
        aria-label={label}
        autoComplete="address-level1"
        value={value}
        onChange={(e) => {
          const code = resolveGovernorate(e.target.value)?.code;
          if (code) finder.pick(code);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-base opacity-0"
        {...field}
      >
        <option value="" disabled>
          {label}
        </option>
        {IRAQ_GOVERNORATES.map((g) => (
          <option key={g.code} value={g.code}>
            {governorateLabel(g.code, locale)}
          </option>
        ))}
      </select>
    </span>
  );
}
