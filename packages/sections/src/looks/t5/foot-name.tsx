"use client";

// The shop's name at the foot is as large as the page lets it be, so the page
// has to know how wide it really is: in one face «القطط» is half as wide again
// as six other letters, and one word cut in two is the last thing a shopper
// would read. Its letters are counted first, as the page is drawn before any
// script runs, and then measured in the face it is really shown in, which may
// be one the merchant picked.

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { nameWidth } from "../../helpers/name-width";
import { isLatin } from "../t4/shell/name-fit";

/** The widths of a name in ems, by whatever `ems` measures a text with: all
 *  of it on one line, and its longest word. */
export function widthsOf(name: string, ems: (text: string) => number) {
  const text = name.trim();
  return { "--ems": ems(text), "--word": Math.max(...text.split(/\s+/).map(ems)) };
}

/** The widths for the styles to choose a size by. `ref` goes on the element
 *  that sets the name's face. */
export function useNameWidths<T extends HTMLElement>(name: string): { ref: RefObject<T | null>; style: CSSProperties } {
  const ref = useRef<T>(null);
  const [measured, setMeasured] = useState<{ name: string; widths: ReturnType<typeof widthsOf> }>();
  useEffect(() => {
    const pen = document.createElement("canvas").getContext("2d");
    if (!pen) return;
    const measure = () => {
      if (!ref.current) return;
      const { fontWeight, fontFamily } = getComputedStyle(ref.current);
      pen.font = `${fontWeight} 100px ${fontFamily}`;
      setMeasured({ name, widths: widthsOf(name, (text) => pen.measureText(text).width / 100) });
    };
    measure();
    // The face may arrive after the page, or be changed in the editor.
    document.fonts.addEventListener("loadingdone", measure);
    return () => document.fonts.removeEventListener("loadingdone", measure);
  }, [name]);
  return { ref, style: (measured?.name === name ? measured.widths : widthsOf(name, nameWidth)) as CSSProperties };
}

export function FootName({ name }: { name: string }) {
  return (
    <h2 className="t4-foot-name" data-latin={isLatin(name) || undefined} {...useNameWidths<HTMLHeadingElement>(name)}>
      {name}
    </h2>
  );
}
