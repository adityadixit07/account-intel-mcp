/** Export records backing the export_contacts download URL. */
import { eq } from "drizzle-orm";
import { db } from "../client.js";
import { exports, type ExportRow } from "../schema.js";

export const exportRepo = {
  create(row: { token: string; contactIds: string[]; expiresAt: number }): void {
    db.insert(exports)
      .values({
        token: row.token,
        contactIds: JSON.stringify(row.contactIds),
        format: "csv",
        createdAt: Date.now(),
        expiresAt: row.expiresAt,
      })
      .run();
  },

  getByToken(token: string): ExportRow | undefined {
    return db.select().from(exports).where(eq(exports.token, token)).get();
  },
};
