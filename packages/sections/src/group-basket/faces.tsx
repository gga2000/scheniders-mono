import { cn } from "../helpers/utils";

/** Behind the white letter of each name, in the order they came in. White reads on every one (4.5:1 or more). */
const COLOURS = ["#b0552b", "#7a4bb0", "#1f7a8c", "#2f6b3f", "#9c3b5e", "#3f5aa8"];

const CIRCLE = "flex shrink-0 items-center justify-center rounded-full font-bk-display text-[15px] font-bold leading-none";

/** Somebody in a shared basket: the first letter of their name, in the colour of their place in it. */
export function Face({ name, place, className }: { name: string; place: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn(CIRCLE, "h-[34px] w-[34px] text-white", className)} style={{ backgroundColor: COLOURS[place % COLOURS.length] }}>
      {[...name][0]?.toUpperCase()}
    </span>
  );
}

/** Everybody in it, side by side. `ring` is the colour of what they stand on. The names are said in words elsewhere. */
export function Faces({ names, rtl, ring }: { names: readonly string[]; rtl: boolean; ring: string }) {
  const shown = names.length > 3 ? names.slice(0, 2) : names;
  const next = cn("h-9 w-9 border-2", rtl ? "-mr-2.5" : "-ml-2.5");
  return (
    <span aria-hidden="true" data-group-faces="" className={cn("flex shrink-0", rtl && "flex-row-reverse")}>
      {shown.map((name, i) => (
        <Face key={i} name={name} place={i} className={cn(i === 0 ? "h-9 w-9 border-2" : next, ring, i === 2 && "max-[374px]:hidden")} />
      ))}
      {names.length > shown.length ? <span className={cn(CIRCLE, next, ring, "bg-bk-surface text-[13px] tabular-nums text-bk-ink")}>+{names.length - shown.length}</span> : null}
    </span>
  );
}
