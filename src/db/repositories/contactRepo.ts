/** Contact data access + enrichment audit writes. */
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { db } from "../client.js";
import { contacts, enrichmentLogs, type Contact } from "../schema.js";

export const contactRepo = {
  searchByCompany(companyId: string, jobTitle?: string): Contact[] {
    const filters = [eq(contacts.companyId, companyId)];
    if (jobTitle && jobTitle.trim()) {
      filters.push(like(sql`lower(${contacts.title})`, `%${jobTitle.trim().toLowerCase()}%`));
    }
    return db
      .select()
      .from(contacts)
      .where(and(...filters))
      .all();
  },

  getById(id: string): Contact | undefined {
    return db.select().from(contacts).where(eq(contacts.id, id)).get();
  },

  getManyByIds(ids: string[]): Contact[] {
    if (ids.length === 0) return [];
    return db.select().from(contacts).where(inArray(contacts.id, ids)).all();
  },

  logEnrichment(contactId: string, clientId: string | undefined): void {
    db.insert(enrichmentLogs).values({ contactId, clientId, createdAt: Date.now() }).run();
  },
};
