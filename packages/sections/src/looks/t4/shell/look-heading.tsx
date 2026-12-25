import { Title } from "./title";

/** The words above a grid in the look's own heading (`t4s-heading` …). */
export function LookHeading({ heading, subheading, className }: { heading: string; subheading: string; className: string }) {
  return (
    <div className={className}>
      <Title text={heading} field="heading_i18n" />
      {subheading && <p data-i18n-field="subheading_i18n">{subheading}</p>}
    </div>
  );
}
