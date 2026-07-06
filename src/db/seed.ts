/**
 * Seed data: 50 companies + 200 contacts. The faker RNG is seeded with a fixed
 * value so the dataset is deterministic and reproducible across machines/runs.
 * Run directly (`npm run setup`) or invoked automatically on first boot.
 */
import { faker } from "@faker-js/faker";
import { db, ensureSchema, rawDb } from "./client.js";
import { companies, contacts } from "./schema.js";
import { logger } from "../logger.js";

const INDUSTRIES = [
  "Software",
  "Fintech",
  "Artificial Intelligence",
  "Cybersecurity",
  "Healthcare Technology",
  "E-commerce",
  "Data & Analytics",
  "Cloud Infrastructure",
  "Marketing Technology",
  "Logistics & Supply Chain",
];

const COUNTRIES = ["Australia", "United States", "United Kingdom", "Singapore", "India"];
const AU_CITIES = ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Canberra"];

const DEPARTMENTS = ["Engineering", "Sales", "Marketing", "Product", "Operations", "Finance", "People"];
const SENIORITIES = ["C-Level", "VP", "Director", "Manager", "Senior", "Individual Contributor"];

const TITLES_BY_DEPT: Record<string, string[]> = {
  Engineering: ["Software Engineer", "Senior Engineer", "Engineering Manager", "CTO", "VP Engineering", "Platform Engineer"],
  Sales: ["Account Executive", "Sales Manager", "VP Sales", "Head of Sales", "SDR", "Chief Revenue Officer"],
  Marketing: ["Marketing Manager", "Growth Lead", "CMO", "Content Strategist", "Demand Gen Manager"],
  Product: ["Product Manager", "Senior PM", "Head of Product", "Chief Product Officer", "Product Designer"],
  Operations: ["Operations Manager", "COO", "Business Operations Lead", "Program Manager"],
  Finance: ["Financial Analyst", "CFO", "Finance Manager", "Controller"],
  People: ["People Partner", "Head of People", "Talent Acquisition Lead", "Chief People Officer"],
};

function shortId(prefix: string): string {
  return `${prefix}_${faker.string.alphanumeric({ length: 8, casing: "lower" })}`;
}

export function seed(): { companies: number; contacts: number } {
  faker.seed(20260706); // deterministic dataset

  ensureSchema();
  // Fresh, reproducible dataset every run.
  rawDb.exec("DELETE FROM contacts; DELETE FROM companies; DELETE FROM enrichment_logs; DELETE FROM exports;");

  const companyRows = Array.from({ length: 50 }, () => {
    const name = faker.company.name();
    const country = faker.helpers.arrayElement(COUNTRIES);
    return {
      id: shortId("cmp"),
      name,
      website: `https://${faker.helpers.slugify(name).toLowerCase()}.com`,
      industry: faker.helpers.arrayElement(INDUSTRIES),
      employees: faker.number.int({ min: 5, max: 5000 }),
      country,
      hqCity: country === "Australia" ? faker.helpers.arrayElement(AU_CITIES) : faker.location.city(),
      foundedYear: faker.number.int({ min: 1990, max: 2024 }),
      description: faker.company.catchPhrase(),
      linkedin: `https://linkedin.com/company/${faker.helpers.slugify(name).toLowerCase()}`,
    };
  });

  const contactRows = Array.from({ length: 200 }, () => {
    const company = faker.helpers.arrayElement(companyRows);
    const department = faker.helpers.arrayElement(DEPARTMENTS);
    const first = faker.person.firstName();
    const last = faker.person.lastName();
    const domain = company.website.replace(/^https?:\/\//, "");
    return {
      id: shortId("cnt"),
      companyId: company.id,
      fullName: `${first} ${last}`,
      firstName: first,
      lastName: last,
      title: faker.helpers.arrayElement(TITLES_BY_DEPT[department]!),
      seniority: faker.helpers.arrayElement(SENIORITIES),
      department,
      location: faker.location.city(),
      email: `${first}.${last}`.toLowerCase() + `@${domain}`,
      phone: faker.phone.number(),
      linkedin: `https://linkedin.com/in/${faker.helpers.slugify(`${first}-${last}`).toLowerCase()}`,
    };
  });

  db.insert(companies).values(companyRows).run();
  db.insert(contacts).values(contactRows).run();

  return { companies: companyRows.length, contacts: contactRows.length };
}

// Allow `npm run setup` to run this file directly.
if (import.meta.url === `file://${process.argv[1]}`) {
  const result = seed();
  logger.info(result, "Seeded database");
}
