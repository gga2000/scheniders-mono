// The buying sheet is a white enamel plate: a thin blue line runs inside its
// edge where it meets the photo, and fades away from there.

const FADE = "[mask-image:linear-gradient(#000_35%,transparent)] [-webkit-mask-image:linear-gradient(#000_35%,transparent)]";

export function EnamelSeam({ rtl }: { rtl: boolean }) {
  return (
    <>
      <span className={`absolute inset-x-[7px] top-[7px] h-24 rounded-t-[1.6rem] border-[2.5px] border-b-0 border-bk-primary lg:hidden ${FADE}`} />
      <span className={`absolute inset-y-[14px] hidden border-l-[3px] border-bk-primary lg:block ${rtl ? "left-auto right-[14px]" : "left-[14px]"}`} />
    </>
  );
}
