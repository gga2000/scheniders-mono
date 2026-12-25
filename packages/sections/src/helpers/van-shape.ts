// The one van of the app: it leaves the merchant's dispatch desk full, and it
// drives the shopper's order up to the door. Drawn facing right, on a ground
// line at y = 0.

export const VAN_SHELL =
  "M12-142H196C212-142 221-137 229-125L254-86 284-76C296-72 302-64 302-50V-26C302-21 299-18 294-18H8C3-18 0-21 0-26V-130C0-137 5-142 12-142Z";
export const VAN_WINDOW =
  "M205-130C212-130 216-127 221-119L242-86C243-84 242-82 240-82H206C203-82 201-84 201-87V-126C201-128.5 202-130 205-130Z";
/** The middle of each wheel. */
export const VAN_WHEELS = [62, 238] as const;
