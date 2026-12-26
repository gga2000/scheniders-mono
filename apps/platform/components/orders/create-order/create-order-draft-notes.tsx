"use client";

import { FileClock, History } from "lucide-react";
import { DraftNote } from "../draft-note";
import type { CreateOrderModel } from "./use-create-order-model";
import { useDraftNote } from "./use-draft-note";

/** The line at the top of a blank New order that says where the form came from. */
export function CreateOrderDraftNotes({ m }: { m: CreateOrderModel }) {
    const note = useDraftNote(m);
    if (!note) return null;
    const Icon = note.from === "device" ? History : FileClock;
    return (
        <DraftNote
            icon={<Icon className="w-4 h-4 text-blue-600 shrink-0" />}
            // «آخر طلب ما كملته: محمد · 0770… · قبل دقيقة» or «تكمل مسودة · نور · قبل 5 دقايق».
            text={note.who === null ? note.label : <>{note.label} <b>{note.who}</b> · {note.when}</>}
            action={note.action}
            onAction={note.onAction}
        />
    );
}
