"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dozens } from "@/lib/shop-link/cart";
import { newId, readKept, type KeptCart } from "@/lib/shop-link/kept-cart";

const EMPTY: KeptCart = { id: "", dozens: {} };
const keyOf = (code: string) => `shop-list:${code}`;

/** Some in-app browsers keep nothing: the list then lives as long as the page. */
function keep(code: string, cart: KeptCart): void {
  try {
    if (Object.keys(cart.dozens).length) window.localStorage.setItem(keyOf(code), JSON.stringify(cart));
    else window.localStorage.removeItem(keyOf(code));
  } catch (error: unknown) {
    console.warn("[shop-link] the phone did not keep the list; it stays in this page", error);
  }
}

function kept(code: string): KeptCart | null {
  try {
    return readKept(window.localStorage.getItem(keyOf(code)));
  } catch (error: unknown) {
    console.warn("[shop-link] the kept list cannot be read", error);
    return null;
  }
}

/** The list a shop is putting together, kept on its phone under its link. */
export function useKeptCart(code: string) {
  const [cart, setCart] = useState(EMPTY);
  const now = useRef(EMPTY);

  // Read after the first paint: the server draws the page without it.
  useEffect(() => {
    const old = kept(code);
    if (!old) return;
    now.current = old;
    setCart(old);
  }, [code]);

  const change = useCallback(
    (next: (dozens: Dozens) => Dozens) => {
      now.current = { id: newId(), dozens: next(now.current.dozens) };
      keep(code, now.current);
      setCart(now.current);
    },
    [code],
  );

  const pick = useCallback(
    (key: string, dozens: number) =>
      change((old) => {
        const others = Object.fromEntries(Object.entries(old).filter(([other]) => other !== key));
        return dozens > 0 ? { ...others, [key]: dozens } : others;
      }),
    [change],
  );
  const putList = useCallback((dozens: Dozens) => change(() => dozens), [change]);

  return { cart, pick, putList };
}
