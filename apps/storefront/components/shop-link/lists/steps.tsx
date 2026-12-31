import { cn } from "@scheniders/shared";

/** Where a list is on its way to the shop: `at` is the step it stands on. */
export function Steps({ names, at }: { names: readonly string[]; at: number }) {
  return (
    <ol className="grid grid-cols-4">
      {names.map((name, i) => (
        <li key={name} aria-current={i === at ? "step" : undefined} className={cn("relative grid justify-items-center gap-1.5 text-center text-[13px] font-semibold text-[#66605a]", i === at && "font-bold text-[#1d1715]")}>
          {i > 0 && <span className={cn("absolute right-1/2 top-[9px] h-[3px] w-full", i <= at ? "bg-[#d91f36]" : "bg-[#ddd5c9]")} />}
          <span className={cn("relative z-[1] size-[21px] rounded-full border-[3px]", i === at ? "border-[#1d1715] bg-[#ffd29a]" : i < at ? "border-[#d91f36] bg-[#d91f36]" : "border-[#ddd5c9] bg-white")} />
          {name}
        </li>
      ))}
    </ol>
  );
}
