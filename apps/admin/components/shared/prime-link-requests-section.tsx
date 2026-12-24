"use client";

import { useState } from "react";
import { Check, Loader2, Lock, Truck } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { adminFetch } from "@/lib/admin-fetch";
import { answerLostWords } from "@/lib/answer-lost";
import { sendStep } from "@/lib/send-json";
import { useConsoleLang, useT, type ConsoleLang, type Translate } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { SHELL_READ, useAfterPageReads } from "@/hooks/use-after-page-reads";
import { useCan } from "@/hooks/use-admin-auth";
import type { AdminAction } from "@/types/admin";
import { primeMerchantKey } from "@scheniders/shared/prime-merchant-key";

/** One line in English and in Arabic. */
type Words = readonly [en: string, ar: string];

const outcomeSchema = z
  .enum([
    "not_linked",
    "shared_account",
    "needs_code",
    "needs_review",
    "code_locked",
    "choose_shop",
    "no_shop",
    "prime_down",
    "awaiting_approval",
    "login_taken",
    "create_failed",
  ])
  .nullable();

/** Another shop on the same Prime account, and how (F-01). */
const holderSchema = z.object({
  tenant_id: z.string(),
  business_name: z.string().nullable(),
  slug: z.string().nullable(),
  how: z.enum(["linked", "holds", "asked"]),
});
type PrimeHolder = z.infer<typeof holderSchema>;

/** A shop that typed wrong codes for the account in the last day, and how many (D-01). */
const wrongTriesSchema = z.object({
  tenant_id: z.string(),
  business_name: z.string().nullable(),
  slug: z.string().nullable(),
  wrong: z.number(),
});

const HOW: Record<PrimeHolder["how"], Words> = {
  linked: ["linked", "مربوط"],
  holds: ["proved it", "أثبت إنه إله"],
  asked: ["asked, not proved", "طلبه وما أثبته"],
};

/** The shortest reason the server takes: for sharing a proved account, and for any link the shop did not prove. */
const REASON_MIN_SHARE = 3;
const REASON_MIN_UNPROVEN = 10;

const primeRequestsSchema = z.object({
  requests: z.array(
    z.object({
      id: z.string(),
      tenant_id: z.string(),
      prime_phone: z.string(),
      created_at: z.string(),
      outcome: outcomeSchema,
      prime_login_id: z.string().nullable(),
      prime_name: z.string().nullable(),
      prime_shop_id: z.number().nullable(),
      prime_shops: z.array(z.object({ id: z.number(), name: z.string() })).nullable(),
      kind: z.enum(["existing", "new"]).default("existing"),
      new_name: z.string().nullish(),
      new_state: z.string().nullish(),
      new_login_id: z.string().nullish(),
      approved_at: z.string().nullish(),
      /** The account the shop proved with its WhatsApp code (D-01), or null. */
      code_verified_login: z.string().nullish(),
      /** The phone on the Prime account by its last two digits (07•• ••• ••67), or null when it has no mobile. */
      code_phone_masked: z.string().nullish(),
      holders: z.array(holderSchema).default([]),
      wrong_tries: z.array(wrongTriesSchema).default([]),
      /** Wrong tries lock this shop out of the account's codes (its own ten in a day, or thirty by all shops). */
      code_locked: z.boolean().default(false),
      tenants: z.object({ business_name: z.string(), slug: z.string() }).nullable(),
    }),
  ),
});
export type PrimeLinkRequest = z.infer<typeof primeRequestsSchema>["requests"][number];

const PRIME_REQUESTS_KEY = ["admin", "prime-link-requests"] as const;

/**
 * What the team does about each request, by why it is still open: one short
 * line, and behind "Why?" the whole of it when there is more to say.
 */
const WAITING_ON: Record<NonNullable<PrimeLinkRequest["outcome"]> | "unchecked", { line: Words; why?: Words }> = {
  not_linked: {
    line: ["Prime has not linked this account to our system. Ask Prime; it links by itself after.", "برايم ما ربط هذا الحساب بنظامنا بعد. اطلب من برايم، وبعدها يرتبط وحده."],
  },
  shared_account: {
    line: ["Another shop holds this Prime account.", "متجر ثاني ماخذ حساب برايم هذا."],
    why: ["Only a super admin can link this shop too, with a reason.", "بس السوبر أدمن يكدر يربط هذا المتجر هم، ويكتب السبب."],
  },
  needs_code: {
    line: ["Waiting for the shop to type its WhatsApp code.", "ننتظر المتجر يكتب رمز الواتساب."],
    why: ["Prime lists the account, and we sent the code to the phone on it.", "الحساب موجود عند برايم، ودزينا الرمز على الرقم اللي بيه."],
  },
  needs_review: {
    line: ["No code can reach it: the owner must be phoned first.", "ماكو رمز يوصله: لازم نتصل بصاحبه أول."],
    why: [
      "No WhatsApp code can reach this account (no mobile on it at Prime, or codes are off). A super admin phones the owner on the number on the Prime account, then approves with what they confirmed.",
      "ماكو رمز واتساب يوصل لهذا الحساب (ما بيه موبايل عند برايم، أو الرموز مطفية). السوبر أدمن يتصل بصاحبه على الرقم اللي بحساب برايم، وبعدها يوافق ويكتب شنو أكدوا.",
    ],
  },
  code_locked: {
    line: ["Too many wrong codes. No code goes out for a day.", "رموز غلط هواية. ما ينرسل رمز لمدة يوم."],
    why: [
      "Wrong WhatsApp codes were typed for this Prime account too many times (10 by this shop, or 30 by all shops), so no code goes to it for a day. A super admin should phone the number on the Prime account before linking.",
      "انكتبت رموز واتساب غلط لحساب برايم هذا مرات هواية (10 من هذا المتجر، أو 30 من كل المتاجر)، فما ينرسله رمز لمدة يوم. السوبر أدمن لازم يتصل بالرقم اللي بحساب برايم قبل ما يربط.",
    ],
  },
  choose_shop: { line: ["The shop is picking which Prime shop to send from.", "المتجر دا يختار من أي محل ببرايم يرسل."] },
  no_shop: { line: ["This Prime account has no active shop. Ask Prime to open one.", "حساب برايم هذا ما بيه محل فعّال. اطلب من برايم يفتح واحد."] },
  prime_down: { line: ["Prime is not answering. Retried every few minutes.", "برايم ما يجاوب. نعيد المحاولة كل كم دقيقة."] },
  awaiting_approval: { line: ["Wants a new Prime account. Approve to open it at Prime and link the shop.", "يريد حساب برايم جديد. وافق حتى ينفتح عند برايم ويرتبط المتجر."] },
  login_taken: { line: ["Prime has another merchant with this login. Waiting for the shop to pick another.", "برايم عنده تاجر ثاني بنفس اسم الدخول. ننتظر المتجر يختار غيره."] },
  create_failed: { line: ["Prime refused the new account. Sort it out with Prime, then approve again.", "برايم رفض الحساب الجديد. حلها ويا برايم، وبعدها وافق مرة ثانية."] },
  unchecked: { line: ["Being checked with Prime.", "دا نفحصه ويا برايم."] },
};

/** Another shop holds the account: a live link, or a proof (an unproved ask holds nothing). */
function heldElsewhere(req: PrimeLinkRequest): boolean {
  return req.outcome === "shared_account" || req.holders.some((h) => h.how !== "asked");
}

/** The server asks staff to write why for an existing account another shop holds, or one the shop did not prove. */
function needsReason(req: PrimeLinkRequest): boolean {
  return req.kind === "existing" && (heldElsewhere(req) || !proved(req));
}

/** The shop's code proved the very account the last check found (the server's rule, by the same key). */
function proved(req: PrimeLinkRequest): boolean {
  return (
    !!req.code_verified_login && !!req.prime_login_id && primeMerchantKey(req.code_verified_login) === primeMerchantKey(req.prime_login_id)
  );
}

/** Wrong codes locked this shop out of the account for a day (its own 10, or 30 by all shops): the server's lock, or the request says so. */
function codeLocked(req: PrimeLinkRequest): boolean {
  return req.outcome === "code_locked" || req.code_locked;
}

/**
 * What only a super admin (override_prime_link) may approve: sharing an
 * account another shop holds, and every link the shop did not prove with its
 * code (D-01 rest), named by why: its codes are locked by wrong tries
 * (whatever the outcome says), no code can reach it (needs_review), or a
 * code can still reach it. The server decides the same, from its own staff list.
 */
function needsOverride(req: PrimeLinkRequest): "share" | "locked" | "review" | "code" | null {
  if (req.kind !== "existing") return null;
  if (heldElsewhere(req)) return "share";
  if (proved(req)) return null;
  if (codeLocked(req)) return "locked";
  return req.outcome === "needs_review" ? "review" : "code";
}

/** What a blocked staff member reads: why only a super admin may approve this one. */
const SUPER_ADMIN_ONLY: Record<NonNullable<ReturnType<typeof needsOverride>>, Words> = {
  share: ["Only a super admin can link a second shop to this account.", "بس السوبر أدمن يكدر يربط متجر ثاني بهذا الحساب."],
  locked: [
    "Wrong codes locked this shop out of the account's codes. Only a super admin can link it, after phoning the number on the Prime account.",
    "الرموز الغلط قفلت رموز الحساب على هذا المتجر. بس السوبر أدمن يكدر يربطه، بعد ما يتصل بالرقم اللي بحساب برايم.",
  ],
  review: [
    "The shop has not proved this account, and no WhatsApp code can reach it. Only a super admin can link it, after phoning the number on the Prime account.",
    "المتجر ما أثبت إن الحساب إله، وماكو رمز واتساب يوصله. بس السوبر أدمن يكدر يربطه، بعد ما يتصل بالرقم اللي بحساب برايم.",
  ],
  code: [
    "The shop can still prove this account with its WhatsApp code. Only a super admin can link it without the code.",
    "المتجر بعده يكدر يثبت الحساب برمز الواتساب. بس السوبر أدمن يكدر يربطه بلا رمز.",
  ],
};

/** The reason a super admin writes for a link the shop did not prove: who they reached, on which number. */
function unprovenPlaceholder(req: PrimeLinkRequest, t: Translate): string {
  return req.code_phone_masked
    ? t(
        `Who answered on the Prime account's number (${req.code_phone_masked}), and what did they confirm? (needed, ${REASON_MIN_UNPROVEN}+ characters)`,
        `منو رد على رقم حساب برايم (\u2066${req.code_phone_masked}\u2069)، وشنو أكد؟ (لازم، ${REASON_MIN_UNPROVEN} حروف أو أكثر)`,
      )
    : t(
        `The Prime account has no mobile: who did you reach for its owner, and what did they confirm? (needed, ${REASON_MIN_UNPROVEN}+ characters)`,
        `حساب برايم ما بيه موبايل: ويا منو حچيت عن صاحبه، وشنو أكد؟ (لازم، ${REASON_MIN_UNPROVEN} حروف أو أكثر)`,
      );
}

/** "10 wrong codes in the last day: W (8), X (2)." */
function wrongTriesLine(req: PrimeLinkRequest, lang: ConsoleLang): string {
  const total = req.wrong_tries.reduce((sum, w) => sum + w.wrong, 0);
  const shops = req.wrong_tries.map((w) => `${w.business_name ?? w.slug ?? w.tenant_id} (${w.wrong})`).join(lang === "ar" ? "، " : ", ");
  if (lang === "ar") return `${total} رمز غلط بآخر يوم${shops ? `، كتبهم ${shops}` : ""}.`;
  return `${total} wrong codes in the last day${shops ? `, typed by ${shops}` : ""}.`;
}

/** A new account Prime has not refused and we have approved: the cron is opening it. */
function creating(req: PrimeLinkRequest): boolean {
  return req.kind === "new" && req.approved_at != null && req.outcome !== "login_taken" && req.outcome !== "create_failed";
}

/** What Prime itself must be asked for: any staff member may write to Prime. */
const ASK_PRIME = new Set<PrimeLinkRequest["outcome"]>(["not_linked", "no_shop"]);
/** Asks no code can settle: staff must act, and `needsOverride` says who. */
const STAFF_DECIDES = new Set<PrimeLinkRequest["outcome"]>(["shared_account", "needs_review", "code_locked"]);

/**
 * Whose move a request is: this login's, a super admin's, or the shop's and
 * Prime's (a code to type, a shop to pick, Prime not answering). The bell
 * counts only the first.
 */
export function primeWaitsOn(req: PrimeLinkRequest, can: (action: AdminAction) => boolean): "me" | "super_admin" | "others" {
  const us = can("link_prime") ? "me" : "others";
  if (req.kind === "new") return req.outcome === "awaiting_approval" || req.outcome === "create_failed" ? us : "others";
  if (ASK_PRIME.has(req.outcome)) return us;
  if (STAFF_DECIDES.has(req.outcome) || heldElsewhere(req) || codeLocked(req)) return can("override_prime_link") ? "me" : "super_admin";
  return "others";
}

/** Shops whose Prime link is not made yet; refreshed every minute. */
export function usePrimeLinkRequests() {
  return useQuery({
    queryKey: PRIME_REQUESTS_KEY,
    meta: SHELL_READ,
    enabled: useAfterPageReads(),
    queryFn: async (): Promise<PrimeLinkRequest[]> => {
      const res = await adminFetch("/api/prime-link-requests");
      if (!res.ok) throw new Error(`Prime link requests failed: ${res.status}`);
      return primeRequestsSchema.parse(await res.json()).requests;
    },
    refetchInterval: 60_000,
  });
}

/**
 * The Prime requests the bell unfolds (Fermi A3). Most shops link themselves; what is left
 * here waits on Prime or on us. «Approve» links a shop to the Prime account
 * the merchant app found, with a shop picked when the account has several.
 * Each row names the other shops already on the account (F-01), the phone
 * on the Prime account by its last two digits (so staff check the number
 * they phone is the account's), and for an account whose codes are locked,
 * the shops that typed the wrong codes. Linking a shop to an account another
 * shop holds, or any link the shop did not prove with its code, is for super
 * admins, with a written reason (10 characters or more for an unproven one);
 * support staff see the request, and in place of Approve a control that says
 * a super admin approves it.
 */
export function PrimeLinkRequestsSection({ requests }: { requests: PrimeLinkRequest[] }) {
  const queryClient = useQueryClient();
  const can = useCan();
  const t = useT();
  const lang = useConsoleLang();
  const say = (words: Words) => t(words[0], words[1]);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const approve = useMutation({
    mutationFn: async ({ id, shopId, reason }: { id: string; shopId: number | null; reason: string | null }) => {
      await sendStep<unknown>(
        `/api/prime-link-requests/${id}`,
        { ...(shopId ? { shopId } : {}), ...(reason ? { reason } : {}) },
        "POST",
        answerLostWords(t("the Prime link requests", "طلبات ربط برايم"), lang),
        t("The request was not approved.", "ما صارت الموافقة على الطلب."),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: PRIME_REQUESTS_KEY }),
  });

  if (requests.length === 0) return null;

  return (
    <div className="divide-y divide-[var(--card-border)]" data-testid="prime-link-requests">
      {requests.map((req) => {
        const shops = req.prime_shops ?? [];
        const shopId = req.prime_shop_id ?? picked[req.id] ?? null;
        const fresh = req.kind === "new" && (req.outcome === "awaiting_approval" || req.outcome === "create_failed");
        const shared = req.kind === "existing" && heldElsewhere(req);
        const override = needsOverride(req);
        const blocked = override !== null && !can("override_prime_link");
        const asksReason = needsReason(req);
        const reasonMin = proved(req) ? REASON_MIN_SHARE : REASON_MIN_UNPROVEN;
        const reason = (reasons[req.id] ?? "").trim();
        const approvable = req.kind === "new" ? fresh : req.prime_login_id !== null && (shopId !== null || shops.length > 1);
        const canApprove = approvable && !blocked;
        const waiting = WAITING_ON[req.outcome ?? "unchecked"];
        const why = [creating(req) ? undefined : waiting.why, blocked && override ? SUPER_ADMIN_ONLY[override] : undefined].flatMap((line) => (line ? [say(line)] : []));
        const busy = approve.isPending && approve.variables?.id === req.id;
        return (
          <div key={req.id} className="flex items-start gap-3 px-4 py-3">
            <span className="mt-0.5 text-[var(--ink-blue)]"><Truck className="w-3.5 h-3.5" /></span>
            <div className="flex-1 min-w-0">
              <p className="truncate text-[13px] font-semibold text-foreground name-dir" title={req.tenants?.business_name ?? req.tenant_id}>{req.tenants?.business_name ?? req.tenant_id}</p>
              {req.kind === "new" ? (
                <p className="text-xs text-foreground/70 tabular-nums mt-0.5">
                  {t("New Prime account", "حساب برايم جديد")}: {req.new_name} · {t("login", "اسم الدخول")} {req.new_login_id} · {req.prime_phone} · {req.new_state}
                </p>
              ) : (
              <p className="text-xs text-foreground/70 tabular-nums mt-0.5">
                {t("Prime account", "حساب برايم")} {req.prime_phone}
                {req.prime_name ? ` · ${req.prime_name}` : ""}
                {req.prime_login_id && req.prime_login_id !== req.prime_phone ? ` (${req.prime_login_id})` : ""}
                {req.prime_login_id && (
                  <span data-testid="prime-link-code-phone">
                    {" · "}
                    {req.code_phone_masked ? t("phone on the account", "الرقم بالحساب") : t("no mobile on the account", "ماكو موبايل بالحساب")}
                    {/* The half-hidden number keeps its own order inside an Arabic line. */}
                    {req.code_phone_masked && <> <bdi>{req.code_phone_masked}</bdi></>}
                  </span>
                )}
              </p>
              )}
              <p className="text-xs font-medium text-foreground mt-1">
                {creating(req) ? t("Approved. Opening the Prime account and linking the shop within minutes.", "انوافق عليه. دا ينفتح حساب برايم ويرتبط المتجر خلال دقايق.") : say(waiting.line)}
              </p>
              {req.holders.length > 0 && (
                <p className="text-xs text-foreground mt-1" data-testid="prime-link-holders">
                  {t("Also on this Prime account:", "هم على حساب برايم هذا:")}{" "}
                  {req.holders.map((h, i) => (
                    <span key={`${h.tenant_id}-${h.how}`}>
                      {i > 0 ? t(", ", "، ") : ""}
                      <span className="name-dir font-medium">{h.business_name ?? h.slug ?? h.tenant_id}</span> ({say(HOW[h.how])})
                    </span>
                  ))}
                </p>
              )}
              {req.kind === "existing" && req.prime_login_id && (
                <p className="text-xs text-foreground/70 mt-1">
                  {proved(req)
                    ? t("The shop proved this account with the WhatsApp code.", "المتجر أثبت إن الحساب إله برمز الواتساب.")
                    : t("The shop has not proved this account with a code.", "المتجر ما أثبت الحساب برمز بعد.")}
                </p>
              )}
              {req.kind === "existing" && codeLocked(req) && req.wrong_tries.length > 0 && (
                <p className="text-xs text-foreground mt-1" data-testid="prime-link-wrong-tries">
                  {wrongTriesLine(req, lang)}
                </p>
              )}
              {why.length > 0 && (
                <details className="mt-1 text-xs text-foreground/70">
                  <summary className="w-fit cursor-pointer font-semibold text-foreground underline underline-offset-2">{t("Why?", "ليش؟")}</summary>
                  {why.map((line) => (
                    <p key={line} className="mt-1">
                      {line}
                    </p>
                  ))}
                </details>
              )}
              {canApprove && asksReason && (
                <textarea
                  aria-label={t("Why approve", "ليش توافق")}
                  value={reasons[req.id] ?? ""}
                  onChange={(e) => setReasons((r) => ({ ...r, [req.id]: e.target.value }))}
                  maxLength={500}
                  rows={3}
                  placeholder={shared && proved(req) ? t("Why may this shop share the account? (needed)", "ليش يصير هذا المتجر يشارك الحساب؟ (لازم)") : unprovenPlaceholder(req, t)}
                  className="mt-1.5 w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1 text-xs text-foreground"
                />
              )}
              {req.prime_login_id && req.prime_shop_id === null && shops.length > 1 && (
                <select
                  aria-label={t("Prime shop", "محل برايم")}
                  value={picked[req.id] ?? ""}
                  onChange={(e) => setPicked((p) => ({ ...p, [req.id]: Number(e.target.value) }))}
                  className="mt-1.5 w-full rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 py-1 text-xs text-foreground"
                >
                  <option value="" disabled>{t("Pick the Prime shop", "اختار محل برايم")}</option>
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                  ))}
                </select>
              )}
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-xs text-foreground/70">{formatWhen(req.created_at, new Date(), lang)}</span>
                {canApprove && (
                  <button
                    type="button"
                    onClick={() =>
                      approve.mutate({
                        id: req.id,
                        shopId: fresh || req.prime_shop_id !== null ? null : shopId,
                        reason: asksReason ? reason : null,
                      })
                    }
                    disabled={busy || (!fresh && shopId === null) || (asksReason && reason.length < reasonMin)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-semibold text-background hover:bg-foreground/85 disabled:bg-foreground/10 disabled:text-foreground/60"
                  >
                    {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                    {t("Approve", "وافق")}
                  </button>
                )}
                {approvable && blocked && (
                  <button
                    type="button"
                    disabled
                    title={t("Only a super admin can approve this link", "بس السوبر أدمن يوافق على هذا الربط")}
                    data-testid="prime-link-super-admin"
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-2.5 py-1.5 text-xs font-semibold text-foreground/70 disabled:opacity-100"
                  >
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    {t("Super admin approves", "السوبر أدمن يوافق")}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {approve.isError && <p className="px-4 pb-3 text-xs text-[var(--ink-red)]">{approve.error.message}</p>}
    </div>
  );
}
