/** The words above a grid in the look's own heading (`t4s-heading` …). */
export function LookHeading({ heading, subheading, className }: { heading: string; subheading: string; className: string }) {
  return (
    <div className={className}>
      <h2 data-i18n-field="heading_i18n">{heading}</h2>
      {subheading && <p data-i18n-field="subheading_i18n">{subheading}</p>}
    </div>
  );
}
