/**
 * A settings form still reading: each field is a plain grey block and no
 * switch shows a side, so an empty box is never read as "nothing set".
 */
export const FIELDS_LOADING =
  "[&_input]:!bg-foreground/10 [&_input]:!text-transparent [&_input]:!opacity-100 [&_input]:!ring-0 [&_input]:placeholder:!text-transparent [&_input]:before:hidden motion-safe:[&_input]:animate-pulse";
