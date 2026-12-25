"use client";

import { useState } from "react";
import { Eye, EyeOff, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { Button, Textarea } from "@scheniders/ui";
import { Switch } from "@scheniders/ui/switch";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { formatIraqiPhoneDisplay } from "@scheniders/shared";
import type { ShopperQuestion } from "@/hooks/use-shopper-messages";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/baghdad-date";

const MAX_ANSWER = 800;

/** One question: who asked about what, and the answer or the box for it. */
export function QuestionCard({
    question: q,
    canEdit,
    busy,
    onAnswer,
    onShow,
    onSend,
    onRemove,
}: {
    question: ShopperQuestion;
    canEdit: boolean;
    busy: boolean;
    /** Resolves once saved, so the WhatsApp step only follows a saved answer. */
    onAnswer: (answer: string, isPublic: boolean) => Promise<boolean>;
    onShow: (isPublic: boolean) => void;
    onSend: (answer: string) => void;
    onRemove: () => void;
}) {
    const { t } = useLanguage();
    const [editing, setEditing] = useState(false);
    const [text, setText] = useState(q.answer ?? "");
    const [isPublic, setIsPublic] = useState(q.answer === null ? true : q.is_public);
    const writing = canEdit && (q.answer === null || editing);
    const answer = text.trim();

    async function save(send: boolean): Promise<void> {
        if (!answer) return;
        if (!(await onAnswer(answer, isPublic))) return;
        setEditing(false);
        if (send) onSend(answer);
    }

    return (
        <li className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
                {q.product?.image_url ? (
                    <ThumbImg size={56} src={q.product.image_url} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg object-cover" />
                ) : (
                    <span className="size-14 shrink-0 rounded-lg bg-muted" />
                )}
                <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span className="min-w-0 truncate font-semibold">{q.product?.name ?? t("shopperMsgs.q.productGone")}</span>
                        <bdi dir="ltr">{formatBaghdadDate(q.created_at)}</bdi>
                        {q.phone && <bdi dir="ltr" className="tabular-nums">{formatIraqiPhoneDisplay(q.phone)}</bdi>}
                    </p>
                    <p dir="auto" className="mt-1 text-left whitespace-pre-line text-base font-bold text-foreground">{q.question}</p>
                </div>
                {canEdit && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="-my-1 -me-2 px-2.5"
                        aria-label={t("shopperMsgs.delete")}
                        disabled={busy}
                        onClick={() => { if (window.confirm(t("shopperMsgs.deleteConfirm"))) onRemove(); }}
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                )}
            </div>

            {writing ? (
                <div className="mt-3">
                    <Textarea
                        dir="auto"
                        rows={2}
                        value={text}
                        maxLength={MAX_ANSWER}
                        aria-label={t("shopperMsgs.q.placeholder")}
                        placeholder={t("shopperMsgs.q.placeholder")}
                        onChange={(e) => setText(e.target.value)}
                        className="text-base"
                    />
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Button variant="primary" size="sm" disabled={busy || !answer} onClick={() => void save(false)}>
                            {t("shopperMsgs.q.save")}
                        </Button>
                        {q.phone && (
                            <Button variant="outline" size="sm" className="border border-border" disabled={busy || !answer} onClick={() => void save(true)}>
                                <MessageCircle className="h-4 w-4" />
                                {t("shopperMsgs.q.saveSend")}
                            </Button>
                        )}
                        {editing && (
                            <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setText(q.answer ?? ""); setIsPublic(q.is_public); }}>
                                {t("shopperMsgs.q.cancel")}
                            </Button>
                        )}
                        <label className="ms-auto flex min-h-9 cursor-pointer items-center gap-2 text-sm text-foreground">
                            {t("shopperMsgs.q.show")}
                            <Switch checked={isPublic} onCheckedChange={setIsPublic} />
                        </label>
                    </div>
                </div>
            ) : q.answer !== null ? (
                <div className="mt-3 rounded-xl bg-muted/60 p-3">
                    <p dir="auto" className="text-left whitespace-pre-line text-sm text-foreground">{q.answer}</p>
                    <div className="-ms-4 mt-1 flex flex-wrap items-center">
                        <Button
                            variant="ghost"
                            size="sm"
                            aria-pressed={q.is_public}
                            disabled={!canEdit || busy}
                            onClick={() => onShow(!q.is_public)}
                        >
                            {q.is_public ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                            {t(q.is_public ? "shopperMsgs.q.shown" : "shopperMsgs.q.hidden")}
                        </Button>
                        {canEdit && (
                            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                                <Pencil className="h-4 w-4" />
                                {t("shopperMsgs.q.edit")}
                            </Button>
                        )}
                        {q.phone && (
                            <Button variant="ghost" size="sm" onClick={() => onSend(q.answer ?? "")}>
                                <MessageCircle className="h-4 w-4" />
                                {t("shopperMsgs.fromWhatsApp")}
                            </Button>
                        )}
                    </div>
                </div>
            ) : null}
        </li>
    );
}
