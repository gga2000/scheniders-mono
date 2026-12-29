"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { boutiqueString } from "./helpers/boutique-strings";
import { isOptimizableImageHost } from "./helpers/image";
import { MaterialIcon } from "./helpers/primitives";
import { readsRtl, wordsRunRtl } from "./helpers/reading";
import { StoreLink } from "./helpers/store-context";
import { cn, PRESSABLE } from "./helpers/utils";

export interface Story {
  id: string;
  image: string;
  kicker: string;
  headline: string;
  cta: string;
  href: string;
}

const CSS = `
@keyframes bk-story-bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes bk-story-zoom{from{transform:scale(1)}to{transform:scale(1.08)}}
@keyframes bk-story-word{from{opacity:0;transform:translateY(60%)}to{opacity:1;transform:none}}
.bk-story-bar{transform-origin:var(--bk-story-origin,right);animation:bk-story-bar linear both}
.bk-story-zoom{animation:bk-story-zoom linear both}
.bk-story-word{display:inline-block;unicode-bidi:plaintext;animation:bk-story-word .6s cubic-bezier(.2,.8,.2,1) both}
`;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

function StoryText({ story, animate, locale }: { story: Story; animate: boolean; locale: LocaleCode }) {
  // The document is LTR in every locale. Word spans are inline-blocks, which
  // carry no direction of their own, so a plain heading of them would lay
  // Arabic words out left to right. The heading is a wrapping flex row that
  // runs the reading way instead, and the CTA sits on the reading side.
  const rtl = readsRtl(locale);
  return (
    <div
      className={cn("absolute inset-x-0 bottom-0 flex flex-col gap-3 p-5 pb-6", rtl ? "items-end" : "items-start")}
      style={{ color: "#ffffff" }}
    >
      {story.kicker && <p className="font-bk-body text-sm opacity-90">{story.kicker}</p>}
      {story.headline && (
        <h2
          className={cn(
            "flex flex-wrap gap-x-[0.25em] font-bk-display text-4xl font-bold leading-[1.1]",
            wordsRunRtl(story.headline, locale) && "flex-row-reverse",
          )}
        >
          {story.headline.split(/\s+/).map((w, i) => (
            <span key={`${story.id}-${i}`} className="inline-block overflow-hidden align-bottom [unicode-bidi:plaintext]">
              <span
                className={animate ? "bk-story-word" : undefined}
                style={animate ? { animationDelay: `${80 + i * 120}ms` } : undefined}
              >
                {w}
              </span>
            </span>
          ))}
        </h2>
      )}
      <StoreLink
        href={story.href}
        data-story-cta
        className={cn(
          "relative z-10 inline-flex min-h-12 w-fit items-center gap-2 rounded-full px-5 font-bk-body text-base font-semibold",
          rtl && "flex-row-reverse",
          PRESSABLE,
        )}
        style={{ backgroundColor: "var(--bk-surface, #ffffff)", color: "var(--bk-ink, #15171a)" }}
      >
        {story.cta}
        <MaterialIcon name="arrow_forward" className={cn("text-xl", rtl && "rotate-180")} />
      </StoreLink>
    </div>
  );
}

const FRAME = "relative h-[78svh] max-h-[720px] min-h-[480px] w-full overflow-hidden";
const SCRIM = "linear-gradient(to top, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0) 55%), linear-gradient(to bottom, rgb(0 0 0 / 0.25), rgb(0 0 0 / 0) 20%)";

export function HeroStoriesClient({ stories, seconds, locale }: { stories: Story[]; seconds: number; locale: LocaleCode }) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [visible, setVisible] = useState(true);
  const [tabShown, setTabShown] = useState(true);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setVisible(entries.at(-1)?.isIntersecting ?? false), { threshold: 0.25 });
    io.observe(el);
    const onVis = () => setTabShown(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const go = (d: number) => setIndex((i) => (i + d + stories.length) % stories.length);
  // A press longer than a tap was a hold to pause: releasing it must not also move on.
  const downAt = useRef(0);
  const press = {
    onPointerDown: () => {
      downAt.current = Date.now();
      setHeld(true);
    },
    onPointerUp: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
  };
  const tap = (d: number) => (e: { detail: number }) => {
    // detail 0: a keyboard press, which never holds.
    if (e.detail === 0 || Date.now() - downAt.current < 300) go(d);
  };
  const playing = !held && visible && tabShown && stories.length > 1;

  if (reduced) {
    // No autoplay and no zoom: a rail the shopper swipes.
    return (
      <section data-hero-stories="rail" aria-roledescription="carousel" className="relative">
        <div className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {stories.map((s, i) => (
            <article
              key={s.id}
              aria-roledescription="slide"
              aria-label={boutiqueString("story", locale, { n: i + 1, total: stories.length })}
              className={cn(FRAME, "shrink-0 snap-center")}
            >
              <Image src={s.image} alt="" fill priority={i === 0} sizes="100vw" unoptimized={!isOptimizableImageHost(s.image)} className="object-cover" />
              <div className="absolute inset-0" style={{ background: SCRIM }} />
              <StoryText story={s} animate={false} locale={locale} />
            </article>
          ))}
        </div>
      </section>
    );
  }

  const story = stories[index];
  const state = playing ? "running" : "paused";
  return (
    <section ref={root} data-hero-stories aria-roledescription="carousel" className={FRAME}>
      <style href="bk-hero-stories" precedence="bk-sections">
        {CSS}
      </style>
      {stories.map((s, i) => (
        <div
          key={s.id}
          aria-hidden={i !== index}
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: i === index ? 1 : 0 }}
        >
          <div
            key={i === index ? `on-${index}` : "off"}
            className={cn("absolute inset-0", i === index && "bk-story-zoom")}
            style={i === index ? { animationDuration: `${seconds}s`, animationPlayState: state } : undefined}
          >
            <Image
              src={s.image}
              alt=""
              fill
              priority={i === 0}
              loading={i === 0 ? undefined : "lazy"}
              sizes="100vw"
              unoptimized={!isOptimizableImageHost(s.image)}
              className="object-cover"
            />
          </div>
        </div>
      ))}
      <div className="absolute inset-0" style={{ background: SCRIM }} />

      {stories.length > 1 && (
        <div className="absolute inset-x-4 top-4 z-10 flex gap-1.5" aria-hidden="true">
          {stories.map((s, i) => (
            <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full" style={{ backgroundColor: "rgb(255 255 255 / 0.35)" }}>
              <span
                key={i === index ? `bar-${index}` : `bar-${i}`}
                data-story-bar={i < index ? "done" : i === index ? "on" : "next"}
                className={cn("block h-full rounded-full ltr:[--bk-story-origin:left]", i === index && "bk-story-bar")}
                style={{
                  backgroundColor: "#ffffff",
                  transform: i < index ? "scaleX(1)" : i > index ? "scaleX(0)" : undefined,
                  ...(i === index ? { animationDuration: `${seconds}s`, animationPlayState: state } : {}),
                }}
                onAnimationEnd={i === index ? () => go(1) : undefined}
              />
            </span>
          ))}
        </div>
      )}

      {/* Tap halves: start goes back, end goes forward; hold anywhere pauses. */}
      {stories.length > 1 && (
        <>
          <button
            type="button"
            aria-label={boutiqueString("prev", locale)}
            onClick={tap(-1)}
            {...press}
            className="absolute inset-y-0 start-0 z-[5] w-1/3"
          />
          <button
            type="button"
            aria-label={boutiqueString("next", locale)}
            onClick={tap(1)}
            {...press}
            className="absolute inset-y-0 end-0 z-[5] w-2/3"
          />
        </>
      )}

      <div aria-live="polite" className="contents">
        <StoryText key={story.id} story={story} animate locale={locale} />
      </div>
    </section>
  );
}
