"use client";

import { useState } from "react";
import { Copy, MessageCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { Dialog, DialogClose, DialogDescription, DialogTitle } from "@scheniders/ui";
import { DialogWindowContent } from "@scheniders/ui/dialog";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePrimeContacts, type PrimeContactsView } from "@/hooks/use-prime-contacts";
import { useStoreName } from "@/hooks/use-store-name";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { PRIME_CONTACTS_MAX, PRIME_CONTACT_NAME_MAX, PRIME_PICKUP_MESSAGE_MAX, primePickupMessage } from "@/lib/prime/pickup";
import { formatCount } from "@/lib/utils";

const field =
    "rounded-xl border border-[#E7E5E4] bg-white px-3 text-sm text-foreground outline-none transition-colors focus:border-[#315EA8] dark:border-white/10 dark:bg-white/5";
const quiet =
    "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-[#E7E5E4] px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-[#F5F3EF] dark:border-white/10 dark:hover:bg-white/10";
const strong = "inline-flex h-10 items-center justify-center rounded-full bg-[var(--ink)] px-5 text-[13px] font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-[var(--ink)]";

/**
 * The store's Prime numbers and a ready pickup message with today's facts,
 * sent from the merchant's own WhatsApp or copied. Administrators change the
 * numbers and the wording; the message sent once can be edited by anyone.
 */
export function PrimePickupDialog({ waiting, admin, onClose }: { waiting: { parcels: number; cash: number }; admin: boolean; onClose: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const contacts = usePrimeContacts(true);
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogWindowContent data-prime-pickup-dialog className="left-1/2 top-1/2 flex max-h-[min(760px,92vh)] w-[min(620px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-[26px] shadow-2xl">
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--card-border)] px-6 py-4">
                    <div className="min-w-0">
                        <DialogTitle className="text-[17px] font-bold text-foreground">{t("prime.pickup.title")}</DialogTitle>
                        <DialogDescription dir={dir} className="text-left text-[13px] text-muted">
                            {t("prime.pickup.intro")}
                        </DialogDescription>
                    </div>
                    <DialogClose aria-label={t("common.close")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/10">
                        <X className="h-[18px] w-[18px]" aria-hidden="true" />
                    </DialogClose>
                </header>
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-5">
                    {contacts.data ? (
                        <PickupBody saved={contacts.data} save={contacts.save} waiting={waiting} admin={admin} />
                    ) : contacts.isError ? (
                        <p dir={dir} className="text-left text-sm text-muted">
                            {t("prime.page.loadFailed")}
                        </p>
                    ) : (
                        <div className="h-48 animate-pulse rounded-2xl bg-black/[0.03] dark:bg-white/5" aria-busy="true" />
                    )}
                </div>
            </DialogWindowContent>
        </Dialog>
    );
}

function PickupBody({ saved, save, waiting, admin }: { saved: PrimeContactsView; save: (next: PrimeContactsView) => Promise<boolean>; waiting: { parcels: number; cash: number }; admin: boolean }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { tenantId } = useAuth();
    const shop = useStoreName(tenantId);
    const [editing, setEditing] = useState(admin && saved.contacts.length === 0);
    const template = saved.message ?? t("prime.pickup.template");
    const ready = primePickupMessage(template, { count: String(waiting.parcels), cash: formatCount(Math.round(waiting.cash)), shop: shop.data ?? "" });
    // What the merchant typed over the ready message, for this time only.
    const [typed, setTyped] = useState<string | null>(null);
    const message = typed ?? ready;

    if (editing) return <PickupForm saved={saved} template={template} save={save} onDone={() => setEditing(false)} />;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(message);
            toast.success(t("prime.pickup.copied"));
        } catch {
            toast.error(t("prime.calls.copyFailed"));
        }
    };

    return (
        <div className="flex flex-col gap-5">
            <label className="flex flex-col gap-2 text-left text-[13px] font-semibold text-foreground">
                {t("prime.pickup.message")}
                <textarea dir="auto" rows={4} maxLength={PRIME_PICKUP_MESSAGE_MAX} value={message} onChange={(e) => setTyped(e.target.value)} className={`${field} field-sizing-content max-h-60 min-h-28 py-3 font-normal leading-relaxed`} />
            </label>
            <div className="flex flex-col">
                <div className="flex items-center justify-between gap-3 pb-2">
                    <h3 className="text-[13px] font-semibold text-foreground">{t("prime.pickup.numbers")}</h3>
                    {admin && (
                        <button type="button" data-prime-contacts-edit onClick={() => setEditing(true)} className={quiet}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("prime.pickup.edit")}
                        </button>
                    )}
                </div>
                {saved.contacts.length === 0 && (
                    <p dir={dir} className="text-left text-[13px] text-muted">
                        {t(admin ? "prime.pickup.noNumbers" : "prime.pickup.noNumbersMember")}
                    </p>
                )}
                <ul className="flex flex-col">
                    {saved.contacts.map((c, i) => (
                        <li key={`${c.phone}-${i}`} data-prime-contact={c.phone} className="flex min-h-14 items-center gap-3 border-t border-[#F0EDE7] first:border-t-0 dark:border-white/10">
                            <span className="min-w-0 flex-1 text-left">
                                <b dir="auto" className="block truncate text-left text-sm text-foreground">
                                    {c.name}
                                </b>
                                <span className="text-[13px] tabular-nums text-muted">{c.phone}</span>
                            </span>
                            <button type="button" disabled={!message.trim()} onClick={() => openWhatsAppChat(c.phone, message, t)} className={`${quiet} text-[#165C39] disabled:opacity-50 dark:text-emerald-300`}>
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("prime.pickup.whatsapp")}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
            <button type="button" onClick={() => void copy()} disabled={!message.trim()} className={`${quiet} h-10 self-start`}>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {t("prime.pickup.copy")}
            </button>
        </div>
    );
}

function PickupForm({ saved, template, save, onDone }: { saved: PrimeContactsView; template: string; save: (next: PrimeContactsView) => Promise<boolean>; onDone: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [rows, setRows] = useState(() => (saved.contacts.length > 0 ? saved.contacts : (["branch", "driver", "accounts"] as const).map((id) => ({ name: t(`prime.pickup.name.${id}`), phone: "" }))));
    const [text, setText] = useState(template);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const change = (index: number, next: Partial<(typeof rows)[number]>) => setRows((now) => now.map((row, i) => (i === index ? { ...row, ...next } : row)));

    const submit = async () => {
        // A row without a number is one the store does not have; it is not an error.
        const contacts = rows.filter((r) => r.phone.trim() !== "");
        const wording = text.trim();
        setBusy(true);
        setProblem(null);
        try {
            const ok = await save({ contacts, message: wording === "" || wording === t("prime.pickup.template") ? null : wording });
            if (!ok) return setProblem(t("prime.pickup.badNumber"));
            toast.success(t("prime.pickup.saved"));
            onDone();
        } catch {
            setProblem(t("prime.pickup.saveFailed"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
                e.preventDefault();
                void submit();
            }}
        >
            <fieldset className="flex flex-col gap-2">
                <legend className="pb-2 text-[13px] font-semibold text-foreground">{t("prime.pickup.numbers")}</legend>
                {rows.map((row, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_36px] items-center gap-2">
                        <input dir="auto" value={row.name} maxLength={PRIME_CONTACT_NAME_MAX} onChange={(e) => change(i, { name: e.target.value })} aria-label={t("prime.pickup.contactName")} placeholder={t("prime.pickup.contactName")} className={`${field} h-11`} />
                        <input type="tel" value={row.phone} maxLength={24} onChange={(e) => change(i, { phone: e.target.value })} aria-label={t("prime.pickup.contactPhone")} placeholder="07XX XXX XXXX" className={`${field} h-11 tabular-nums`} />
                        <button type="button" onClick={() => setRows((now) => now.filter((_, j) => j !== i))} aria-label={t("prime.pickup.remove")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-black/[0.04] hover:text-[#B42318] dark:hover:bg-white/10">
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>
                ))}
                {rows.length < PRIME_CONTACTS_MAX && (
                    <button type="button" onClick={() => setRows((now) => [...now, { name: "", phone: "" }])} className={`${quiet} self-start`}>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("prime.pickup.add")}
                    </button>
                )}
            </fieldset>
            <label className="flex flex-col gap-2 text-left text-[13px] font-semibold text-foreground">
                {t("prime.pickup.wording")}
                <textarea dir="auto" rows={4} maxLength={PRIME_PICKUP_MESSAGE_MAX} value={text} onChange={(e) => setText(e.target.value)} className={`${field} field-sizing-content max-h-60 min-h-28 py-3 font-normal leading-relaxed`} />
                <span dir={dir} className="text-left text-xs font-normal text-muted">
                    {t("prime.pickup.wordingHint")}
                </span>
            </label>
            {problem && (
                <p role="alert" dir={dir} className="text-left text-[13px] font-semibold text-[#B42318] dark:text-rose-300">
                    {problem}
                </p>
            )}
            <div className="flex gap-2">
                <button type="submit" disabled={busy} className={strong}>
                    {t(busy ? "prime.pickup.saving" : "prime.pickup.save")}
                </button>
                <button type="button" onClick={onDone} className={`${quiet} h-10`}>
                    {t("prime.page.cancel")}
                </button>
            </div>
        </form>
    );
}
