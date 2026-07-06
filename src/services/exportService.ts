/**
 * Export service. Persists an export record with an unguessable token and returns
 * a real, working download URL (`/downloads/:token`). The CSV is generated on
 * demand from the stored contact ids — no temp files to manage or leak.
 */
import { randomBytes } from "node:crypto";
import { contactRepo } from "../db/repositories/contactRepo.js";
import { exportRepo } from "../db/repositories/exportRepo.js";
import { companyRepo } from "../db/repositories/companyRepo.js";
import { config } from "../config.js";
import { NotFoundError, ValidationError } from "../errors.js";

const EXPORT_TTL_MS = 24 * 60 * 60 * 1000; // 24h

const CSV_COLUMNS = ["id", "name", "title", "company", "email", "phone", "linkedin", "location"] as const;

function csvEscape(value: unknown): string {
  const s = value == null ? "" : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const exportService = {
  /** Create an export and return its download URL. */
  create(contactIds: string[]): { downloadUrl: string; count: number } {
    const found = contactRepo.getManyByIds(contactIds);
    if (found.length === 0) {
      throw new NotFoundError("Contacts", contactIds.join(", "));
    }
    const token = randomBytes(24).toString("hex");
    exportRepo.create({
      token,
      contactIds: found.map((c) => c.id),
      expiresAt: Date.now() + EXPORT_TTL_MS,
    });
    return { downloadUrl: `${config.publicUrl}/downloads/${token}`, count: found.length };
  },

  /** Materialize the CSV for a download token (used by the /downloads route). */
  renderCsv(token: string): { filename: string; csv: string } {
    const record = exportRepo.getByToken(token);
    if (!record) throw new NotFoundError("Export", token);
    if (record.expiresAt < Date.now()) throw new ValidationError("This export link has expired");

    const ids = JSON.parse(record.contactIds) as string[];
    const contacts = contactRepo.getManyByIds(ids);
    const companyNames = new Map(
      contacts.map((c) => [c.companyId, companyRepo.getById(c.companyId)?.name ?? ""]),
    );

    const header = CSV_COLUMNS.join(",");
    const rows = contacts.map((c) =>
      [
        c.id,
        c.fullName,
        c.title,
        companyNames.get(c.companyId),
        c.email,
        c.phone,
        c.linkedin,
        c.location,
      ]
        .map(csvEscape)
        .join(","),
    );
    return { filename: `contacts-${token.slice(0, 8)}.csv`, csv: [header, ...rows].join("\n") };
  },
};
