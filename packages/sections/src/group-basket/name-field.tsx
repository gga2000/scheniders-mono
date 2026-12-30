import type { Ref } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { FIELD_BOX, FIELD_BOX_INPUT, FIELD_BOX_NAME, FIELD_ERROR } from "../helpers/address-box";
import { readingTextClass } from "../helpers/reading";
import { cn } from "../helpers/utils";
import { useVoice } from "../helpers/voice";
import { gs } from "./strings";

/** What to call somebody in a shared basket, and why it is asked. */
export function NameField({ ref, id, value, onChange, missing, autoFocus, locale }: {
  ref?: Ref<HTMLInputElement>;
  id: string;
  value: string;
  onChange: (value: string) => void;
  missing: boolean;
  /** It came up for the shopper to write in. */
  autoFocus?: boolean;
  locale: LocaleCode;
}) {
  const side = readingTextClass(locale);
  const voice = useVoice();
  return (
    <div>
      <label className={FIELD_BOX}>
        <span className={cn(FIELD_BOX_NAME, side)}>{voice(gs("yourName", locale))}</span>
        <input
          ref={ref}
          name="name"
          type="text"
          required
          autoComplete="name"
          enterKeyHint="go"
          maxLength={80}
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={missing || undefined}
          aria-describedby={`${id}-why`}
          className={cn(FIELD_BOX_INPUT, "[unicode-bidi:plaintext]", side)}
        />
      </label>
      <p id={`${id}-why`} role={missing ? "alert" : undefined} className={missing ? cn(FIELD_ERROR, side) : cn("mt-1 font-bk-body text-xs text-bk-ink-soft", side)}>
        {voice(gs(missing ? "nameMissing" : "nameWhy", locale))}
      </p>
    </div>
  );
}
