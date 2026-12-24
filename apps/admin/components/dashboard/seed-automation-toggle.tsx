"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { useCan } from "@/hooks/use-admin-auth";
import { adminFetch } from "@/lib/admin-fetch";
import { answerLostWords } from "@/lib/answer-lost";
import { failureOf, sendJson } from "@/lib/send-json";
import { cn } from "@/lib/utils";

/** Switching twice the same way changes nothing more, but look first: a colleague may have switched it. */
const SWITCH_UNSURE = answerLostWords("the switch");

const switchAnswer = z.object({ success: z.boolean().optional(), error: z.string().optional() });
const statusAnswer = z.object({ active: z.boolean() });

const UNREAD = "Could not read whether demo orders are on.";

const SMALL_BUTTON = "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/** Starts and stops the jobs that put new sample orders in our demo stores. */
export function SeedAutomationToggle() {
  const can = useCan();
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);
  /** The state could not be read: the switch is not offered, since "off" would be a guess. */
  const [unread, setUnread] = useState(false);
  const [toggling, setToggling] = useState(false);
  /** The first press only asks: the switch starts or stops jobs in the live database. */
  const [asking, setAsking] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await adminFetch("/api/seed-automation");
      const status = statusAnswer.safeParse(res.ok ? await res.json() : null);
      setUnread(!status.success);
      if (status.success) setActive(status.data.active);
    } catch (error) {
      console.error("Seed automation status:", error);
      setUnread(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleToggle = async () => {
    setToggling(true);
    try {
      const sent = await sendJson("/api/seed-automation", { active: !active }, "POST", SWITCH_UNSURE);
      if (!sent.ok) throw failureOf(sent.status, sent.data, "The demo orders did not switch.", SWITCH_UNSURE);
      const answer = switchAnswer.safeParse(sent.data);
      if (!answer.success || answer.data.success !== true) {
        throw new Error((answer.success && answer.data.error) || "The demo orders did not switch.");
      }
      setActive(!active);
    } catch (error) {
      // A refused or failed switch says so; it used to be dropped without a word.
      toast.error(error instanceof Error ? error.message : "The demo orders did not switch.");
    } finally {
      setToggling(false);
      setAsking(false);
    }
  };

  // Switching needs update_settings; anyone else would only get a refusal.
  if (loading || !can("update_settings")) return null;

  const on = active && !unread;

  if (asking) {
    return (
      <div role="group" aria-label="Demo orders" className="flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] py-1 pl-3 pr-1 text-xs font-semibold text-foreground">
        <span>{on ? "Stop new demo orders?" : "Start new demo orders?"}</span>
        <button type="button" onClick={() => setAsking(false)} disabled={toggling} className={cn(SMALL_BUTTON, "text-foreground/70 hover:bg-foreground/5 hover:text-foreground")}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleToggle()}
          disabled={toggling}
          className={cn(SMALL_BUTTON, "flex items-center gap-1.5 bg-[#1E1E1E] text-white hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90")}
        >
          {toggling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {on ? "Stop" : "Start"}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setAsking(true)}
      disabled={unread}
      title={unread ? UNREAD : "New sample orders in our demo stores"}
      aria-label={unread ? `Demo orders: ${UNREAD}` : undefined}
      className="flex items-center gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-foreground/30 disabled:cursor-not-allowed"
    >
      <span>Demo orders: {unread ? "not known" : on ? "on" : "off"}</span>
      <span aria-hidden className={cn("inline-flex h-4 w-7 items-center rounded-full p-0.5", on ? "justify-end bg-emerald-600" : "justify-start bg-foreground/20")}>
        <span className="h-3 w-3 rounded-full bg-white" />
      </span>
    </button>
  );
}
