"use client";

import { useState } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient, type UseMutationResult } from "@tanstack/react-query";
import { z } from "zod";
import { Check, Landmark, Loader2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { answerLostWords } from "@/lib/answer-lost";
import { sendStep } from "@/lib/send-json";
import { okOrLoadFailure } from "@/lib/load-failure";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { cn } from "@/lib/utils";
import { FIELDS_LOADING } from "./fields-loading";
import { EMPTY_PAYMENT_DETAILS, paymentDetailsSchema, type PaymentDetails } from "@/lib/topup-queue";

const responseSchema = z.object({ details: paymentDetailsSchema, updated_at: z.string().nullable() });

/** Shared with the Settings page, which starts the read before the card is drawn. */
export const paymentDetailsQuery = queryOptions({
  queryKey: ["admin", "payment-details"] as const,
  queryFn: async () => responseSchema.parse(await okOrLoadFailure(await adminFetch("/api/settings/payment-details"), "the payment details").json()),
});

const FIELDS: { key: keyof PaymentDetails; label: string; hint: string }[] = [
  { key: "qi_card", label: "Qi card number", hint: "Shops transfer to this number." },
  { key: "qi_card_name", label: "Name on the Qi account", hint: "So the shop can check it before sending." },
  { key: "zain_cash", label: "Zain Cash number", hint: "Leave empty to hide Zain Cash." },
  { key: "support_whatsapp", label: "Support WhatsApp", hint: "Digits with the country code, like 9647701234567." },
  { key: "working_hours", label: "Working hours", hint: "Shown after a shop sends a receipt, like «Sat–Thu, 10 am–6 pm»." },
  { key: "legal_name", label: "Legal name on receipts", hint: "Printed at the top of every payment receipt." },
];

/** A number saved as shops dial it (0770…): a WhatsApp link needs the country code. */
function noCountryCode(value: string): boolean {
  const number = value.trim();
  return number !== "" && !/^\+?964/.test(number);
}

/** "07701234567" as "9647701234567"; null when it does not look like an Iraqi mobile. */
function withCountryCode(value: string): string | null {
  const mobile = /^0?(7\d{9})$/.exec(value.trim());
  return mobile ? `964${mobile[1]}` : null;
}

/**
 * «How shops pay us» (Fermi B3): where shops send money and what their printed
 * receipts name. Every shop sees these. Super admins edit them.
 */
export function PaymentDetailsCard({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const read = useQuery(paymentDetailsQuery);
  const { data, isLoading } = read;

  const save = useMutation({
    mutationFn: async (details: PaymentDetails) => {
      await sendStep<unknown>("/api/settings/payment-details", details, "PUT", answerLostWords("these details"), "The details were not saved.");
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: paymentDetailsQuery.queryKey }),
  });

  return (
    <div className="pastel-card p-6" data-testid="payment-details-card">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-lg bg-foreground/5 flex items-center justify-center">
          <Landmark className="w-4 h-4 text-foreground/70" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">How shops pay us</h2>
          <p className="text-xs text-foreground/70">
            Every shop sees these when it pays by transfer. {canEdit ? "" : "Only a super admin can change them."}
          </p>
        </div>
      </div>

      {isLoading ? (
        // The form with grey blocks for its fields holds the card's height until the details arrive.
        <PaymentDetailsForm saved={EMPTY_PAYMENT_DETAILS} canEdit={canEdit} save={save} loading />
      ) : !data ? (
        <LoadFailedLine what="the payment details" error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} />
      ) : (
        // A failed refresh keeps the form and what was typed in it, under the
        // line that says how old the saved values are. A new save gives a new
        // updated_at, so the form starts again from what was saved.
        <>
          <StaleLine read={read} what="the payment details" kept="settings" className="mb-3" />
          <PaymentDetailsForm key={data.updated_at ?? "unsaved"} saved={data.details} canEdit={canEdit} save={save} />
        </>
      )}
    </div>
  );
}

function PaymentDetailsForm({
  saved,
  canEdit,
  save,
  loading = false,
}: {
  saved: PaymentDetails;
  canEdit: boolean;
  save: UseMutationResult<void, Error, PaymentDetails>;
  loading?: boolean;
}) {
  const [form, setForm] = useState<PaymentDetails>(saved);
  const dirty = (Object.keys(form) as (keyof PaymentDetails)[]).some((k) => form[k] !== saved[k]);
  const valid = paymentDetailsSchema.safeParse(form);

  return (
    <form
      aria-busy={loading || undefined}
      className={cn("grid grid-cols-1 gap-3 md:grid-cols-2", loading && FIELDS_LOADING)}
      onSubmit={(e) => {
        e.preventDefault();
        if (valid.success) save.mutate(valid.data);
      }}
    >
      {FIELDS.map((f) => (
        <label key={f.key} className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-foreground">{f.label}</span>
          <input
            type="text"
            value={form[f.key]}
            disabled={!canEdit || loading}
            onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
            className="name-dir rounded-xl bg-white/80 px-3 py-1.5 text-sm ring-1 ring-foreground/10 outline-none focus:ring-foreground/30 disabled:opacity-60 dark:bg-white/10"
            data-testid={`payment-details-${f.key}`}
          />
          <span className="text-xs text-foreground/70">{f.hint}</span>
          {f.key === "support_whatsapp" && !loading && noCountryCode(form.support_whatsapp) && (
            <span className="text-xs text-[var(--ink-red)]">
              WhatsApp cannot open this number without 964.{" "}
              {canEdit && withCountryCode(form.support_whatsapp) !== null && (
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, support_whatsapp: withCountryCode(prev.support_whatsapp) ?? prev.support_whatsapp }))}
                  className="font-semibold underline underline-offset-2"
                >
                  Use {withCountryCode(form.support_whatsapp)}
                </button>
              )}
            </span>
          )}
        </label>
      ))}
      {canEdit && (
        <div className="md:col-span-2 flex items-center justify-end gap-3">
          {!loading && !valid.success && <span className="text-xs text-[var(--ink-red)]">{valid.error.issues[0]?.message}</span>}
          {save.isError && <span className="text-xs text-[var(--ink-red)]">{save.error.message}</span>}
          {save.isSuccess && !dirty && (
            <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-green)]">
              <Check className="w-3 h-3" />
              Saved
            </span>
          )}
          <button
            type="submit"
            disabled={loading || !dirty || !valid.success || save.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-foreground px-4 py-1.5 text-xs font-semibold text-background disabled:bg-foreground/10 disabled:text-foreground/60"
          >
            {save.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
            Save
          </button>
        </div>
      )}
    </form>
  );
}
