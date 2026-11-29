export const VAULT_BUCKET = "vault_backups";

/** Roles that may use the Data Vault (export, cloud copies, restore). */
export const VAULT_ADMIN_ROLES: readonly string[] = ["admin", "super_admin"];

export const VAULT_AUDIT_ACTIONS = [
    "VAULT_EXPORT",
    "VAULT_CLOUD_SYNC",
    "VAULT_CLOUD_DOWNLOAD",
    "VAULT_RESTORE",
    "VAULT_CLOUD_DELETE",
] as const;

/**
 * An encrypted backup is a `.fermi` file. Backups made before the Fermi name
 * are `.scheniders` files with the same inside (salt, IV, AES-GCM, metadata
 * version 1.0.0), so a restore reads both, from the computer or the cloud.
 */
export const VAULT_FILE_EXTENSION = ".fermi";
const LEGACY_VAULT_FILE_EXTENSION = ".scheniders";

export type RestoreFileKind = "vault" | "excel";

/** What a restore makes of a file by its name: an encrypted vault (either name), an Excel backup, or nothing it can read. */
export function restoreFileKind(name: string): RestoreFileKind | null {
    const lower = name.toLowerCase();
    if (lower.endsWith(VAULT_FILE_EXTENSION) || lower.endsWith(LEGACY_VAULT_FILE_EXTENSION)) return "vault";
    if (lower.endsWith(".xlsx")) return "excel";
    return null;
}

/** The file types the restore picker offers. */
export const RESTORE_FILE_ACCEPT = [VAULT_FILE_EXTENSION, LEGACY_VAULT_FILE_EXTENSION, ".xlsx"].join(",");

/** The names of the files a download from the vault saves, for the day it was made (YYYY-MM-DD). */
export function backupFileNames(day: string): { vault: string; excel: string; csvPrefix: string } {
    return {
        vault: `fermi_vault_${day}${VAULT_FILE_EXTENSION}`,
        excel: `fermi_backup_${day}.xlsx`,
        csvPrefix: `fermi_backup_${day}`,
    };
}

/** Cloud copies: `sync_<time>.fermi`, and the `.scheniders` copies saved before the Fermi name. */
const CLOUD_VAULT_FILENAME = /^sync_[0-9A-Za-z-]+\.(?:fermi|scheniders)$/;

/** Only files this feature wrote: a name from the client can never reach another folder. */
export function isCloudVaultFilename(name: string): boolean {
    return CLOUD_VAULT_FILENAME.test(name);
}

/** The name of a new cloud copy made at `at`: the ISO time with `:` and `.` replaced, so names sort by time. */
export function cloudVaultFilename(at: Date): string {
    return `sync_${at.toISOString().replace(/[:.]/g, "-")}${VAULT_FILE_EXTENSION}`;
}

export function cloudVaultPath(tenantId: string, filename: string): string {
    return `${tenantId}/${filename}`;
}

/** Manual cloud copies a store may hold; admins free space by deleting old copies from the page. */
export const MAX_CLOUD_VAULTS = 30;

/** Shortest vault key accepted: the key is the only thing protecting a file that holds every customer's details. */
export const MIN_VAULT_KEY_LENGTH = 10;

export function isVaultKeyLongEnough(key: string): boolean {
    return key.length >= MIN_VAULT_KEY_LENGTH;
}

/** Largest file the restore will read: it is decrypted and parsed in the browser, so a huge file would freeze the tab. */
export const MAX_RESTORE_FILE_BYTES = 100 * 1024 * 1024;
