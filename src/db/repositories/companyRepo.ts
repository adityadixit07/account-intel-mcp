/**
 * Company data access. Repositories are the ONLY place that knows about Drizzle/SQL;
 * services depend on these interfaces, so swapping SQLite for Postgres later is a
 * change isolated to this layer.
 */
import { and, eq, like, or, sql } from "drizzle-orm";
import { db } from "../client.js";
import { companies, type Company } from "../schema.js";

export interface CompanySearch {
  query?: string;
  country?: string;
  limit: number;
}

export const companyRepo = {
  search({ query, country, limit }: CompanySearch): Company[] {
    const filters = [];
    if (query && query.trim()) {
      const pattern = `%${query.trim().toLowerCase()}%`;
      filters.push(
        or(
          like(sql`lower(${companies.name})`, pattern),
          like(sql`lower(${companies.industry})`, pattern),
          like(sql`lower(${companies.description})`, pattern),
        ),
      );
    }
    if (country && country.trim()) {
      filters.push(eq(sql`lower(${companies.country})`, country.trim().toLowerCase()));
    }
    return db
      .select()
      .from(companies)
      .where(filters.length ? and(...filters) : undefined)
      .limit(limit)
      .all();
  },

  getById(id: string): Company | undefined {
    return db.select().from(companies).where(eq(companies.id, id)).get();
  },
};
