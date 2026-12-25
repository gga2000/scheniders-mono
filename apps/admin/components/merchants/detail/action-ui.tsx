import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ANSWER_LOST, ANSWER_LOST_AR, AnswerLost } from "@/lib/answer-lost";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";

/*
 * The parts every shop action panel shares: a title, a row of choices, the
 * line that says what will happen, and the button that does it. Plain fills,
 * text 13px and up.
 */

export function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <p className="text-[15px] font-semibold text-foreground">{children}</p>
      {aside && <p className="text-[13px] text-foreground/70 tabular-nums">{aside}</p>}
    </div>
  );
}

export function Choice({
  selected,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "rounded-lg px-3 py-1.5 text-[13px] font-semibold tabular-nums transition-colors disabled:opacity-50",
        selected
          ? "bg-foreground text-background"
          : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
        className,
      )}
      {...props}
    />
  );
}

export function FieldInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "name-dir w-full rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] text-foreground outline-none placeholder:text-foreground/60 focus:border-foreground/40 disabled:cursor-wait disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

/** Why the button under it still waits: only the reason is missing. StaffReasonInput says the rule once something is typed. */
export function ReasonFirst({ reason, children }: { reason: string; children?: ReactNode }) {
  const t = useT();
  if (reason.trim() !== "") return null;
  return <span className="name-dir mb-2 block text-[13px] text-foreground/70">{children ?? t("Write why first.", "اكتب ليش أول.")}</span>;
}

/** What pressing the button will do, in a sentence, so the press is the confirm. */
export function WillHappen({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-[13px] leading-snug text-foreground/75">{children}</p>;
}

/**
 * The button that does it. While something is missing it is flat grey; while
 * its own save runs (the form's fieldset is off) it keeps its colour.
 */
export function ConfirmButton({
  tone = "go",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "go" | "stop" }) {
  return (
    <button
      type="button"
      className={cn(
        "w-full rounded-lg px-4 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:bg-foreground/10 disabled:text-foreground/60 [fieldset:disabled_&]:text-white",
        tone === "go"
          ? "bg-emerald-700 hover:bg-emerald-800 [fieldset:disabled_&]:bg-emerald-700"
          : "bg-rose-700 hover:bg-rose-800 [fieldset:disabled_&]:bg-rose-700",
        className,
      )}
      {...props}
    />
  );
}

/** Whether the component is still on screen, read when a write's answer lands. */
export function useStillDrawn(): () => boolean {
  const drawn = useRef(true);
  useEffect(() => {
    drawn.current = true;
    return () => {
      drawn.current = false;
    };
  }, []);
  return () => drawn.current;
}

/** Reads the shop and the merchants list again, after a write or a failed one. */
export function useRereadShop(shopId: string): () => void {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "merchant", shopId] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
  };
}

/**
 * For a panel's failed write. The shop is read again first: an answer lost on
 * the way back may hide a change that was made, and the page then shows it
 * ("Wallet now" says whether the money came, round 20). While the form is
 * drawn its ErrorLine says the refusal. Once it is gone (staff left the page
 * during the write), a toast says it, starting with what did not happen, so
 * the refusal is never said nowhere. A lost answer is not a refusal: its toast
 * names the shop and never says the step was not done (round 21).
 */
export function useWriteFailed(shopId: string, notDone: string): (error: Error) => void {
  const queryClient = useQueryClient();
  const rereadShop = useRereadShop(shopId);
  const stillDrawn = useStillDrawn();
  const lang = useConsoleLang();
  return (error) => {
    rereadShop();
    if (stillDrawn()) return;
    if (error instanceof AnswerLost) {
      const shop = queryClient.getQueryData<MerchantDetail>(["admin", "merchant", shopId])?.tenant.business_name;
      const message = lang === "ar" && error.message === ANSWER_LOST ? ANSWER_LOST_AR : error.message;
      toast.error(shop ? `${shop}: ${message}` : message);
    } else {
      toast.error(`${notDone} ${error.message}`);
    }
  };
}

/**
 * A panel's choices and boxes, which wait while its write runs: the form keeps
 * showing what was sent, so a retry after a failure sends the same ask (round
 * 20: the amount could be changed while the first one ran).
 */
export function PanelFields({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <fieldset disabled={busy} className="min-w-0">
      {children}
    </fieldset>
  );
}

export function ErrorLine({ error }: { error: Error | null }) {
  const lang = useConsoleLang();
  if (!error) return null;
  return (
    <p role="alert" className="mb-2 text-[13px] font-medium text-[var(--ink-red)]">
      {lang === "ar" && error.message === ANSWER_LOST ? ANSWER_LOST_AR : error.message}
    </p>
  );
}

