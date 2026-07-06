/**
 * Drizzle schema. Two core relations (companies, contacts) plus two supporting
 * tables: enrichment_logs (audit trail / credit modelling) and exports (backs the
 * export download URL). Types are inferred from these definitions and flow through
 * repositories and services — one source of truth for the shape of the data.
 */
import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const companies = sqliteTable("companies", {
  id: text("id").primaryKey(), // cmp_xxxxxxxx
  name: text("name").notNull(),
  website: text("website"),
  industry: text("industry"),
  employees: integer("employees"),
  country: text("country"),
  hqCity: text("hq_city"),
  foundedYear: integer("founded_year"),
  description: text("description"),
  linkedin: text("linkedin"),
});

export const contacts = sqliteTable(
  "contacts",
  {
    id: text("id").primaryKey(), // cnt_xxxxxxxx
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id),
    fullName: text("full_name").notNull(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    title: text("title"),
    seniority: text("seniority"),
    department: text("department"),
    location: text("location"),
    // Enrichable PII — never returned by search_contacts, only by enrich_contact.
    email: text("email"),
    phone: text("phone"),
    linkedin: text("linkedin"),
  },
  (t) => ({
    byCompany: index("idx_contacts_company").on(t.companyId),
  }),
);

export const enrichmentLogs = sqliteTable("enrichment_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  contactId: text("contact_id").notNull(),
  clientId: text("client_id"),
  createdAt: integer("created_at").notNull(),
});

export const exports = sqliteTable("exports", {
  token: text("token").primaryKey(),
  contactIds: text("contact_ids").notNull(), // JSON array
  format: text("format").notNull().default("csv"),
  createdAt: integer("created_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export type Company = typeof companies.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type ExportRow = typeof exports.$inferSelect;
