"use client";

import type { LookFooterProps } from "../../types";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { FooterExtras } from "../shell/footer-extras";
import { footerData } from "../shell/footer-data";
import { t4String } from "../shell/strings";

/** The page ends the way a visit to the market does: with the receipt. */
export function SellaFooter(props: LookFooterProps) {
  const f = footerData(props);
  return (
    <footer className={cn("t4m-foot", f.rtl && "[direction:rtl]")}>
      <div className="t4m-receipt">
        <h2>{f.name}</h2>
        {f.tagline && <p>{f.tagline}</p>}
        <div className="t4m-lines t4m-cols">
          {f.columns.map((col) => (
            <div key={col.heading}>
              <h3>{col.heading}</h3>
              {col.links.map((l) => (
                <StoreLink key={l.href} href={l.href}>
                  {l.label}
                </StoreLink>
              ))}
            </div>
          ))}
        </div>
        <div className="t4m-lines">
          {f.phone && (
            <a href={f.phone.href} className="t4m-line">
              {t4String("phone", f.locale)}
              <i />
              <bdi className="tabular-nums">{f.phone.text}</bdi>
            </a>
          )}
          {f.whatsappHref && (
            <a href={f.whatsappHref} target="_blank" rel="noopener noreferrer">
              {t4String("whatsapp", f.locale)}
            </a>
          )}
          {f.address.map((line, i) => (
            <p key={line} className="t4m-line">
              {i === 0 && t4String("address", f.locale)}
              <i />
              <b>{line}</b>
            </p>
          ))}
          <p className="t4m-line t4m-total">
            {t4String("payment", f.locale)}
            <b>{t4String("on_delivery", f.locale)}</b>
          </p>
        </div>
        <FooterExtras data={f} />
      </div>
      <p className="t4m-rights">{f.rights}</p>
    </footer>
  );
}
