"use client";

import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useCustomer, useCustomerSearch, useRevealPhone, useSamePerson, useUndoSamePerson } from "@/hooks/use-all-stores";
import { useSettled } from "@/hooks/use-settled";
import { useLiveTick } from "@/hooks/use-live-tick";
import { ConsoleLangProvider, useT, type ConsoleLang } from "@/lib/console-lang";
import { CustomerWindowView } from "./customer-window-view";

const FRAME =
  "outline-none inset-x-0 top-[clamp(12px,4.4dvh,40px)] mx-auto h-[min(880px,calc(100dvh-clamp(12px,4.4dvh,40px)-16px))] w-[min(1080px,calc(100vw-32px))] rounded-[24px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]";
const OVERLAY = "bg-[rgba(24,22,18,0.46)] backdrop-blur-none md:backdrop-blur-none";

/**
 * The customer window over All orders or All customers: one person across
 * every shop. Opened by a customer's name on an order card or by a row.
 */
export function CustomerWindow({
  personKey,
  lang,
  onClose,
  onOpen,
}: {
  personKey: string | null;
  lang: ConsoleLang;
  onClose: () => void;
  /** After a join the person may have a new id: the window follows it. */
  onOpen: (key: string) => void;
}) {
  return (
    <ConsoleLangProvider lang={lang}>
      <Dialog open={personKey !== null} onOpenChange={(open) => !open && onClose()}>
        {personKey !== null && (
          <DialogWindowContent overlayClassName={OVERLAY} className={FRAME} lang={lang} data-testid="customer-window">
            <Body key={personKey} personKey={personKey} onClose={onClose} onOpen={onOpen} />
          </DialogWindowContent>
        )}
      </Dialog>
    </ConsoleLangProvider>
  );
}

function errorWords(error: unknown): string | null {
  return error instanceof Error ? error.message : null;
}

function Body({ personKey, onClose, onOpen }: { personKey: string; onClose: () => void; onOpen: (key: string) => void }) {
  const t = useT();
  const now = new Date(useLiveTick());
  const read = useCustomer(personKey);
  const reveal = useRevealPhone();
  const join = useSamePerson();
  const undo = useUndoSamePerson();
  const [query, setQuery] = useState("");
  const settled = useSettled(query);
  const search = useCustomerSearch(settled);

  if (!read.data) {
    return (
      <div className="flex h-full flex-col">
        <DialogTitle className="sr-only">{t("Customer", "الزبون")}</DialogTitle>
        <DialogDescription className="sr-only">{t("One person across every shop", "شخص واحد بكل المتاجر")}</DialogDescription>
        <div className="flex justify-end p-4">
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-foreground/60 hover:bg-foreground/5" aria-label={t("Close", "سد")} title={t("Close", "سد")}>
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center">
          {read.isError && !read.data ? (
            <LoadError what={t("this customer", "هذا الزبون")} error={read.error} onRetry={() => read.refetch()} retrying={read.isFetching} shows="page" compact />
          ) : (
            <Loader2 className="h-8 w-8 animate-spin text-foreground/60" aria-label={t("Loading", "دا نحمّل")} />
          )}
        </div>
      </div>
    );
  }

  const person = read.data;
  const results = settled.trim().length >= 2 && search.data ? search.data.rows.filter((r) => !person.phones.some((p) => p.id === r.key) && r.key !== person.key) : null;

  return (
    <>
      <DialogTitle className="sr-only">{person.name ?? t("Customer", "الزبون")}</DialogTitle>
      <DialogDescription className="sr-only">{t("One person across every shop", "شخص واحد بكل المتاجر")}</DialogDescription>
      <StaleLine read={read} what={t("this customer", "هذا الزبون")} kept="page" className="mx-6 mt-4" />
      <CustomerWindowView
        person={person}
        now={now}
        revealed={reveal.data ?? null}
        revealing={reveal.isPending}
        revealError={reveal.error ? (errorWords(reveal.error) ?? t("Could not show the numbers.", "ما كدرنا نطلّع الأرقام.")) : null}
        onReveal={() => reveal.mutate({ key: person.key })}
        undoing={undo.isPending ? (undo.variables ?? null) : null}
        undoError={undo.error ? (errorWords(undo.error) ?? t("Could not undo.", "ما كدرنا نتراجع.")) : null}
        onUndo={(linkId) => undo.mutate(linkId)}
        picker={{
          query,
          onQuery: setQuery,
          results,
          searching: settled.trim().length >= 2 && search.isFetching && !search.data,
          joining: join.isPending,
          error: join.error ? (errorWords(join.error) ?? t("Could not join them.", "ما كدرنا نربطهم.")) : null,
          onJoin: (other) =>
            join.mutate(
              { a: person.key, b: other },
              {
                onSuccess: (answer) => {
                  setQuery("");
                  if (answer.key && answer.key !== personKey) onOpen(answer.key);
                },
              },
            ),
        }}
        onClose={onClose}
      />
    </>
  );
}
