"use client";

// The browser half of `product_questions`: the list, the form, and the
// shopper's own question kept on this phone until its answer shows.

import { useEffect, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { ProductQuestion } from "./_types";
import { FindingForm, type FindingSent } from "./helpers/finding-form";
import { findingString, type FindingString } from "./helpers/finding-strings";
import { MaterialIcon, Section } from "./helpers/primitives";
import { readingRowClass, readingTextClass } from "./helpers/reading";
import { ShelfHeading } from "./helpers/shelf-heading";
import { cn, PRESSABLE } from "./helpers/utils";
import { useVoice } from "./helpers/voice";

const SHOWN_AT_FIRST = 3;
/** Most of this phone's waiting questions kept for one product. */
const KEPT = 3;

interface Waiting {
  id: string;
  text: string;
}

const storageKey = (productId: string): string => `fm_q_${productId}`;

function readWaiting(productId: string): Waiting[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(productId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (w): w is Waiting => typeof w === "object" && w !== null && typeof w.id === "string" && typeof w.text === "string",
    );
  } catch {
    // Storage blocked or unreadable: the note is a courtesy, the question is sent.
    return [];
  }
}

function writeWaiting(productId: string, waiting: Waiting[]): void {
  try {
    if (waiting.length === 0) localStorage.removeItem(storageKey(productId));
    else localStorage.setItem(storageKey(productId), JSON.stringify(waiting));
  } catch {
    // Same: nothing is lost but the note.
  }
}

const CARD_STYLE = {
  backgroundColor: "var(--bk-surface, #ffffff)",
  border: "1px solid var(--bk-divider, rgb(26 26 26 / 0.12))",
  borderRadius: "var(--bk-radius-card, 1rem)",
} as const;

export function ProductQuestionsClient({
  title,
  tenantId,
  productId,
  questions,
  locale,
}: {
  title: string;
  tenantId: string;
  productId: string;
  questions: ProductQuestion[];
  locale: LocaleCode;
}) {
  const [all, setAll] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [waiting, setWaiting] = useState<Waiting[]>([]);

  useEffect(() => {
    const answered = new Set(questions.map((q) => q.id));
    const kept = readWaiting(productId);
    const still = kept.filter((w) => !answered.has(w.id));
    if (still.length !== kept.length) writeWaiting(productId, still);
    setWaiting(still);
  }, [productId, questions]);

  function onSent(sent: FindingSent): void {
    const next = [{ id: sent.id ?? crypto.randomUUID(), text: sent.text }, ...waiting].slice(0, KEPT);
    writeWaiting(productId, next);
    setWaiting(next);
    setSentCount((n) => n + 1);
  }

  const shown = all ? questions : questions.slice(0, SHOWN_AT_FIRST);
  const side = readingTextClass(locale);
  const voice = useVoice();
  const say = (key: FindingString) => voice(findingString(key, locale));
  return (
    <Section density="dense" data-product-questions>
      <ShelfHeading title={title} locale={locale} />
      {/* On a computer the answers and the form stand side by side. While
          there is nothing to read yet the form stays by the line that asks. */}
      <div className={cn("lg:flex lg:items-start lg:gap-6", readingRowClass(locale))}>
        <div className={cn("min-w-0", shown.length + waiting.length > 0 && "lg:flex-1")}>
          {shown.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {shown.map((q) => (
                <li key={q.id} className={cn("p-4", side)} style={CARD_STYLE}>
                  <p className="whitespace-pre-line font-bk-body text-[15px] font-bold leading-snug text-bk-ink">{q.question}</p>
                  <p className="mt-2.5 font-bk-body text-xs font-bold text-bk-ink-soft">{say("storeAnswer")}</p>
                  <p className="mt-0.5 whitespace-pre-line font-bk-body text-[15px] leading-relaxed text-bk-ink">{q.answer}</p>
                </li>
              ))}
            </ul>
          ) : waiting.length === 0 ? (
            <p className={cn("font-bk-body text-sm text-bk-ink-soft lg:pt-3.5", side)}>{say("noQuestions")}</p>
          ) : null}
          {!all && questions.length > SHOWN_AT_FIRST ? (
            <button
              type="button"
              onClick={() => setAll(true)}
              className={cn("mt-1 block min-h-11 w-full font-bk-body text-sm font-bold text-bk-ink underline underline-offset-4", side)}
            >
              {say("moreQuestions")}
            </button>
          ) : null}

          <div role="status">
            {waiting.map((w) => (
              <div key={w.id} className={cn("mt-2.5 p-4", side)} style={{ ...CARD_STYLE, backgroundColor: "var(--bk-surface-alt, #f7f4ee)" }}>
                <p className="whitespace-pre-line font-bk-body text-[15px] font-bold leading-snug text-bk-ink">{w.text}</p>
                <p className={cn("mt-2 flex items-center gap-1.5 font-bk-body text-sm text-bk-ink-soft", readingRowClass(locale))}>
                  <MaterialIcon name="schedule" className="text-base" />
                  <span className="[unicode-bidi:plaintext]">{say("askPending")}</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* The browser's own fold: it opens on the first press, before the
            page's scripts are ready on a slow line. A sent question starts a
            new, closed one. */}
        <details key={sentCount} className="group mt-3 lg:mt-0 lg:w-[22rem] lg:shrink-0">
          <summary
            className={cn("flex min-h-12 w-full cursor-pointer list-none items-center justify-center gap-2 px-4 py-3 font-bk-body text-base font-bold text-bk-ink group-open:hidden [&::-webkit-details-marker]:hidden", readingRowClass(locale), PRESSABLE)}
            style={{ border: "1.5px solid var(--bk-ink, #1a1a1a)", borderRadius: "var(--bk-radius-input, 0.75rem)" }}
          >
            <MaterialIcon name="forum" className="text-xl" />
            <span>{say("ask")}</span>
          </summary>
          <div className="p-4" style={CARD_STYLE}>
            <FindingForm
              endpoint="/api/questions"
              payload={{ tenant_id: tenantId, product_id: productId }}
              textName="question"
              maxLength={400}
              words={{ text: "askField", example: "askExample", phone: "askPhone", phoneNote: "phonePrivate", send: "askSend" }}
              locale={locale}
              onSent={onSent}
            />
          </div>
        </details>
      </div>
    </Section>
  );
}
