"use client";

import { useState, type ReactNode } from "react";
import { cn } from "../../../helpers/utils";
import type { Choice } from "../facts";
import { wayOf } from "../hero";
import { buzz, clamp } from "../press";
import { Picks } from "../stage";

export interface Frame extends Choice {
  /** Width of one lens in millimetres: the first number inside the arm of a pair of glasses. */
  lens: number;
}

export interface TempleProps {
  answer:
    | { kind: "nearest"; frames: Frame[] }
    | { kind: "this"; lens: number; own: string; same: string; wider: string; narrower: string }
    | { kind: "ask"; label: string; chat: string; message: string };
  numberLabel: string;
  moreLabel: string;
  lessLabel: string;
  rtl: boolean;
  photo: ReactNode;
  children: ReactNode;
}

const LOW = 40;
const HIGH = 72;

function Answer({ answer, lens, asked }: { answer: TempleProps["answer"]; lens: number; asked: boolean }) {
  if (answer.kind === "this") {
    const said = !asked ? answer.own : answer.lens === lens ? answer.same : answer.lens > lens ? answer.wider : answer.narrower;
    return (
      <p className="bk-fn-said" key={said}>
        {said}
      </p>
    );
  }
  if (answer.kind === "ask") {
    return (
      <a className="bk-fn-ask" href={answer.chat + encodeURIComponent(`${answer.message} ${lens}`)} target="_blank" rel="noopener noreferrer">
        {answer.label}
      </a>
    );
  }
  const near = [...answer.frames].sort((a, b) => Math.abs(a.lens - lens) - Math.abs(b.lens - lens)).slice(0, 2);
  return (
    <div key={near.map((frame) => frame.id).join()}>
      <Picks items={near} />
    </div>
  );
}

/** Read the number inside your old pair, set it here, and the shop answers. */
export function Temple({ answer, numberLabel, moreLabel, lessLabel, rtl, photo, children }: TempleProps) {
  const [lens, setLens] = useState(answer.kind === "this" ? answer.lens : 52);
  /** The shopper has set their own number. */
  const [asked, setAsked] = useState(false);
  const change = (by: number) => {
    setLens((now) => clamp(now + by, LOW, HIGH));
    setAsked(true);
    buzz(6);
  };

  return (
    <>
      <div className="bk-fn-arm" aria-hidden="true">
        {photo}
        <p>
          <b key={lens}>{lens}</b>
          <i />
          <span>18</span>
          <span>145</span>
        </p>
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        {children}
        <div className="bk-s5-foot">
          <Answer answer={answer} lens={lens} asked={asked} />
          <div className="bk-fn-step">
            <button type="button" aria-label={lessLabel} disabled={lens <= LOW} onClick={() => change(-1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14" />
              </svg>
            </button>
            <p aria-live="polite">
              {numberLabel} <b>{lens}</b>
            </p>
            <button type="button" aria-label={moreLabel} disabled={lens >= HIGH} onClick={() => change(1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
