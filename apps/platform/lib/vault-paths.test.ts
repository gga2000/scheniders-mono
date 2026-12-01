import { describe, it, expect } from "vitest";
import {
    backupFileNames,
    cloudVaultFilename,
    cloudVaultPath,
    isCloudVaultFilename,
    isVaultKeyLongEnough,
    MIN_VAULT_KEY_LENGTH,
    RESTORE_FILE_ACCEPT,
    restoreFileKind,
    VAULT_FILE_EXTENSION,
} from "./vault-paths";

describe("vault paths", () => {
    it("accepts only files the sync feature writes", () => {
        expect(isCloudVaultFilename("sync_2026-11-29T01-00-00-000Z.fermi")).toBe(true);
        expect(isCloudVaultFilename("../other-tenant/sync_1.fermi")).toBe(false);
        expect(isCloudVaultFilename("sync_1.fermi/../../x")).toBe(false);
        expect(isCloudVaultFilename("orders.csv")).toBe(false);
        expect(isCloudVaultFilename("")).toBe(false);
    });

    it("keeps the cloud copies saved before the Fermi name", () => {
        expect(isCloudVaultFilename("sync_2026-10-31T01-00-00-000Z.scheniders")).toBe(true);
        expect(isCloudVaultFilename("../other-tenant/sync_1.scheniders")).toBe(false);
        expect(isCloudVaultFilename("sync_1.scheniders/../../x")).toBe(false);
    });

    it("names a new cloud copy .fermi, by its time, so the list can find it", () => {
        const name = cloudVaultFilename(new Date("2026-11-29T01:02:03.456Z"));
        expect(name).toBe("sync_2026-11-29T01-02-03-456Z.fermi");
        expect(isCloudVaultFilename(name)).toBe(true);
    });

    it("always places the file under the tenant folder", () => {
        expect(cloudVaultPath("t-1", "sync_a.fermi")).toBe("t-1/sync_a.fermi");
    });
});

describe("backup files", () => {
    it("names new downloads with the Fermi name", () => {
        expect(VAULT_FILE_EXTENSION).toBe(".fermi");
        expect(backupFileNames("2026-11-29")).toEqual({
            vault: "fermi_vault_2026-11-29.fermi",
            excel: "fermi_backup_2026-11-29.xlsx",
            csvPrefix: "fermi_backup_2026-11-29",
        });
        expect(Object.values(backupFileNames("2026-11-29")).join(" ")).not.toMatch(/scheniders/i);
    });

    it("restores a new .fermi vault, an old .scheniders one and an Excel backup, whatever the letter case", () => {
        expect(restoreFileKind("fermi_vault_2026-11-29.fermi")).toBe("vault");
        expect(restoreFileKind("scheniders_vault_2026-10-01.scheniders")).toBe("vault");
        expect(restoreFileKind("sync_2026-10-31T01-00-00-000Z.scheniders")).toBe("vault");
        expect(restoreFileKind("BACKUP.FERMI")).toBe("vault");
        expect(restoreFileKind("fermi_backup_2026-11-29.xlsx")).toBe("excel");
        expect(restoreFileKind("Backup.XLSX")).toBe("excel");
    });

    it("reads nothing else", () => {
        for (const name of ["backup.json", "orders.csv", "fermi_vault.fermi.txt", "fermi", ""]) {
            expect(restoreFileKind(name), name).toBeNull();
        }
    });

    it("offers both vault names and Excel in the file picker", () => {
        expect(RESTORE_FILE_ACCEPT.split(",")).toEqual([".fermi", ".scheniders", ".xlsx"]);
    });
});

describe("isVaultKeyLongEnough", () => {
    it("rejects keys shorter than the minimum and accepts the minimum itself", () => {
        expect(isVaultKeyLongEnough("a".repeat(MIN_VAULT_KEY_LENGTH - 1))).toBe(false);
        expect(isVaultKeyLongEnough("a".repeat(MIN_VAULT_KEY_LENGTH))).toBe(true);
        expect(isVaultKeyLongEnough("")).toBe(false);
    });
});
