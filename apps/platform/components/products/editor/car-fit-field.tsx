"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toLatinDigits } from "@scheniders/shared";
import { carLabel, readCarFits, suggestCars, writeCarFits, type CarFit, type CarFits } from "@scheniders/shared/car-fit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** One car while it is edited: its years as typed, a half-typed one included. */
interface CarRow {
    car: string;
    from: string;
    to: string;
}
interface CarList {
    all: boolean;
    rows: CarRow[];
}

const OFFERED = 6;
const isYear = (text: string) => /^(19[6-9]|20[0-4])\d$/.test(text);

const toRow = (fit: CarFit): CarRow => ({ car: fit.car, from: String(fit.from ?? ""), to: String(fit.to ?? "") });
const toFit = ({ car, from, to }: CarRow): CarFit => ({
    car,
    ...(isYear(from) ? { from: Number(from) } : {}),
    ...(isYear(to) ? { to: Number(to) } : {}),
});

function read(line: string): CarList {
    const fits = readCarFits(line);
    return fits === "all" ? { all: true, rows: [] } : { all: false, rows: (fits ?? []).map(toRow) };
}
function fitsOf({ all, rows }: CarList): CarFits | null {
    if (all) return "all";
    return rows.length > 0 ? rows.map(toFit) : null;
}
/** What the product keeps of a list; "" for an empty one. */
function lineOf(list: CarList): string {
    const fits = fitsOf(list);
    return fits ? writeCarFits(fits, "ar") : "";
}

const YEAR =
    "w-16 rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-2 py-1 text-center text-sm tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]";

/**
 * The cars a product fits, one row each with its years, or every car at
 * once. The store reads them to answer the shopper's own car
 * (car_check, car_picker). Kept as one line of words (car-fit.ts), so the
 * detail stays a plain text one.
 */
export function CarFitField({
    name,
    value,
    onSave,
    onClear,
}: {
    name: string;
    value: unknown;
    onSave: (v: { ar: string; en: string }) => void;
    onClear: () => void;
}) {
    const { t, language } = useLanguage();
    const textDir = useTextDir();
    const words = (value ?? {}) as Record<string, string>;
    const saved = words.ar || words.en || "";
    const [list, setList] = useState(() => read(saved));
    const [text, setText] = useState("");
    // A change from outside («رجّع الكل», the next product) is read again; the one made here is already on screen.
    const [seen, setSeen] = useState(saved);
    if (saved !== seen) {
        setSeen(saved);
        if (saved !== lineOf(list)) setList(read(saved));
    }

    const write = (next: CarList) => {
        setList(next);
        const fits = fitsOf(next);
        if (fits) onSave({ ar: writeCarFits(fits, "ar"), en: writeCarFits(fits, "en") });
        else onClear();
    };
    const setRow = (at: number, change: Partial<CarRow>) =>
        write({ ...list, rows: list.rows.map((row, i) => (i === at ? { ...row, ...change } : row)) });
    const has = (car: string) => list.rows.some((row) => carLabel(row.car, "ar") === carLabel(car, "ar"));
    /** One car or a pasted list of them, years and all. */
    const add = (typed: string) => {
        setText("");
        const fits = readCarFits(typed);
        if (fits === "all") write({ ...list, all: true });
        else if (fits) write({ all: false, rows: [...list.rows, ...fits.map(toRow)] });
    };
    const offered = suggestCars(text, language, OFFERED + list.rows.length).filter((car) => !has(car));

    const yearBox = (row: CarRow, at: number, edge: "from" | "to") => (
        <label className="flex items-center gap-1.5 text-xs text-muted">
            {t(`attributes.cars.${edge}`)}
            <input
                inputMode="numeric"
                maxLength={4}
                className={YEAR}
                value={row[edge]}
                placeholder={t("attributes.cars.anyYear")}
                aria-label={`${carLabel(row.car, language)}: ${t(`attributes.cars.${edge}`)}`}
                onChange={(e) => setRow(at, { [edge]: toLatinDigits(e.target.value).replace(/\D/g, "") })}
                // Typed the wrong way round: the earlier year goes first.
                onBlur={() => isYear(row.from) && isYear(row.to) && row.from > row.to && setRow(at, { from: row.to, to: row.from })}
            />
        </label>
    );

    return (
        <div className="space-y-2" data-car-fit>
            <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">{name}</span>
                <button
                    type="button"
                    aria-pressed={list.all}
                    onClick={() => write({ ...list, all: !list.all })}
                    className={cn(
                        "rounded-lg border px-3 py-1.5 text-sm transition-colors",
                        list.all ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--card-border)] hover:bg-[var(--background)]",
                    )}
                >
                    {t("attributes.cars.all")}
                </button>
            </div>

            {!list.all && (
                <>
                    {list.rows.length > 0 && (
                        <ul className="divide-y divide-[var(--card-border)] rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)]">
                            {list.rows.map((row, i) => (
                                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
                                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                                        <bdi>{carLabel(row.car, language)}</bdi>
                                    </span>
                                    <span dir={textDir} className="flex items-center gap-3">
                                        {yearBox(row, i, "from")}
                                        {yearBox(row, i, "to")}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => write({ ...list, rows: list.rows.filter((_, at) => at !== i) })}
                                        aria-label={`${t("attributes.value.clear")} ${carLabel(row.car, language)}`}
                                        className="-me-1 grid size-8 place-items-center rounded-lg text-muted hover:bg-[var(--background)] hover:text-foreground"
                                    >
                                        <X className="size-3.5" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <input
                        dir="auto"
                        className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-left text-sm focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
                        value={text}
                        placeholder={t("attributes.cars.placeholder")}
                        aria-label={`${name}: ${t("attributes.cars.placeholder")}`}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            add(text);
                        }}
                        // Typed and left is meant: it waits for «احفظ» like any other field. Another window is not leaving.
                        onBlur={(e) => document.activeElement !== e.currentTarget && add(text)}
                    />
                    {offered.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {offered.slice(0, OFFERED).map((car) => (
                                <button
                                    key={car}
                                    type="button"
                                    // Keeps the box in focus, so what was typed is replaced by this car and not added beside it.
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => add(car)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-sm text-foreground transition-colors hover:bg-[var(--background)]"
                                >
                                    <Plus className="size-3 text-muted" />
                                    <bdi>{car}</bdi>
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}
            <p dir={textDir} className="text-left text-xs text-muted">
                {t("attributes.cars.help")}
            </p>
        </div>
    );
}
