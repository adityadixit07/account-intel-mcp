/**
 * Contact business logic. `search` returns only the non-PII view (id/name/title);
 * email/phone/LinkedIn are deliberately withheld here and only revealed by the
 * enrichment service — modelling credit-gated contact data.
 */
import { companyRepo } from "../db/repositories/companyRepo.js";
import { contactRepo } from "../db/repositories/contactRepo.js";
import { NotFoundError } from "../errors.js";

export interface ContactSummary {
  id: string;
  name: string;
  title: string | null;
}

export const contactService = {
  searchByCompany(companyId: string, jobTitle?: string): ContactSummary[] {
    // Validate the company exists so callers get a clear 404 rather than an empty list.
    if (!companyRepo.getById(companyId)) throw new NotFoundError("Company", companyId);
    return contactRepo.searchByCompany(companyId, jobTitle).map((c) => ({
      id: c.id,
      name: c.fullName,
      title: c.title,
    }));
  },
};
