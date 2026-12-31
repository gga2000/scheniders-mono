"use client";

import { useState } from "react";
import { Check, Download, LoaderCircle } from "lucide-react";

/** Long enough for the browser to have taken the file. */
const TAKEN_MS = 20_000;
const TICK_MS = 2_000;

/** On an iPhone the share sheet has «Save Image»; elsewhere the browser saves the file itself. */
async function save(image: string, name: string): Promise<void> {
  const res = await fetch(image);
  if (!res.ok) throw new Error(`the photo answered ${res.status}`);
  const blob = await res.blob();
  const file = new File([blob], `${name}.${blob.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg"}`, { type: blob.type });
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), TAKEN_MS);
}

/** The good's photo for the shop's own page or its customers. */
export function SavePhoto({ image, name, label }: { image: string; name: string; label: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const press = async () => {
    setState("busy");
    try {
      await save(image, name);
      setState("done");
      setTimeout(() => setState("idle"), TICK_MS);
    } catch (error: unknown) {
      setState("idle");
      // The share sheet was closed without saving.
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.warn("[shop-link] the photo was not saved, it opens instead", error);
      window.open(image, "_blank", "noopener");
    }
  };
  const Icon = state === "done" ? Check : state === "busy" ? LoaderCircle : Download;
  return (
    <button type="button" aria-label={label} disabled={state === "busy"} onClick={() => void press()} className="absolute right-0 top-0 grid size-12 place-items-center">
      <span className="grid size-[34px] place-items-center rounded-full bg-white/95 text-[#1d1715]">
        <Icon className={state === "busy" ? "size-[17px] motion-safe:animate-spin" : "size-[17px]"} strokeWidth={2.5} aria-hidden="true" />
      </span>
    </button>
  );
}
