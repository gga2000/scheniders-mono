"use client";

import { ExternalLink, FileSpreadsheet, Send } from "lucide-react";
import { MAIN_BUTTON, QUIET_BUTTON } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { OWNER_APP } from "@/lib/owner-app-words";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import { setupStepDone, storeAddress, type SetupFacts, type SetupStepKey } from "@/lib/shop-setup";
import { PriceForm } from "./price-form";

export interface StepBodyProps {
  facts: SetupFacts;
  /** The filled WhatsApp message with the store link. */
  linkMessage: string;
  onLinkSent: () => void;
  onSavePrices: (prices: { baghdad: number; others: number }) => void;
  savingPrices: boolean;
  busy: boolean;
}

/** Whether a step has something to say or press; one that is done and needs nothing more is a line only. */
export function stepOpens(facts: SetupFacts, step: SetupStepKey): boolean {
  return !setupStepDone(facts, step) || step === "products" || step === "store_link";
}

/** What staff say and press for one step. The bars mark the buttons on the owner's screen. */
export function StepBody({ step, ...props }: StepBodyProps & { step: SetupStepKey }) {
  switch (step) {
    case "products":
      return <ProductsStep facts={props.facts} />;
    case "logo":
      return <LogoStep />;
    case "delivery":
      return <DeliveryStep {...props} />;
    case "test_order":
      return <TestOrderStep slug={props.facts.slug} />;
    case "store_link":
      return <StoreLinkStep {...props} />;
  }
}

const { products, addProduct, store, storeEditor, brand, publish } = OWNER_APP;

/** The line staff read to the owner; the names between bars stand out, since the owner looks for them. */
function Say({ text }: { text: string }) {
  return (
    <p className="name-dir max-w-[74ch] text-pretty text-[14px] leading-relaxed text-foreground/75">
      {text.split("|").map((part, i) => (i % 2 === 1 ? <b key={i} className="font-semibold text-foreground">{part}</b> : part))}
    </p>
  );
}

function ProductsStep({ facts }: { facts: SetupFacts }) {
  const t = useT();
  return (
    <>
      <Say
        text={
          setupStepDone(facts, "products")
            ? t("More products? Take the owner's Excel file on WhatsApp and add them all at once.", "عنده منتجات بعد؟ خليه يدز ملف الإكسل واتساب وضيفهن كلهن سوة.")
            : t(
                `Ask the owner to open |${products.en}|, press |${addProduct.en}|, and add one with a photo and a price. If they have an Excel file, take it on WhatsApp and add it for them.`,
                `كول له: افتح |${products.ar}|، اضغط |${addProduct.ar}|، وحط صورة وسعر. وإذا عنده ملف إكسل خليه يدزه واتساب وانت ضيفه.`,
              )
        }
      />
      <div>
        <a href={`/merchants/${facts.tenant_id}/import`} target="_blank" rel="noopener" className={QUIET_BUTTON}>
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          {t("Add from Excel", "ضيف من إكسل")}
        </a>
      </div>
    </>
  );
}

function LogoStep() {
  const t = useT();
  return (
    <Say
      text={t(
        `Ask the owner to open |${store.en}|, then |${storeEditor.en}|, then |${brand.en}|, add their logo and press |${publish.en}|. No logo yet? The store name is fine for now.`,
        `كول له: افتح |${store.ar}|، بعدين |${storeEditor.ar}|، بعدين |${brand.ar}|، حط شعارك واضغط |${publish.ar}|. ما عنده شعار؟ اسم المتجر يكفي هسه.`,
      )}
    />
  );
}

function DeliveryStep({ facts, onSavePrices, savingPrices, busy }: StepBodyProps) {
  const t = useT();
  if (facts.delivery_in_draft) {
    return (
      <Say
        text={t(
          `The owner set the prices but did not publish them, so customers do not see them yet. Ask them to open |${store.en}|, then |${storeEditor.en}|, and press |${publish.en}|.`,
          `صاحب المتجر حدد الأسعار بس بعده ما نشرها، فالزبون ما يشوفها. كول له: افتح |${store.ar}|، بعدين |${storeEditor.ar}|، واضغط |${publish.ar}|.`,
        )}
      />
    );
  }
  return (
    <>
      <Say text={t("Ask what the customer pays for delivery, type both prices, and read them back before you save.", "اسأله شكد يدفع الزبون توصيل، اكتب السعرين، واقراهم عليه قبل ما تحفظ.")} />
      <PriceForm onSave={onSavePrices} saving={savingPrices} busy={busy} />
    </>
  );
}

function TestOrderStep({ slug }: { slug: string | null }) {
  const t = useT();
  return (
    <>
      <Say
        text={t(
          "Open the store together. The owner orders from their own phone like a customer, then sees the order land on their Orders page.",
          "افتحوا المتجر سوة. صاحب المتجر يطلب من تلفونه مثل أي زبون، ويشوف الطلب يوصل بصفحة الطلبات.",
        )}
      />
      {slug && (
        <div>
          <a href={`https://${storeAddress(slug)}`} target="_blank" rel="noopener" className={QUIET_BUTTON}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            {t("Open the store", "افتح المتجر")}
          </a>
        </div>
      )}
    </>
  );
}

function StoreLinkStep({ facts, linkMessage, onLinkSent }: StepBodyProps) {
  const t = useT();
  const sent = setupStepDone(facts, "store_link");
  const number = ownerWhatsAppNumber(facts.owner_phone);
  if (!facts.slug) return <Say text={t("This shop has no store link yet.", "هذا المتجر ما عنده رابط بعد.")} />;
  if (!number) {
    return (
      <Say
        text={`${t("The owner's phone is not an Iraqi mobile, so WhatsApp cannot open. Read them the address:", "رقم صاحب المتجر مو موبايل عراقي، فالواتساب ما ينفتح. اقراله الرابط:")} |${storeAddress(facts.slug)}|`}
      />
    );
  }
  return (
    <>
      <p className="name-dir max-w-[74ch] whitespace-pre-line rounded-xl bg-foreground/[0.04] px-4 py-3 text-[14px] leading-relaxed text-foreground/80" lang="ar">
        {linkMessage}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={whatsAppChatLink(number, linkMessage)}
          target="_blank"
          rel="noopener"
          className={sent ? QUIET_BUTTON : MAIN_BUTTON}
          onClick={() => {
            if (facts.call && !sent) onLinkSent();
          }}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {sent ? t("Send it again", "دزه مرة ثانية") : t("Send on WhatsApp", "دزه بالواتساب")}
        </a>
        {!facts.call && !sent && <p className="text-[13px] text-foreground/65">{t("Start the call first, so this step ticks itself.", "ابدي الاتصال أول، حتى الخطوة تتأشر وحدها.")}</p>}
      </div>
    </>
  );
}
