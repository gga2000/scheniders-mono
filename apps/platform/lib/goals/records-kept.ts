/**
 * Start of the key each shop's records are kept under on a device (lib/goals/records.ts).
 * Sign-out deletes the keys that begin with it (auth-provider forgetDeviceData), so it
 * stands alone: every page loads that code.
 */
export const KEPT_RECORDS_PREFIX = "fermiRecords:";
