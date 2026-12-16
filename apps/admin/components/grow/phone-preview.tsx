import { Bell } from "lucide-react";
import { useT } from "@/lib/console-lang";

/**
 * How a group message reaches an owner's phone: the lock-screen alert on
 * top, the bell's row in the merchant app below. Both show the words as the
 * owner will read them (title "Fermi", the words cut at the same place).
 */
export function PhonePreview({ body, testShopName }: { body: string; testShopName?: string | null }) {
  const t = useT();
  const words = body.trim();
  const shown = words || t("Your words show here.", "كلامك يطلع هنا.");

  return (
    <figure aria-label={t("How it looks on the phone", "شلون يبين بالتلفون")} className="mx-auto w-[260px]">
      <div className="rounded-[38px] bg-[#1E1E1E] p-2.5 shadow-xl shadow-black/15">
        <div className="relative overflow-hidden rounded-[30px] bg-gradient-to-b from-[#2b2b33] via-[#34343d] to-[#4a4552] px-3 pb-5 pt-9">
          <div className="absolute left-1/2 top-2.5 h-5 w-20 -translate-x-1/2 rounded-full bg-black" aria-hidden />
          <p className="text-center text-[44px] font-semibold leading-none tracking-tight text-white/90 tabular-nums" aria-hidden>
            9:41
          </p>
          <p className="mb-5 mt-1 text-center text-[13px] text-white/60" aria-hidden>
            {t("Tuesday", "الثلاثاء")}
          </p>

          <div className="rounded-2xl bg-white/85 p-3 backdrop-blur motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2">
            <div className="mb-1 flex items-center gap-2">
              <span className="grid h-5 w-5 place-items-center rounded-md bg-[#1E1E1E] text-[13px] font-bold leading-none text-[#EFFF00]" aria-hidden>
                F
              </span>
              <span className="text-[13px] font-semibold text-[#1E1E1E]">Fermi</span>
              <span className="ml-auto text-[13px] text-[#1E1E1E]/50">{t("now", "هسه")}</span>
            </div>
            <p dir="auto" className={`line-clamp-4 text-[13px] leading-snug ${words ? "text-[#1E1E1E]" : "text-[#1E1E1E]/40"}`}>
              {shown}
            </p>
          </div>

          <div className="mt-3 rounded-2xl bg-white p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#1E1E1E]/60">
              <Bell className="h-3.5 w-3.5" aria-hidden />
              {t("In the app", "داخل التطبيق")}
            </div>
            <p dir="auto" className={`line-clamp-3 text-[13px] leading-snug ${words ? "text-[#1E1E1E]" : "text-[#1E1E1E]/40"}`}>
              {shown}
            </p>
          </div>
        </div>
      </div>
      {testShopName && (
        <figcaption className="mt-3 text-center text-[13px] text-foreground/60" dir="auto">
          {t(`The test goes to your shop: ${testShopName}`, `التجربة توصل لمتجرك: ${testShopName}`)}
        </figcaption>
      )}
    </figure>
  );
}
