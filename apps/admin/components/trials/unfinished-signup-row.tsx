"use client";

import Link from "next/link";
import { CircleCheck, Clock, MessageCircle, Phone, Store, X } from "lucide-react";
import { StripCard, ToneChip, type Tone } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatAgo } from "@/lib/format";
import { ownerDialLink, ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import type { StaffTextOverrides } from "@/lib/staff-texts";
import {
  sellsWords,
  unfinishedSignupMessage,
  unfinishedState,
  type SignupMark,
  type UnfinishedSignup,
  type UnfinishedState,
} from "@/lib/unfinished-signups";
import { cn } from "@/lib/utils";

const STATE_TONE: Record<UnfinishedState, Tone> = { waiting: "amber", messaged: "blue", came_back: "green" };
const STATE_ICON = { waiting: Clock, messaged: MessageCircle, came_back: CircleCheck } as const;

/**
 * One person who left the sign-up: the shop they were opening, when they
 * stopped, and the message that brings them back, sent from the staff
 * member's own WhatsApp. Once their shop is made, the way into it instead.
 */
export function UnfinishedSignupRow({
  person,
  now,
  overrides,
  busy,
  onMark,
}: {
  person: UnfinishedSignup;
  now: Date;
  overrides?: StaffTextOverrides;
  busy: boolean;
  onMark: (mark: SignupMark) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const state = unfinishedState(person);
  const name = person.shop_name || t("No name yet", "بلا اسم بعد");
  const sells = sellsWords(person.sells, lang);
  const number = ownerWhatsAppNumber(person.phone);
  const dial = ownerDialLink(person.phone);

  const words = {
    waiting: t("Not messaged yet", "بعد ما راسلناه"),
    messaged: person.messaged_at ? t(`Messaged ${formatAgo(person.messaged_at, now)}`, `راسلناه ${formatAgo(person.messaged_at, now, "ar")}`) : "",
    came_back: t("Came back and opened the shop", "رجع وفتح محله"),
  }[state];

  return (
    <StripCard as="li" tone={STATE_TONE[state]} innerClassName="flex-wrap gap-x-5 gap-y-3 @min-[820px]:flex-nowrap">
      <div className="flex min-w-[220px] flex-1 items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-foreground/[0.06] text-base font-bold text-foreground/80"
          aria-hidden="true"
        >
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="name-dir truncate text-left text-[15px] font-bold leading-tight text-foreground" title={name}>
            {name}
          </p>
          <p className="name-dir mt-0.5 truncate text-left text-[13px] text-foreground/70" title={sells}>
            {sells}
          </p>
        </div>
      </div>

      <div className="w-[150px] shrink-0">
        <p className="text-[13px] text-foreground/60">{t("Stopped", "وكف")}</p>
        <p className="name-dir text-left text-[15px] font-bold tabular-nums text-foreground">{formatAgo(person.last_seen_at, now, lang)}</p>
      </div>

      <div className="w-[230px] shrink-0">
        <ToneChip tone={STATE_TONE[state]} icon={STATE_ICON[state]} title={person.messaged_by_email ?? undefined}>
          {words}
        </ToneChip>
      </div>

      <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5 @min-[820px]:w-[330px]">
        {state === "came_back" && person.tenant_id ? (
          <Link
            href={`/merchants/${person.tenant_id}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--card-border)] px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/5"
          >
            <Store className="h-4 w-4" aria-hidden="true" />
            {t("Open the shop's page", "افتح صفحة المتجر")}
          </Link>
        ) : (
          <>
            {number && (
              <a
                href={whatsAppChatLink(number, unfinishedSignupMessage(person, overrides))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onMark("messaged")}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[13px] font-semibold transition-colors",
                  state === "waiting"
                    ? "bg-emerald-700 text-white hover:bg-emerald-800"
                    : "border border-[var(--card-border)] text-foreground hover:bg-foreground/5",
                )}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                {state === "waiting" ? t("WhatsApp", "دزله واتساب") : t("Message again", "دزله مرة ثانية")}
              </a>
            )}
            {dial && (
              <a
                href={dial}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--card-border)] px-3 text-[13px] font-semibold text-foreground/80 transition-colors hover:bg-foreground/5"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Call", "اتصل")}
              </a>
            )}
            <button
              type="button"
              onClick={() => onMark("dismissed")}
              disabled={busy}
              aria-label={t(`Take ${name} off the list`, `شيل ${name} من القائمة`)}
              title={t("Take off the list", "شيله من القائمة")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-foreground/60 transition-colors hover:bg-foreground/5 hover:text-foreground disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </StripCard>
  );
}
