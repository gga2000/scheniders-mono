"use client";

// Loaded only on the cart, the checkout and the thank-you page.
import type { LocaleCode } from "@scheniders/shared";
import dynamic from "next/dynamic";

export const Worn = dynamic<{ locale: LocaleCode }>(() => import("./worn.client").then((m) => m.Worn));
