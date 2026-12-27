"use client";

import type { LocaleCode } from "@scheniders/shared";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { WholePhoto } from "../../../helpers/whole-photo";
import { T2Icon } from "../icons";
import { flow, INK_EDGE, longLine, t2String } from "../kit";
import { isCutOut, Pic } from "../pic";
import { useSnap } from "../use-snap";

export interface StageSlide {
  id: string;
  title: string;
  name: string;
  image: string;
  /** A full photo with its own background, not a product shot on white. */
  scene: boolean;
  href: string;
  amount: string;
  currency: string;
  specs: { label: string; value: string }[];
}

export function DeviceStageClient({ slides, cta, locale }: { slides: StageSlide[]; cta: string; locale: LocaleCode }) {
  const { ref, active, go } = useSnap(slides.length);
  const many = slides.length > 1;
  return (
    <section className={cn("relative px-2 lg:px-4", flow(locale))}>
      <div ref={ref} className="volt-track mx-auto flex max-w-[92rem] snap-x snap-mandatory gap-1.5 overflow-x-auto lg:gap-2">
        {slides.map((s, i) => {
          // On a phone the line stands on our own opening photo, which leaves it
          // the room, and over a cut-out in the same tile. A shop's own photo
          // may be dark or busy anywhere: there the line has a tile above it.
          const ours = isCutOut(s.image);
          const onPhoto = ours && s.scene;
          const overDevice = ours && !s.scene;
          return (
          <article key={s.id} className={cn("grid min-h-[max(460px,min(calc(100svh_-_var(--t2-over,0px)_-_80px),780px))] w-full shrink-0 snap-center gap-1.5 lg:min-h-[max(470px,min(calc(100svh_-_var(--t2-over,0px)_-_96px),820px))] lg:grid-cols-[5fr_6fr] lg:grid-rows-[1fr_auto] lg:gap-2", onPhoto ? "grid-rows-[1fr_auto] md:max-lg:grid-rows-[auto_1fr_auto]" : "grid-rows-[auto_1fr_auto]")}>
            <div className={cn("relative col-start-1 overflow-hidden rounded-[28px] bg-bk-surface-alt lg:col-start-2 lg:row-span-2 lg:row-start-1", onPhoto ? "row-start-1 md:max-lg:row-start-2" : "row-start-2", overDevice && "max-md:-mt-2 max-md:rounded-t-none")}>
              {s.scene ? (
                <Pic src={s.image} alt={s.name} mode="fill" priority={i === 0} sizes="(max-width:1024px) 100vw, 55vw" className={cn(ours ? "object-[50%_0%] md:object-[50%_25%] lg:object-[50%_40%]" : "object-center", i === 0 && "volt-photo")} />
              ) : ours ? (
                // As large as the tile lets the device itself be, not the blank round it in its photo.
                <span className="absolute inset-0 grid place-items-center bg-bk-surface-alt [container-type:size] [grid:100%/100%]">
                  <span className={cn("relative aspect-square w-[min(114cqw,110cqh)] lg:w-[calc(100cqmin_-_7rem)]", i === 0 && "volt-photo")}>
                    <Pic src={s.image} alt={s.name} priority={i === 0} sizes="(max-width:1024px) 100vw, 55vw" />
                  </span>
                </span>
              ) : (
                <div className={cn("absolute inset-0", i === 0 && "volt-photo")}>
                  <WholePhoto src={s.image} alt={s.name} priority={i === 0} sizes="(max-width:1024px) 100vw, 55vw" crop={0.2} />
                </div>
              )}
            </div>
            <div className={cn("pointer-events-none row-start-1 px-5 pt-6 max-lg:relative max-lg:col-start-1 lg:col-start-1", onPhoto ? "max-md:[@media(max-height:700px)]:pt-4 md:max-lg:rounded-[28px] md:max-lg:bg-bk-surface-alt md:max-lg:pb-5" : "rounded-[28px] bg-bk-surface-alt pb-5", overDevice && "max-md:rounded-b-none max-md:pb-0", "lg:flex lg:flex-col lg:justify-between lg:rounded-[28px] lg:bg-bk-surface-alt lg:px-10 lg:py-[clamp(24px,4.4svh,40px)]")}>
              <h2 className={cn("text-balance font-bk-display text-[length:max(28px,var(--k)*clamp(44px,14.5vw,68px))] font-bold leading-[1.12] lg:max-w-[9ch] lg:text-[length:max(36px,var(--k-lg)*clamp(72px,min(9.6vw,15svh,(91svh_-_20rem)*0.38),164px))]", i === 0 && "volt-in")} style={longLine(s.title, 12, 5.3, 3.4)}>
                {s.title}
              </h2>
              {s.title !== s.name && <p className="mt-2 hidden font-bk-body text-xl font-medium lg:block">{s.name}</p>}
            </div>
            <div className={cn("col-start-1 overflow-hidden rounded-[28px] bg-bk-ink text-bk-surface lg:row-start-2", onPhoto ? "row-start-2 md:max-lg:row-start-3" : "row-start-3")}>
              {s.specs.length > 0 && (
                <dl className="flex divide-x divide-bk-surface/15 border-b border-bk-surface/15 max-lg:[@media(max-height:600px)]:hidden [&>div:first-child]:border-s-0">
                  {s.specs.map((x) => (
                    <div key={x.label} className="min-w-0 flex-1 px-4 pb-3 pt-3.5 lg:px-6 lg:py-5">
                      <dt className="truncate font-bk-body text-[12px] text-bk-surface/60">{x.label}</dt>
                      <dd className="line-clamp-2 font-bk-display text-[15px] font-bold leading-[1.45] lg:text-xl">
                        <bdi>{x.value}</bdi>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              <StoreLink href={s.href} className="flex items-center justify-between gap-3 p-2.5 ps-5 lg:p-4 lg:ps-7">
                <span className="min-w-0 font-bk-display text-[26px] font-bold leading-none tabular-nums lg:text-[40px]">
                  {s.title !== s.name && <span className="mb-1.5 line-clamp-1 font-bk-body text-[13px] font-medium leading-[1.5] text-bk-surface/75 lg:hidden">{s.name}</span>}
                  <bdi>{s.amount}</bdi> <span className="font-bk-body text-[13px] font-medium text-bk-surface/60">{s.currency}</span>
                </span>
                <span className={cn("inline-flex min-h-[52px] shrink-0 items-center gap-3 rounded-[20px] bg-bk-primary px-6 font-bk-body text-base font-bold text-bk-on-primary", INK_EDGE)}>
                  {cta}
                  <T2Icon name={locale === "en" ? "forward" : "back"} className="h-4 w-4" />
                </span>
              </StoreLink>
            </div>
          </article>
          );
        })}
      </div>
      {many && (
        <div className="mx-auto mt-1 flex max-w-[92rem] items-center justify-center">
          {slides.map((s, i) => (
            <button key={s.id} type="button" onClick={() => go(i)} aria-label={t2String("slide", locale, { n: i + 1 })} aria-current={i === active} className="grid h-11 place-items-center px-1">
              <span className={cn("block h-1.5 rounded-full bg-bk-ink transition-all duration-300 motion-reduce:transition-none", i === active ? "w-9" : "w-4 opacity-25")} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
