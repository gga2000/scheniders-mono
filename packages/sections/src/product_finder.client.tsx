"use client";

import { useMemo, useState } from "react";
import {
  rankByAnswers,
  resolveI18n,
  type FinderAnswer,
  type LocaleCode,
} from "@scheniders/shared";
import type { Props } from "./product_finder";
import type { SectionRenderContext } from "./_types";
import type { Product } from "./types";
import { Section, SectionHeader, ChunkyButton, MaterialIcon } from "./helpers/primitives";
import { PricePillCard } from "./helpers/price-pill-card";
import { cn, PRESSABLE } from "./helpers/utils";
import { BottomSheet } from "./helpers/bottom-sheet";
import { souqString } from "./helpers/souq-strings";
import { CatalogCard } from "./helpers/catalog-card";
import { finderReasons } from "./helpers/finder-reasons";
import { readsRtl } from "./helpers/reading";

export function ProductFinderRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const locale = ctx.runtime.locale;
  // The document is LTR in every locale, so the quiz flips by class: in
  // Arabic its words, answers and progress start on the right.
  const rtl = readsRtl(locale);

  // Only ask about attributes the catalogue can actually answer. A question
  // no product can respond to wastes a step and makes the result look
  // arbitrary.
  const questions = useMemo(() => {
    const answerable = new Set(
      ctx.products.flatMap((p) => (p.attributes ?? []).map((a) => a.def.key)),
    );
    return props.questions.filter(
      (q) => q.answers.length > 0 && answerable.has(q.attribute_key),
    );
  }, [props.questions, ctx.products]);

  const [step, setStep] = useState(-1); // -1 = intro, questions.length = results
  const [answers, setAnswers] = useState<FinderAnswer[]>([]);

  const results = useMemo(() => {
    if (step < questions.length) return [];
    return rankByAnswers(ctx.products, (p: Product) => p.attributes ?? [], answers)
      .slice(0, props.result_limit)
      .map((m) => m.item);
  }, [step, questions.length, ctx.products, answers, props.result_limit]);

  // Nothing to ask, so nothing to render — better than an empty quiz.
  if (questions.length === 0) return null;

  const heading = resolveI18n(props.heading_i18n, locale);
  const t = (s: Parameters<typeof resolveI18n>[0]) => resolveI18n(s, locale);

  const answer = (attributeKey: string, value: string | null, weight?: number) => {
    setAnswers((prev) => {
      const without = prev.filter((a) => a.attribute_key !== attributeKey);
      return value === null ? without : [...without, { attribute_key: attributeKey, value, weight }];
    });
    setStep((s) => s + 1);
  };

  const restart = () => {
    setAnswers([]);
    // The sheet has no intro screen: starting over is the first question.
    setStep(props.presentation === "invite" ? 0 : -1);
  };

  // The questions and the results, shared by both presentations.
  const steps = (
    <>
        {step >= 0 && step < questions.length && (
          <div>
            {/* Progress reads as "2 / 3", which tells the shopper how much
                is left — the single biggest reason people abandon a quiz. */}
            <p className={cn("mb-bk-xs font-label text-xs tracking-[0.15em] text-bk-ink-soft tabular-nums", rtl && "text-right")}>
              {step + 1} / {questions.length}
            </p>
            <div
              className="mb-bk-md h-1 w-full overflow-hidden rounded-bk-pill bg-bk-surface-alt"
              role="progressbar"
              aria-valuenow={step + 1}
              aria-valuemin={1}
              aria-valuemax={questions.length}
            >
              <div
                className={cn(
                  "h-full rounded-bk-pill bg-bk-primary transition-[width] duration-bk-base motion-reduce:transition-none",
                  rtl && "ml-auto",
                )}
                style={{ width: `${((step + 1) / questions.length) * 100}%` }}
              />
            </div>

            <fieldset>
              {/* A legend is not one of the elements the store's CSS lets
                  take their direction from their own words. */}
              <legend
                className={cn(
                  "mb-bk-sm w-full font-display text-xl font-black text-bk-ink text-balance [unicode-bidi:plaintext]",
                  rtl ? "text-right" : "text-left",
                )}
              >
                {t(questions[step].prompt_i18n)}
              </legend>
              {questions[step].help_i18n && (
                <p className="mb-bk-sm font-body text-sm text-bk-ink-soft">
                  {t(questions[step].help_i18n)}
                </p>
              )}
              <div className="flex flex-col gap-bk-xs">
                {questions[step].answers.map((a, i) => (
                  <button
                    key={`${a.value}-${i}`}
                    type="button"
                    onClick={() => answer(questions[step].attribute_key, a.value, a.weight)}
                    className={cn(
                      "w-full rounded-bk-input border border-bk-divider bg-bk-surface px-bk-md py-bk-sm font-body text-base text-bk-ink hover:border-bk-ink min-h-11",
                      rtl ? "text-right" : "text-left",
                      PRESSABLE,
                    )}
                  >
                    {t(a.label_i18n)}
                  </button>
                ))}
                {/* Skipping is a real answer — forcing a choice on a question
                    the shopper has no opinion about corrupts the ranking. */}
                <button
                  type="button"
                  onClick={() => answer(questions[step].attribute_key, null)}
                  className={cn(
                    "mt-bk-2xs px-1 font-label text-sm text-bk-ink-soft underline hover:text-bk-ink min-h-11",
                    rtl ? "self-end" : "self-start",
                  )}
                >
                  {t(props.skip_label_i18n)}
                </button>
              </div>
            </fieldset>
          </div>
        )}

        {step >= questions.length && (
          <div className={cn(rtl && "text-right")}>
            <h3 className="mb-bk-md font-display text-xl font-black text-bk-ink">
              {t(props.result_heading_i18n)}
            </h3>
            {results.length > 0 && props.presentation === "invite" ? (
              // In the sheet: the pick as a card the shopper can add from
              // right here, each under the answers it actually matched.
              <div className="flex flex-col gap-bk-sm">
                {results.map((product, i) => {
                  const reasons = finderReasons(product.attributes ?? [], answers, questions, locale);
                  return (
                    <div key={product.id} data-finder-pick>
                      {reasons.length > 0 && (
                        <p className="mb-bk-xs font-body text-sm text-bk-ink-soft">
                          {souqString("finder_reason", locale, { reasons: reasons.join("، ") })}
                        </p>
                      )}
                      <div className={cn("max-w-[14rem]", rtl && "ml-auto")}>
                        <CatalogCard product={product} locale={locale} priority={i === 0} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : results.length > 0 ? (
              <div className="grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-4">
                {results.map((product, i) => (
                  <PricePillCard
                    key={product.id}
                    product={product}
                    locale={locale as LocaleCode}
                    priority={i < 2}
                  />
                ))}
              </div>
            ) : null}
            <button
              type="button"
              onClick={restart}
              className="mt-bk-md px-1 font-label text-sm text-bk-ink-soft underline hover:text-bk-ink min-h-11"
            >
              {t(props.restart_label_i18n)}
            </button>
          </div>
        )}
    </>
  );

  if (props.presentation === "invite") {
    // A small card that opens the quiz in a sheet: the shopper who knows
    // what they want scrolls past it; the one who does not taps it.
    return (
      <div data-finder-invite className="px-bk-md py-bk-xs">
        <div className="mx-auto max-w-3xl">
          <BottomSheet
            locale={locale}
            title={heading}
            closeLabel={souqString("finder_close", locale)}
            // The sheet has no intro screen: it opens on the first question.
            onOpen={() => setStep((s) => (s === -1 ? 0 : s))}
            triggerClassName={cn(
              "flex w-full items-center gap-bk-sm rounded-bk-card border border-bk-divider bg-bk-surface-alt p-bk-sm",
              rtl ? "text-right" : "text-left",
              PRESSABLE,
            )}
            trigger={
              <span className={cn("flex w-full items-center gap-bk-sm", rtl && "flex-row-reverse")}>
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-bk-input font-bk-display text-2xl font-black"
                  style={{ backgroundColor: "var(--bk-primary-soft, #e6edff)", color: "var(--bk-primary, #1f5bff)" }}
                >
                  {rtl ? "؟" : "?"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bk-display text-base font-black text-bk-ink">{heading}</span>
                  {props.intro_i18n && (
                    <span className="block font-bk-body text-sm text-bk-ink-soft">{t(props.intro_i18n)}</span>
                  )}
                </span>
                <MaterialIcon name={rtl ? "chevron_left" : "chevron_right"} className="text-2xl text-bk-ink-soft" />
              </span>
            }
            className="sm:mx-auto sm:max-w-lg"
          >
            <div className="pt-bk-sm">{steps}</div>
          </BottomSheet>
        </div>
      </div>
    );
  }

  return (
    <Section>
      <div className="mx-auto max-w-2xl">
        <SectionHeader title={heading} subtitle={step === -1 ? t(props.intro_i18n) : undefined} />

        {step === -1 && (
          <ChunkyButton type="button" bg="butter" size="lg" onClick={() => setStep(0)}>
            {t(props.start_label_i18n)}
          </ChunkyButton>
        )}
        {steps}
      </div>
    </Section>
  );
}
