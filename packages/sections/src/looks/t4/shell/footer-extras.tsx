"use client";

import { resolveI18n } from "@scheniders/shared";
import { chromeString } from "../../../helpers/chrome-strings";
import { InfoPanelNewsletterForm } from "../../../site_footer.parts";
import type { FooterData } from "./footer-data";

/** The parts of a footer only some shops fill in: social pages, the
 *  company's legal lines and the email sign-up. Nothing set, nothing drawn. */
export function FooterExtras({ data }: { data: FooterData }) {
  const { locale, newsletter } = data;
  if (!data.socials.length && !data.company && !data.license && !newsletter) return null;
  return (
    <div className="t4-foot-extras">
      {data.socials.length > 0 && (
        <div className="flex gap-1">
          {data.socials.map((s) => (
            <a
              key={s.key}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={s.label}
              className="grid h-11 w-11 place-items-center"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d={s.path} />
              </svg>
            </a>
          ))}
        </div>
      )}
      {data.company && (
        <p className="text-sm">
          {chromeString("company_legal_name_label", locale)} {data.company}
        </p>
      )}
      {data.license && (
        <p className="text-sm">
          {chromeString("business_license_label", locale)} {data.license}
        </p>
      )}
      {newsletter && (
        <InfoPanelNewsletterForm
          locale={locale}
          copy={resolveI18n(newsletter.copy_i18n, locale) || null}
          placeholder={resolveI18n(newsletter.placeholder_i18n, locale) || chromeString("newsletter_placeholder", locale)}
          buttonLabel={resolveI18n(newsletter.button_i18n, locale) || chromeString("newsletter_button", locale)}
          tenantId={data.tenantId}
        />
      )}
    </div>
  );
}
