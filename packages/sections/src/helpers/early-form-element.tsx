"use client";

import { useRef, type ComponentProps } from "react";
import { useEarlyFormInput } from "./use-early-form-input";

/** A `<form>` that answers a tap made before the page's scripts ran
 *  (early-form.ts). A component of its own, so a form that comes and goes
 *  reports in each time it is on the page. */
export function EarlyForm(props: ComponentProps<"form">) {
  const ref = useRef<HTMLFormElement>(null);
  useEarlyFormInput(ref);
  return <form ref={ref} suppressHydrationWarning {...props} />;
}
