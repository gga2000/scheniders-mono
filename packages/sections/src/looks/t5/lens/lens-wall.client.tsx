"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { wayOf } from "../hero";
import { buzz } from "../press";
import { Art } from "../scene";

export interface LensColour {
  id: string;
  name: string;
  /** Colour of the button and of the name. */
  dot: string;
  href: string;
  /** Glasses and light of this colour, laid over the first photo. The first colour is the photo itself. */
  tall?: string;
  wide?: string;
}

export interface LensWallProps {
  colours: LensColour[];
  cta: string;
  coloursLabel: string;
  rtl: boolean;
  /** The photo, then the small title. */
  photo: ReactNode;
  children: ReactNode;
}

/** The same light through another lens: pick a colour and it spreads over the wall. */
export function LensWall({ colours, cta, coloursLabel, rtl, photo, children }: LensWallProps) {
  const [chosen, setChosen] = useState(0);
  const [before, setBefore] = useState(0);
  const [asked, setAsked] = useState(false);
  const colour = colours[chosen];
  if (!colour) return null;

  return (
    <div className="bk-lc-all" style={{ "--dot": colour.dot } as CSSProperties} onPointerEnter={() => setAsked(true)}>
      <div className="bk-lc-scene">
        {photo}
        {colours.map((item, i) =>
          item.tall && item.wide && (asked || i === chosen) ? (
            <div key={item.id} className="bk-lc-light" data-state={i === chosen ? "on" : i === before ? "under" : undefined}>
              <Art tall={item.tall} wide={item.wide} vw={[115, 58]} />
            </div>
          ) : null,
        )}
      </div>
      <div className={cn("bk-s5-ui", wayOf(rtl))}>
        <div>
          {children}
          <p className="bk-lc-name" key={colour.id} aria-live="polite">
            {colour.name}
          </p>
        </div>
        <div className="bk-lc-row">
          {cta && (
            <StoreLink href={colour.href} data-i18n-field="button_label_i18n">
              {cta}
            </StoreLink>
          )}
          <div role="group" aria-label={coloursLabel}>
            {colours.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={item.name}
                aria-pressed={i === chosen}
                style={{ "--c": item.dot } as CSSProperties}
                onClick={() => {
                  if (i === chosen) return;
                  setBefore(chosen);
                  setChosen(i);
                  buzz(8);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
