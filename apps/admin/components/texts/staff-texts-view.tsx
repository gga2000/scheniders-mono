"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Lock, MessageCircle, PencilLine, RotateCcw } from "lucide-react";
import { Panel, ToneChip } from "@/components/shared/kit";
import { STAFF_TEXTS_KEY } from "@/hooks/use-staff-texts";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDayTime } from "@/lib/format";
import { failureOf, sendJson } from "@/lib/send-json";
import {
  PLACEHOLDER_LABEL,
  STAFF_TEXTS,
  STAFF_TEXT_GROUP_LABEL,
  badPlaceholders,
  fillStaffText,
  type StaffTextDef,
  type StaffTextGroup,
  type StaffTextRow,
} from "@/lib/staff-texts";
import { cn } from "@/lib/utils";

const GROUPS: StaffTextGroup[] = ["trial", "subscription", "risk", "receipt"];

const SAMPLES: Record<string, string> = Object.fromEntries(
  Object.entries(PLACEHOLDER_LABEL).map(([name, label]) => [name, label.sample]),
);

/**
 * An unseen mark at the start of the edit box. A text opens with "{hello}",
 * a Latin word, so the whole Arabic line was laid out left to right and its
 * words and full stops jumped. The mark is never part of what is saved.
 */
const RLM = "\u200F";

/** The text as the owner reads it on WhatsApp, with sample values in the place holders. */
function Bubble({ body }: { body: string }) {
  return (
    <div className="rounded-2xl bg-[#E7F6E3] px-4 py-3 dark:bg-emerald-400/10">
      <p className="name-dir whitespace-pre-wrap text-[14px] leading-6 text-[#1E1E1E] dark:text-emerald-50">
        {fillStaffText(body, SAMPLES) || "…"}
      </p>
    </div>
  );
}

/** A wrong place holder as it stands in the box: "name" as "{name}"; a stray bracket is already one. */
const asTyped = (name: string) => (name.includes("{") ? name : `{${name}}`);

function TextCard({ def, row, canEdit, now }: { def: StaffTextDef; row: StaffTextRow | undefined; canEdit: boolean; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  const queryClient = useQueryClient();
  const current = row?.body ?? def.body;
  const [draft, setDraft] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const save = useMutation({
    mutationFn: async (body: string) => {
      const answer = await sendJson("/api/staff-texts", { key: def.key, body }, "PUT");
      if (!answer.ok) throw failureOf(answer.status, answer.data, "Failed to save the text");
    },
    onSuccess: () => {
      setDraft(null);
      return queryClient.invalidateQueries({ queryKey: STAFF_TEXTS_KEY });
    },
  });

  const editing = draft !== null;
  const bad = editing ? badPlaceholders(def.key, draft) : [];
  const empty = editing && draft.trim() === "";

  const insert = (name: string) => {
    const el = box.current;
    const value = draft ?? current;
    // The box's places count the mark at its start; the draft has none.
    const inDraft = (place: number) => Math.max(0, place - RLM.length);
    const at = el ? inDraft(el.selectionStart) : value.length;
    const next = `${value.slice(0, at)}{${name}}${value.slice(el ? inDraft(el.selectionEnd) : at)}`;
    setDraft(next);
    requestAnimationFrame(() => {
      el?.focus();
      const caret = at + name.length + 2 + RLM.length;
      el?.setSelectionRange(caret, caret);
    });
  };

  return (
    <li className="rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-foreground">{def.title[lang]}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-foreground/70">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {def.where[lang]}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {row ? (
            <ToneChip tone="amber" icon={PencilLine}>
              {t("Changed", "متغيّر")}
            </ToneChip>
          ) : (
            <ToneChip tone="grey">{t("Built-in", "الأصلي")}</ToneChip>
          )}
          {canEdit && !editing && (
            <button
              type="button"
              onClick={() => {
                save.reset();
                setDraft(current);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/15 px-3 py-1.5 text-[13px] font-medium text-foreground/80 transition-colors hover:border-foreground/35 hover:text-foreground"
            >
              <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Edit", "عدّل")}
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <div className="mt-3 grid gap-4 @min-[760px]:grid-cols-2 lg:grid-cols-2">
          <div className="space-y-2.5">
            <textarea
              ref={box}
              value={`${RLM}${draft}`}
              onChange={(e) => setDraft(e.target.value.replaceAll(RLM, ""))}
              rows={6}
              maxLength={1000}
              aria-label={t("The text", "النص")}
              className="name-dir w-full resize-y rounded-xl border border-[var(--card-border)] bg-transparent px-3 py-2.5 text-[14px] leading-6 text-foreground focus:outline-none focus:ring-2 focus:ring-foreground/20"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] text-foreground/70">{t("Add:", "ضيف:")}</span>
              {def.placeholders.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => insert(name)}
                  title={`{${name}}`}
                  className="rounded-full border border-foreground/15 px-2.5 py-1 text-[13px] text-foreground/80 transition-colors hover:border-foreground/35"
                >
                  {PLACEHOLDER_LABEL[name]?.[lang] ?? name}
                </button>
              ))}
            </div>
            {bad.length > 0 && (
              <p role="alert" className="text-[13px] text-[var(--ink-red)]">
                {t(
                  `Remove ${bad.map(asTyped).join(", ")}. This text can use: ${def.placeholders.map((name) => PLACEHOLDER_LABEL[name].en).join(", ")}.`,
                  `شيل ${bad.map(asTyped).join("، ")}. هالنص يقبل بس: ${def.placeholders.map((name) => PLACEHOLDER_LABEL[name].ar).join("، ")}.`,
                )}
              </p>
            )}
            {save.isError && (
              <p role="alert" className="text-[13px] text-[var(--ink-red)]">
                {save.error.message}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bad.length > 0 || empty || save.isPending || draft === current}
                onClick={() => save.mutate(draft)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E1E1E] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:bg-foreground/10 disabled:text-foreground/60 dark:bg-white dark:text-[#1E1E1E] dark:disabled:bg-foreground/10 dark:disabled:text-foreground/60"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Save for everyone", "احفظ للكل")}
              </button>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-xl px-3 py-2 text-[13px] font-medium text-foreground/70 hover:text-foreground"
              >
                {t("Cancel", "إلغاء")}
              </button>
              {row && (
                <button
                  type="button"
                  disabled={save.isPending}
                  onClick={() => save.mutate("")}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium text-foreground/70 hover:text-foreground disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("Put the built-in text back", "رجّع النص الأصلي")}
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-foreground/70">{t("What the owner reads", "شلون يقراها صاحب المتجر")}</p>
            <Bubble body={draft} />
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-1.5">
          <Bubble body={current} />
          {row && (
            <p className="text-[13px] text-foreground/70">
              {t("Changed by", "غيّره")} {row.updated_by_email ?? t("a super admin", "مدير")} ·{" "}
              {formatDayTime(row.updated_at, now, lang)}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * «WhatsApp texts» (package 2, idea 25): every text staff send owners from
 * their own WhatsApp, by situation, as the owner reads it. A super admin
 * changes a text for everyone; the buttons fall back to the built-in words.
 */
export function StaffTextsView({ rows, canEdit, now }: { rows: StaffTextRow[]; canEdit: boolean; now: Date }) {
  const t = useT();
  const lang = useConsoleLang();
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const changed = STAFF_TEXTS.filter((def) => byKey.has(def.key)).length;
  const [onlyChanged, setOnlyChanged] = useState(false);
  const filtered = onlyChanged && changed > 0;
  const shown = filtered ? STAFF_TEXTS.filter((def) => byKey.has(def.key)) : STAFF_TEXTS;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-foreground/70">
        {canEdit ? null : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
        <p>{canEdit
          ? t(
              "A change here goes into every button that sends the text, for all staff.",
              "أي تغيير هنا يمشي على كل زر يدز هالنص، لكل الموظفين.",
            )
          : t("Only a super admin changes these texts.", "بس المدير يغيّر هالنصوص.")}</p>
        {changed > 0 && (
          <button
            type="button"
            aria-pressed={filtered}
            onClick={() => setOnlyChanged(!filtered)}
            className={cn(
              "ml-auto rounded-full px-3 py-1 text-xs font-semibold transition-colors",
              filtered ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-400/15 dark:text-amber-300",
            )}
          >
            {filtered ? t(`Show all ${STAFF_TEXTS.length}`, `كل الـ ${STAFF_TEXTS.length}`) : t(`${changed} changed`, `مغيّر ${changed}`)}
          </button>
        )}
      </div>
      {GROUPS.filter((group) => shown.some((def) => def.group === group)).map((group) => (
        <Panel key={group} title={STAFF_TEXT_GROUP_LABEL[group][lang]}>
          <ul className={cn("grid gap-3")}>
            {shown.filter((def) => def.group === group).map((def) => (
              <TextCard key={def.key} def={def} row={byKey.get(def.key)} canEdit={canEdit} now={now} />
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
