/**
 * The computer pages' own fields inside a phone sheet. They are written left to
 * right with their lines set by hand, so here a line follows the page's side,
 * and a switch, which only slides left to right, keeps its own. The small print
 * grows to a phone's sizes; under 16px an iPhone zooms the page into a field.
 */
export const COMPUTER_FIELDS = "[&_.text-left]:text-start! [&_.text-right]:text-end! [&_[role=switch]]:[direction:ltr] [&_fieldset]:min-w-0 [&_.text-xs]:text-[14px] [&_.text-sm]:text-[16px] [&_input]:text-[16px]! [&_textarea]:text-[16px]! [&_select]:text-[16px]!";
