"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { normalizeArabic } from "@scheniders/shared";
import { MessageLane } from "@/components/store-engagement/message-lane";
import { QuestionCard } from "@/components/store-engagement/question-card";
import { WishCard } from "@/components/store-engagement/wish-card";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import {
    useQuestionsSwitchedOn,
    useShopperMessageActions,
    useShopperQuestions,
    useShopperWishes,
} from "@/hooks/use-shopper-messages";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { groupWishes } from "@/lib/wish-groups";

export default function ShopperMessagesPage() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { can } = usePermission();
    const canEdit = can("products.edit");
    const questions = useShopperQuestions();
    const wishes = useShopperWishes();
    const { data: questionsOn } = useQuestionsSwitchedOn();
    const { answer, show, closeWishes, remove, busy } = useShopperMessageActions();
    const [questionView, setQuestionView] = useState<"waiting" | "answered">("waiting");
    const [wishView, setWishView] = useState<"open" | "done">("open");

    const allQuestions = questions.data ?? [];
    const waiting = allQuestions.filter((q) => q.answer === null);
    const answered = allQuestions.filter((q) => q.answer !== null);
    const shownQuestions = questionView === "waiting" ? waiting : answered;

    const { open, done } = useMemo(() => {
        const all = wishes.data ?? [];
        return { open: groupWishes(all.filter((w) => w.handled_at === null)), done: groupWishes(all.filter((w) => w.handled_at !== null)) };
    }, [wishes.data]);
    const shownWishes = wishView === "open" ? open : done;

    const onError = () => toast.error(t("shopperMsgs.actionFailed"));
    const stateOf = (q: { isLoading: boolean; isError: boolean }) =>
        q.isLoading ? { text: t("shopperMsgs.loading"), failed: false } : q.isError ? { text: t("shopperMsgs.error"), failed: true } : null;

    return (
        <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6">
            <header className="mb-6">
                <h1 className="text-2xl font-bold text-foreground max-md:sr-only">{t("shopperMsgs.title")}</h1>
                <p dir={dir} className="mt-1 text-left text-sm text-muted-foreground">{t("shopperMsgs.subtitle")}</p>
            </header>

            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[3fr_2fr]">
                <MessageLane
                    title={t("shopperMsgs.q.title")}
                    notice={
                        questionsOn === false ? (
                            <p className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted p-3 text-sm text-foreground">
                                <span dir={dir} className="text-left">{t("shopperMsgs.q.off")}</span>
                                <Link href="/store/edit?screen=finding" className="font-semibold underline underline-offset-4">{t("shopperMsgs.q.openEditor")}</Link>
                            </p>
                        ) : null
                    }
                    views={[
                        { key: "waiting", label: t("shopperMsgs.q.waiting"), count: waiting.length },
                        { key: "answered", label: t("shopperMsgs.q.answered"), count: answered.length },
                    ]}
                    view={questionView}
                    onView={setQuestionView}
                    state={stateOf(questions)}
                    empty={shownQuestions.length > 0 ? null : t(questionView === "waiting" ? "shopperMsgs.q.emptyWaiting" : "shopperMsgs.q.emptyAnswered")}
                >
                    {shownQuestions.map((q) => (
                        <QuestionCard
                            key={q.id}
                            question={q}
                            canEdit={canEdit}
                            busy={busy}
                            onAnswer={(text, isPublic) =>
                                answer.mutateAsync({ id: q.id, answer: text, isPublic }).then(
                                    () => true,
                                    () => { onError(); return false; },
                                )
                            }
                            onShow={(isPublic) => show.mutate({ id: q.id, isPublic }, { onError })}
                            onSend={(text) => {
                                if (!q.phone) return;
                                const product = q.product?.name ?? t("shopperMsgs.q.productGone");
                                openWhatsAppChat(q.phone, t("shopperMsgs.q.waText", { product, question: q.question, answer: text }), t);
                            }}
                            onRemove={() => remove.mutate({ ids: [q.id], from: "product_questions" }, { onError })}
                        />
                    ))}
                </MessageLane>

                <MessageLane
                    title={t("shopperMsgs.w.title")}
                    views={[
                        { key: "open", label: t("shopperMsgs.w.open"), count: open.length },
                        { key: "done", label: t("shopperMsgs.w.done"), count: done.length },
                    ]}
                    view={wishView}
                    onView={setWishView}
                    state={stateOf(wishes)}
                    empty={shownWishes.length > 0 ? null : t(wishView === "open" ? "shopperMsgs.w.emptyOpen" : "shopperMsgs.w.emptyDone")}
                >
                    {shownWishes.map((group) => (
                        <WishCard
                            key={normalizeArabic(group[0].wanted)}
                            wishes={group}
                            canEdit={canEdit}
                            busy={busy}
                            onTell={(w) => {
                                if (!w.phone) return;
                                // Told means done: the next person to tell comes up by itself.
                                openWhatsAppChat(w.phone, t("shopperMsgs.w.waText", { wanted: w.wanted }), t, () => {
                                    if (canEdit) closeWishes.mutate({ ids: [w.id], done: true }, { onError });
                                });
                            }}
                            onDone={(isDone) => closeWishes.mutate({ ids: group.map((w) => w.id), done: isDone }, { onError })}
                            onRemove={() => remove.mutate({ ids: group.map((w) => w.id), from: "product_wishes" }, { onError })}
                        />
                    ))}
                </MessageLane>
            </div>
        </div>
    );
}
