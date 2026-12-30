"use client";

// Loaded only on the checkout.
import type { LocaleCode } from "@scheniders/shared";
import dynamic from "next/dynamic";

export const Packed = dynamic<{ locale: LocaleCode }>(() => import("./packed.client").then((m) => m.Packed));
