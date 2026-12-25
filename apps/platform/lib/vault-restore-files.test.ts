import { webcrypto } from "node:crypto";
import { describe, it, expect, vi } from "vitest";

/*
 * Fermi C14: new encrypted backups are .fermi files; backups and cloud copies
 * saved before the Fermi name are .scheniders files with the same inside, and
 * a restore must keep reading them. The old file here is built byte by byte in
 * the layout those backups have ([16-byte salt][12-byte IV][AES-GCM of the
 * JSON], PBKDF2-SHA-256 600,000 rounds), so a change to the format that would
 * lock merchants out of their old backups fails this test.
 */

vi.mock("@/lib/supabase", () => ({ supabase: {} }));
vi.mock("@/app/actions/vault", () => ({}));
vi.mock("@/app/actions/orders", () => ({ restoreOrdersAction: vi.fn() }));

import { encryptVaultData } from "./crypto-utils";
import { parseVaultFile } from "./vault-utils";
import { backupFileNames } from "./vault-paths";
import { VaultError } from "./vault-progress";

const KEY = "bags-house-2026";

/** A backup as the vault writes it today. */
const backup = {
    metadata: {
        version: "1.0.0",
        timestamp: "2026-11-29T09:00:00.000Z",
        counts: {
            orders: 1, products: 1, customers: 0, categories: 0, expenses: 0, customer_tags: 0, customer_tag_assignments: 0, customer_notes: 0,
            product_options: 0, product_variants: 1, product_images: 0, product_categories: 0, product_attribute_values: 0,
        },
    },
    data: {
        orders: [{ id: "o-1", order_id: "1001", status: "new", price: 25000 }],
        products: [{ id: "p-1", name: "حقيبة جلد", price: 25000 }],
        customers: [],
        categories: [],
        expenses: [],
        customer_tags: [],
        customer_tag_assignments: [],
        customer_notes: [],
        product_options: [],
        product_variants: [{ id: "v-1", product_id: "p-1", name: "كبير", stock_quantity: 4 }],
        product_images: [],
        product_categories: [],
        product_attribute_values: [],
    },
};

/** A backup from before the smaller tables were added, the way the first .scheniders files hold it. */
const oldBackup = {
    metadata: { version: "1.0.0", timestamp: "2026-10-01T09:00:00.000Z", counts: { orders: 1, products: 0, customers: 0 } },
    data: { orders: [{ id: "o-1", order_id: "1001", status: "delivered", price: 25000 }], products: [], customers: [] },
};

/** An encrypted file in the old .scheniders layout, made without the app's own code. */
async function oldVaultBytes(data: object, key: string): Promise<Uint8Array<ArrayBuffer>> {
    const { subtle } = webcrypto;
    const salt = webcrypto.getRandomValues(new Uint8Array(16));
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const material = await subtle.importKey("raw", new TextEncoder().encode(key), "PBKDF2", false, ["deriveKey"]);
    const aes = await subtle.deriveKey(
        { name: "PBKDF2", salt, iterations: 600_000, hash: "SHA-256" },
        material,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt"],
    );
    const sealed = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(JSON.stringify(data))));
    const bytes = new Uint8Array(salt.length + iv.length + sealed.length);
    bytes.set(salt, 0);
    bytes.set(iv, salt.length);
    bytes.set(sealed, salt.length + iv.length);
    return bytes;
}

describe("Restoring vault files", () => {
    it("restores a new backup, saved under its .fermi name", async () => {
        const name = backupFileNames("2026-11-29").vault;
        expect(name).toBe("fermi_vault_2026-11-29.fermi");
        const file = new File([await encryptVaultData(backup, KEY)], name);
        await expect(parseVaultFile(file, KEY)).resolves.toEqual(backup);
    }, 30_000);

    it("still restores a backup or cloud copy saved as .scheniders before the Fermi name", async () => {
        const bytes = await oldVaultBytes(oldBackup, KEY);
        for (const name of ["scheniders_vault_2026-10-01.scheniders", "sync_2026-10-31T01-00-00-000Z.scheniders"]) {
            const restored = await parseVaultFile(new File([bytes], name), KEY);
            expect(restored.data.orders, name).toEqual(oldBackup.data.orders);
            expect(restored.metadata.counts, name).toEqual({ ...oldBackup.metadata.counts, categories: 0, expenses: 0, customer_tags: 0, customer_tag_assignments: 0, customer_notes: 0, product_options: 0, product_variants: 0, product_images: 0, product_categories: 0, product_attribute_values: 0 });
            expect(restored.data.customer_notes, name).toEqual([]);
            expect(restored.data.product_variants, name).toEqual([]);
        }
    }, 30_000);

    it("refuses the wrong key", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => {});
        const file = new File([await oldVaultBytes(oldBackup, KEY)], "scheniders_vault_2026-10-01.scheniders");
        const error = await parseVaultFile(file, "not-the-key-at-all").catch((e: unknown) => e);
        expect(error).toBeInstanceOf(VaultError);
        expect((error as VaultError).code).toBe("wrongKey");
        log.mockRestore();
    }, 30_000);

    it("asks for the key before opening either kind of vault file", async () => {
        for (const name of ["fermi_vault_2026-11-29.fermi", "scheniders_vault_2026-10-01.scheniders"]) {
            const error = await parseVaultFile(new File([new Uint8Array(64)], name)).catch((e: unknown) => e);
            expect((error as VaultError).code, name).toBe("passwordRequired");
        }
    });

    it("refuses a file it cannot read, by its name", async () => {
        for (const name of ["backup.json", "orders.csv"]) {
            const error = await parseVaultFile(new File(["{}"], name), KEY).catch((e: unknown) => e);
            expect((error as VaultError).code, name).toBe("unsupportedFormat");
        }
    });
});
