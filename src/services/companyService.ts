/** Company business logic. Shapes DB rows into the tool output contracts. */
import { companyRepo } from "../db/repositories/companyRepo.js";
import { NotFoundError } from "../errors.js";

export interface CompanySummary {
  id: string;
  name: string;
  industry: string | null;
  employees: number | null;
}

export interface CompanyDetail extends CompanySummary {
  website: string | null;
  description: string | null;
  country: string | null;
  hqCity: string | null;
  foundedYear: number | null;
  linkedin: string | null;
}

export const companyService = {
  search(params: { query?: string; country?: string; limit: number }): CompanySummary[] {
    return companyRepo.search(params).map((c) => ({
      id: c.id,
      name: c.name,
      industry: c.industry,
      employees: c.employees,
    }));
  },

  get(companyId: string): CompanyDetail {
    const c = companyRepo.getById(companyId);
    if (!c) throw new NotFoundError("Company", companyId);
    return {
      id: c.id,
      name: c.name,
      website: c.website,
      industry: c.industry,
      employees: c.employees,
      description: c.description,
      country: c.country,
      hqCity: c.hqCity,
      foundedYear: c.foundedYear,
      linkedin: c.linkedin,
    };
  },
};
