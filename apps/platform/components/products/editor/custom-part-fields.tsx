"use client";

import Link from "next/link";
import { Plus, X } from "lucide-react";
import { listItems, tableHeadings, tableRows, type PagePart, type PartValue } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

const box =
    "w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2.5 text-left text-[15px] leading-relaxed text-foreground outline-none! transition-colors focus:border-[var(--foreground)]";

/** A value with nothing in it is dropped, so emptying a part reads as unchanged. */
export function isEmptyValue(value: PartValue): boolean {
    if (typeof value === "string") return !value.trim();
    return value.every((v) => (typeof v === "string" ? !v.trim() : v.every((cell) => !cell.trim())));
}

interface FieldProps {
    part: PagePart;
    value: PartValue | undefined;
    onChange: (value: PartValue) => void;
    labelledBy: string;
}

/** The fields of one of the owner's own parts, under its tile. */
export function CustomPartFields({ part, value, onChange, labelledBy }: FieldProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    switch (part.kind) {
        case "text":
            return (
                <textarea
                    dir="auto"
                    rows={4}
                    aria-labelledby={labelledBy}
                    value={typeof value === "string" ? value : ""}
                    onChange={(e) => onChange(e.target.value)}
                    className={cn(box, "resize-y")}
                />
            );
        case "list":
            return <ListField value={value} onChange={onChange} labelledBy={labelledBy} />;
        case "table":
            return <TableField value={value} headings={tableHeadings(part.body)} onChange={onChange} labelledBy={labelledBy} />;
        case "fixed":
            return (
                <div className="space-y-2">
                    <p dir="auto" className="whitespace-pre-line text-left text-[15px] leading-relaxed text-foreground">{part.body}</p>
                    <p dir={textDir} className="text-left text-[13px] text-muted">
                        <Link href="/products?tab=parts" target="_blank" rel="noopener" className="underline hover:no-underline">
                            {t("pageParts.fixedHere")}
                        </Link>
                    </p>
                </div>
            );
        default:
            return null;
    }
}

/** One thing per line; the lines are kept as typed, blank ones and all, until the store page skips them. */
function ListField({ value, onChange, labelledBy }: Omit<FieldProps, "part">) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const lines = Array.isArray(value) && value.every((v) => typeof v === "string") ? (value as string[]) : [];
    return (
        <div className="space-y-1.5">
            <textarea
                dir="auto"
                rows={Math.max(3, lines.length + 1)}
                aria-labelledby={labelledBy}
                aria-describedby={`${labelledBy}-help`}
                value={lines.join("\n")}
                onChange={(e) => onChange(e.target.value.split("\n"))}
                className={cn(box, "resize-y")}
            />
            <p id={`${labelledBy}-help`} dir={textDir} className="text-left text-[13px] text-muted">{t("pageParts.list.help")}</p>
        </div>
    );
}

/** A product's table, or a new one: the part's own headings and one empty row. */
const asTable = (value: PartValue | undefined, headings: string[]): string[][] => {
    if (Array.isArray(value) && value.length > 0 && value.every(Array.isArray)) return value as string[][];
    const head = headings.length > 0 ? headings : ["", ""];
    return [head, head.map(() => "")];
};

/** Headings on the first row, then rows; add or take out rows and columns. */
function TableField({ value, headings, onChange, labelledBy }: Omit<FieldProps, "part"> & { headings: string[] }) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const rows = asTable(value, headings);
    const cols = Math.max(...rows.map((r) => r.length));
    const set = (r: number, c: number, text: string) =>
        onChange(rows.map((row, i) => (i === r ? Array.from({ length: cols }, (_, j) => (j === c ? text : row[j] ?? "")) : row)));
    return (
        <div className="space-y-2">
            <div role="group" aria-labelledby={labelledBy} className="overflow-x-auto">
                <div className="inline-grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(120px, 1fr)) 32px` }}>
                    {rows.map((row, r) => (
                        <div key={r} className="contents">
                            {Array.from({ length: cols }, (_, c) => {
                                const cell = (
                                    <input
                                        key={c}
                                        dir="auto"
                                        aria-label={r === 0 ? t("pageParts.table.heading", { col: c + 1 }) : t("pageParts.table.cell", { row: r, col: c + 1 })}
                                        value={row[c] ?? ""}
                                        onChange={(e) => set(r, c, e.target.value)}
                                        className={cn(box, "h-10 py-0 text-[14px]", r === 0 && "bg-[var(--background)] pe-9 font-semibold")}
                                    />
                                );
                                if (r > 0 || cols < 2) return cell;
                                // The column's × sits in its heading: under the table it read as "delete this row".
                                return (
                                    <div key={c} className="relative">
                                        {cell}
                                        <button
                                            type="button"
                                            aria-label={t("pageParts.table.removeCol", { n: c + 1 })}
                                            onClick={() => onChange(rows.map((cells) => cells.filter((_, j) => j !== c)))}
                                            className="absolute end-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[var(--card-bg)] hover:text-foreground"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                );
                            })}
                            {r > 0 && rows.length > 2 ? (
                                <button
                                    type="button"
                                    aria-label={t("pageParts.table.removeRow", { n: r })}
                                    onClick={() => onChange(rows.filter((_, i) => i !== r))}
                                    className="flex h-10 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-[var(--background)] hover:text-foreground"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            ) : (
                                <span />
                            )}
                        </div>
                    ))}
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => onChange([...rows, Array.from({ length: cols }, () => "")])}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--background)] px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-[var(--card-border)]/45"
                >
                    <Plus aria-hidden className="h-3.5 w-3.5" />
                    {t("pageParts.table.addRow")}
                </button>
                {cols < 6 && (
                    <button
                        type="button"
                        onClick={() => onChange(rows.map((row) => [...row, ""]))}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--background)] px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-[var(--card-border)]/45"
                    >
                        <Plus aria-hidden className="h-3.5 w-3.5" />
                        {t("pageParts.table.addCol")}
                    </button>
                )}
                <span dir={textDir} className="text-[13px] text-muted">{t("pageParts.table.help")}</span>
            </div>
        </div>
    );
}

/** What a part of the owner's holds, for its folded tile; null when nothing yet. */
export function customPartPreview(part: PagePart, value: PartValue | undefined, t: (key: string, vars?: Record<string, string | number>) => string): string | null {
    switch (part.kind) {
        case "text":
            return typeof value === "string" && value.trim() ? value.trim() : null;
        case "list": {
            const items = listItems(value);
            return items.length > 0 ? items.join(" · ") : null;
        }
        case "table": {
            const rows = tableRows(value);
            return rows.length > 1 ? `${rows[0].filter(Boolean).join(" · ")} · ${t("pageParts.table.rows", { count: rows.length - 1 })}` : null;
        }
        case "fixed":
            return part.body?.trim() || null;
        default:
            return null;
    }
}

/** A count beside a filled part's title, like the note cards' and specs'. */
export function customPartMeta(part: PagePart, value: PartValue | undefined): number | null {
    if (part.kind === "list") return listItems(value).length || null;
    if (part.kind === "table") return Math.max(0, tableRows(value).length - 1) || null;
    return null;
}
