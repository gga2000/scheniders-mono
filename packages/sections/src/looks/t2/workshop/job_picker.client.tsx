"use client";

import { Fragment, useId, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPriceParts } from "../../../helpers/format";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { AddButton } from "../add.client";
import { T2Icon } from "../icons";
import { BUTTON_ON_INK, flow, t2String, type AddItem } from "../kit";
import { Pic } from "../pic";

export interface Job {
  key: string;
  label: string;
  href: string;
  icon: "drill" | "cut" | "fasten" | "measure" | null;
  rows: { item: AddItem; name: string; href: string; needsChoice: boolean; facts: string[] }[];
}

export function JobPickerClient({ jobs, heading, locale }: { jobs: Job[]; heading: string; locale: LocaleCode }) {
  const [at, setAt] = useState(0);
  const id = useId();
  const job = jobs[at] ?? jobs[0];
  const step = (by: number) => {
    const next = (at + by + jobs.length) % jobs.length;
    setAt(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };
  return (
    <section className={cn("bg-bk-ink py-12 text-bk-surface lg:py-24", flow(locale))}>
      <div className="mx-auto max-w-[96rem] lg:flex lg:gap-16 lg:px-10">
        <div className="px-4 lg:w-[38%] lg:px-0">
          {heading && (
            <h2 data-i18n-field="heading_i18n" className="text-balance font-bk-display text-[36px] font-black leading-[1.5] lg:text-[60px]">
              {heading}
            </h2>
          )}
          <div role="tablist" aria-label={heading} className="mt-5 grid grid-cols-2 gap-2 lg:mt-9">
            {jobs.map((j, i) => (
              <button
                key={j.key}
                id={`${id}-tab-${i}`}
                type="button"
                role="tab"
                aria-selected={i === at}
                aria-controls={`${id}-panel`}
                tabIndex={i === at ? 0 : -1}
                onClick={() => setAt(i)}
                onKeyDown={(e) => {
                  const ahead = locale === "en" ? "ArrowRight" : "ArrowLeft";
                  const behind = locale === "en" ? "ArrowLeft" : "ArrowRight";
                  if (e.key === ahead) step(1);
                  else if (e.key === behind) step(-1);
                }}
                className={cn(
                  "flex min-h-[104px] flex-col items-start justify-between p-3.5 text-start font-bk-display text-[21px] font-black leading-[1.6] transition-colors duration-bk-fast motion-reduce:transition-none lg:min-h-[150px] lg:p-5 lg:text-[28px]",
                  i === at ? BUTTON_ON_INK : "bg-bk-surface/10 text-bk-surface hover:bg-bk-surface/20",
                )}
              >
                {j.icon ? <T2Icon name={j.icon} className="h-8 w-8 lg:h-10 lg:w-10" /> : <bdi className="font-bk-body text-[16px] tabular-nums">{j.rows.length}</bdi>}
                {j.label}
              </button>
            ))}
          </div>
        </div>
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${at}`} className="mt-3 px-4 lg:mt-0 lg:flex lg:flex-1 lg:flex-col lg:px-0">
          <ul key={job.key} className="lg:grid lg:flex-1 lg:auto-rows-fr bg-bk-surface-alt text-bk-ink motion-safe:animate-[bk-drawer-fade_200ms_ease-out_both]">
            {job.rows.map((r) => {
              const price = formatPriceParts(r.item.price, locale);
              return (
                <li key={r.item.id} className="group relative flex items-center gap-3 border-b-2 border-bk-ink/15 p-3 last:border-b-0 lg:gap-6 lg:p-5">
                  <span className="relative h-[84px] w-[84px] shrink-0 lg:h-[190px] lg:w-[190px]">
                    <Pic src={r.item.image_url} alt="" sizes="(max-width:1024px) 84px, 190px" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <StoreLink href={r.href} className="line-clamp-2 font-bk-body text-[16px] font-bold leading-[1.55] after:absolute after:inset-0 after:content-[''] lg:text-[26px]">
                      {r.name}
                    </StoreLink>
                    {r.facts.length > 0 && (
                      <span className="block font-bk-body text-[13px] leading-[1.6] text-bk-ink-soft lg:text-[15px]">
                        {/* A fact that does not fit goes on in the next line whole. */}
                        {r.facts.map((fact, i) => (
                          <Fragment key={fact}>
                            {i > 0 && " "}
                            <span className="inline-block">
                              {fact}
                              {i < r.facts.length - 1 && (locale === "en" ? "," : "،")}
                            </span>
                          </Fragment>
                        ))}
                      </span>
                    )}
                    <span className="block whitespace-nowrap font-bk-display text-[19px] font-black leading-[1.7] lg:text-[34px]">
                      <bdi>{price.amount}</bdi> <span className="font-bk-body text-[11px] font-medium">{price.currency}</span>
                    </span>
                  </span>
                  <span className="relative z-10">
                    {r.needsChoice ? (
                      <StoreLink href={r.href} tabIndex={-1} aria-label={r.name} className="grid h-12 w-12 place-items-center bg-bk-ink text-bk-primary-on-ink">
                        <T2Icon name={locale === "en" ? "forward" : "back"} />
                      </StoreLink>
                    ) : (
                      <AddButton
                        item={r.item}
                        locale={locale}
                        className="h-12 w-12 bg-bk-primary text-bk-on-primary hover:bg-bk-ink hover:text-bk-primary-on-ink"
                        stepperClassName="h-12 bg-bk-ink text-bk-primary-on-ink"
                      />
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {job.href && (
            <StoreLink href={job.href} className="mt-2 flex min-h-14 items-center justify-between bg-bk-surface/10 px-4 font-bk-body text-[16px] font-bold transition-colors duration-bk-fast hover:bg-bk-surface/20 motion-reduce:transition-none lg:px-5">
              {job.label}: {t2String("all", locale)}
              <T2Icon name={locale === "en" ? "forward" : "back"} />
            </StoreLink>
          )}
        </div>
      </div>
    </section>
  );
}
