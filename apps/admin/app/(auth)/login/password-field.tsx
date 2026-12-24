"use client";

import { useState } from "react";
import { ArrowBigUpDash, Eye, EyeOff } from "lucide-react";
import { FIELD_CLASS, TEXT_BUTTON_CLASS } from "./field-class";

interface PasswordFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Opens the reset-link form ("Forgot password?"). */
  onForgot: () => void;
}

/**
 * The login card's password: an eye button shows what was typed, and a line
 * says when Caps Lock is on, the two usual reasons a right password reads
 * as wrong.
 */
export function PasswordField({ value, onChange, onForgot }: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const readCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(event.getModifierState("CapsLock"));

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor="password" className="text-sm font-medium text-foreground">
          Password
        </label>
        <button type="button" onClick={onForgot} className={`text-xs ${TEXT_BUTTON_CLASS}`}>
          Forgot password?
        </button>
      </div>
      <div className="relative">
        <input
          id="password"
          type={shown ? "text" : "password"}
          placeholder="Enter your password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={readCapsLock}
          onKeyUp={readCapsLock}
          onBlur={() => setCapsLock(false)}
          required
          autoComplete="current-password"
          className={`${FIELD_CLASS} pr-12`}
        />
        <button
          type="button"
          onClick={() => setShown((now) => !now)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-foreground/70 hover:text-foreground transition-colors"
        >
          {shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      </div>
      {capsLock && (
        <p className="flex items-center gap-1.5 text-xs text-[var(--ink-amber)]">
          <ArrowBigUpDash className="h-4 w-4 shrink-0" aria-hidden />
          Caps Lock is on
        </p>
      )}
    </div>
  );
}
