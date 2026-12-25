import type { ConsoleLang } from "@/lib/console-lang";
import { LIST_PAGES, listNames, type CheckDetail } from "@/lib/system-status";

/** Where a step is done, for its own button: a page of ours, or another site in a new tab. */
export interface HelpLink {
  href: string;
  label: string;
  newTab: boolean;
}

/** One step in words; a name to look for on another site stands between backticks. */
export interface HelpStep {
  say: string;
  /** What the words end on: the names to fill in over there, each one whole and ready to copy. */
  names?: readonly string[];
  link?: HelpLink;
}

/**
 * What a red or amber part means for shops and staff, and the next step, for
 * its row on «System status». Each line is true of what the check really saw
 * (lib/system-status.ts), and a guess is written as one. Undoing an update is
 * docs/RUNBOOK.md's "Undo a bad deploy" in one line.
 */
export interface PartHelp {
  means: string;
  /** The next step, or the steps in their order. Empty: nothing for this person to do now. */
  todo: readonly HelpStep[];
}

export interface HelpFor {
  lang: ConsoleLang;
  /** A super admin can undo an update or change a setting; staff are told who has it in hand. */
  superAdmin: boolean;
  /** The demo store's address, or null when there is none. */
  demoStore: string | null;
}

/** Vercel's own page of settings: it asks which project, then opens the keys. */
const VERCEL_KEYS_URL = "https://vercel.com/d?to=%2F%5Bteam%5D%2F%5Bproject%5D%2Fsettings%2Fenvironment-variables";

/** The help for what a check found, or null for a part that runs or has nothing to say. */
export function partHelp(detail: CheckDetail, { lang, superAdmin, demoStore }: HelpFor): PartHelp | null {
  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const demoLink: HelpLink | undefined = demoStore === null ? undefined : { href: demoStore, label: t("Open the demo store", "افتح المتجر التجريبي"), newTab: true };
  const page = (href: string, label: string): HelpLink => ({ href, label, newTab: false });

  // A red part rings every super admin's phone; staff only need the words for a merchant who asks.
  const red = (means: string, todo: string | readonly HelpStep[], link?: HelpLink): PartHelp =>
    superAdmin
      ? { means, todo: typeof todo === "string" ? [{ say: todo, link }] : todo }
      : {
          means,
          todo: [
            {
              say: t(
                "The super admins get an alert on the phone for this. If a merchant asks, say we are working on it.",
                "السوبر أدمن يوصلهم تنبيه عالموبايل. إذا سألك تاجر، كله دا نشتغل عليها.",
              ),
            },
          ],
        };
  const amber = (means: string, todo: string): PartHelp => ({ means, todo: superAdmin ? [{ say: todo }] : [] });

  const tryAnOrder = t(
    "Try an order in the demo store. If it does not go through, take back the last update: Vercel, Instant Rollback.",
    "جرّب طلب بالمتجر التجريبي. إذا ما عبر، رجّع آخر تحديث: Vercel، زر Instant Rollback.",
  );

  switch (detail.code) {
    case "orders_stopped":
      return red(
        t("Either shoppers cannot order, or few people are coming to the stores.", "لو الزباين ما يكدرون يطلبون، لو قليل اللي دا يدخلون المتاجر."),
        tryAnOrder,
        demoLink,
      );
    case "orders_quiet":
    case "orders_none":
      return {
        // The check places an order itself (system-checks.ts, checkoutFault); a person's own browser is the one thing it cannot try.
        means: t(
          "It can be the ads or quiet days. If ordering itself broke, Store pages would be red too.",
          "يمكن الإعلانات أو أيام هادية. لو الطلب نفسه عطلان، «صفحات المتاجر» هم تصير حمرة.",
        ),
        todo: [{ say: t("To be sure, try an order in the demo store from your phone.", "حتى تتأكد، جرّب طلب بالمتجر التجريبي من موبايلك."), link: demoLink }],
      };
    case "store_failed":
      return red(
        t(
          "The demo store does not open. Every store runs on the same app, so the others are likely down too.",
          "المتجر التجريبي ما يفتح. كل المتاجر على نفس التطبيق، فعلى الأغلب هي هم ما تفتح.",
        ),
        t(
          "Open it on your phone. If it does not open, take back the last update: Vercel, Instant Rollback.",
          "افتحه من موبايلك. إذا ما فتح، رجّع آخر تحديث: Vercel، زر Instant Rollback.",
        ),
        demoLink,
      );
    case "store_no_checkout":
      return red(
        t(
          "Shoppers can look, but an order does not go through. Every store takes orders the same way, so the others likely lose orders too.",
          "الزباين يتفرجون بس الطلب ما يعبر. كل المتاجر تاخذ الطلب بنفس الطريقة، فعلى الأغلب هي هم دا تخسر طلبات.",
        ),
        tryAnOrder,
        demoLink,
      );
    case "store_slow":
      return amber(
        t("Shoppers wait for a store to open, and some leave.", "الزباين ينتظرون المتجر يفتح، وبعضهم يطلعون."),
        t(
          "Wait for the next checks. If it stays for an hour, look at Supabase, Reports: the database may be busy.",
          "انتظر الفحوصات الجاية. إذا بقى ساعة، شوف Supabase، قسم Reports: يمكن قاعدة البيانات مضغوطة.",
        ),
      );
    case "prime_login_refused":
      return red(
        t("New parcels do not reach Prime, and statuses and payments are not read back.", "الطرود الجديدة ما توصل لبرايم، والحالات والدفعات ما تنقري."),
        [
          { say: t("Ask Prime for new login keys.", "اطلب من برايم مفاتيح دخول جديدة.") },
          {
            say: t("Put them in Vercel, project `scheniders-platform`, under these names:", "حطها بـ Vercel، بمشروع `scheniders-platform`، بهالأسماء:"),
            // The names lib/env.ts of the merchant app reads them by.
            names: ["PRIME_SYSTEM_CODE", "PRIME_PASSWORD", "PRIME_INITIAL_TOKEN"],
            link: { href: VERCEL_KEYS_URL, label: t("Open Vercel", "افتح Vercel"), newTab: true },
          },
          {
            say: t(
              "The app's next update brings the link back. If none is due today, ask whoever updates the app for one.",
              "الربط يرجع ويا التحديث الجاي للتطبيق. إذا ماكو تحديث اليوم، اطلبه من اللي يحدّث التطبيق.",
            ),
          },
        ],
      );
    case "prime_stale":
      return red(
        t("The parcel statuses and Prime's payments in the app are old.", "حالات الطرود ودفعات برايم بالتطبيق قديمة."),
        t(
          "Open Prime's own site. If it does not open either, wait for them. If it does, look at Hourly jobs on this page.",
          "افتح موقع برايم. إذا هو هم ما يفتح، انتظرهم. إذا يفتح، شوف «شغل النظام كل ساعة» بهالصفحة.",
        ),
      );
    case "prime_errors":
      return amber(
        t("Some parcels did not reach Prime, or their status was not read back.", "بعض الطرود ما وصلت لبرايم، أو حالتها ما انقرت."),
        t(
          "It is tried again every 5 minutes. If a shop writes about it, «Check this shop» in its Support chat shows what Prime answered.",
          "يجرّب وحده كل 5 دقايق. إذا كتبلنا متجر عنها، زر «افحص هذا المتجر» بمحادثته يراويك شنو جاوب برايم.",
        ),
      );
    case "jobs_failed":
      return red(
        detail.problems === 1
          ? t("The work of this job waits until it runs again.", "شغلها ينتظر لحد ما ترجع تشتغل.")
          : t("The work of these jobs waits until they run again.", "شغلهن ينتظر لحد ما يرجعن يشتغلن."),
        t("It tries again at its next time. If it does not run then, it needs a fix in the code.", "تجرّب من جديد بوكتها الجاي. إذا ما اشتغلت هم، يرادلها تصليح بالكود."),
      );
    case "lists_failed": {
      const names = listNames(detail.failed, lang);
      const first = detail.failed.map((name) => LIST_PAGES[name]).find((found) => found !== undefined);
      return red(
        t(`Staff see an error instead of ${names}.`, `الفريق يشوف خطأ بدل ${names}.`),
        t("Open the page to be sure. If it shows an error, it needs a fix in the code.", "افتح الصفحة حتى تتأكد. إذا بيها خطأ، يرادلها تصليح بالكود."),
        first && page(first.href, t("Open the page", "افتح الصفحة")),
      );
    }
    case "lists_slow":
      return amber(
        t("The page opens, but staff wait for it.", "الصفحة تفتح، بس الفريق ينتظرها."),
        t("Nothing now. If it stays for a day, it needs a look in the code.", "ماكو شي هسه. إذا بقت يوم كامل، يرادلها نظرة بالكود."),
      );
    case "receipts_long":
      return {
        means: t("Shops paid, and the money is not in their wallets yet.", "متاجر دفعت، والفلوس بعدها ما وصلت لمحافظها."),
        todo: [{ say: t("Check the receipts, the oldest first.", "افحص الوصولات، الأقدم أول."), link: page("/payments", t("Open the receipts", "افتح الوصولات")) }],
      };
    case "phone_failing":
      return red(
        t("Merchants' phones do not ring for new orders. The orders still show in their app.", "موبايلات التجار ما ترن للطلب الجديد. الطلبات نفسها تبين بتطبيقهم."),
        t(
          "If it is still red in an hour, it needs a fix in the code. Each alert that did not go is kept with its reason.",
          "إذا بقى أحمر ساعة، يرادله تصليح بالكود. كل تنبيه ما راح محفوظ وياه السبب.",
        ),
      );
    case "phone_some_failed":
      return amber(
        t("Some phones did not ring for a new order. The orders still show in the app.", "بعض الموبايلات ما رنت لطلب جديد. الطلبات نفسها تبين بالتطبيق."),
        t("Nothing now. It turns red when no phone rings.", "ماكو شي هسه. يصير أحمر إذا ولا موبايل رن."),
      );
    case "whatsapp_refused":
      return red(
        t("Order messages do not reach customers: Interakt says its balance is empty.", "رسائل الطلبات ما توصل للزباين: إنتراكت يكول الرصيد خلصان."),
        t("They go out again once the balance is topped up.", "ترجع تطلع بس ينشحن الرصيد."),
      );
    default:
      return null;
  }
}
