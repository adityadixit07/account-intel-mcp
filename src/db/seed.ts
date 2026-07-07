/**
 * Seed data — a realistic B2B account-intelligence dataset.
 *
 * 60 companies, each with a full org chart (guaranteed CEO/CTO/CFO + VPs plus a
 * spread of managers and individual contributors) → ~700 contacts. Industry and
 * country are weighted toward the demo's use case (Artificial Intelligence +
 * Australia) so searches return rich, believable results.
 *
 * The faker RNG is seeded with a fixed value, so the dataset is deterministic and
 * reproducible across machines. Run directly (`npm run setup`) or auto-seeds on
 * first boot. Comfortably exceeds the required minimum (50 companies / 200 contacts).
 */
import { faker } from "@faker-js/faker";
import { db, ensureSchema, rawDb } from "./client.js";
import { companies, contacts } from "./schema.js";
import { logger } from "../logger.js";

const COMPANY_COUNT = 60;

const AU_CITIES = ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Canberra"];

// Weighted so the primary demo query ("AI companies in Australia") is well populated.
const INDUSTRY_WEIGHTS = [
  { weight: 6, value: "Artificial Intelligence" },
  { weight: 4, value: "Software" },
  { weight: 3, value: "Fintech" },
  { weight: 3, value: "Cybersecurity" },
  { weight: 2, value: "Data & Analytics" },
  { weight: 2, value: "Cloud Infrastructure" },
  { weight: 2, value: "Healthcare Technology" },
  { weight: 2, value: "E-commerce" },
  { weight: 1, value: "Marketing Technology" },
  { weight: 1, value: "Logistics & Supply Chain" },
];

const COUNTRY_WEIGHTS = [
  { weight: 6, value: "Australia" },
  { weight: 3, value: "United States" },
  { weight: 2, value: "United Kingdom" },
  { weight: 1, value: "Singapore" },
  { weight: 1, value: "India" },
];

// Every company gets this leadership team, so title/role searches always resolve.
const LEADERSHIP: Array<{ title: string; seniority: string; department: string }> = [
  { title: "Chief Executive Officer", seniority: "C-Level", department: "Executive" },
  { title: "Chief Technology Officer", seniority: "C-Level", department: "Engineering" },
  { title: "Chief Financial Officer", seniority: "C-Level", department: "Finance" },
  { title: "VP Engineering", seniority: "VP", department: "Engineering" },
  { title: "VP Sales", seniority: "VP", department: "Sales" },
  { title: "Head of Marketing", seniority: "Director", department: "Marketing" },
];

// Non-executive roles, by department, for the rest of each org.
const IC_TITLES_BY_DEPT: Record<string, string[]> = {
  Engineering: ["Software Engineer", "Senior Engineer", "Staff Engineer", "Engineering Manager", "Platform Engineer", "QA Engineer"],
  Sales: ["Account Executive", "Sales Manager", "Sales Development Rep", "Solutions Engineer", "Account Manager"],
  Marketing: ["Marketing Manager", "Growth Lead", "Content Strategist", "Demand Gen Manager", "Product Marketing Manager"],
  Product: ["Product Manager", "Senior Product Manager", "Product Designer", "UX Researcher"],
  Operations: ["Operations Manager", "Business Operations Lead", "Program Manager", "Project Manager"],
  Finance: ["Financial Analyst", "Finance Manager", "Controller", "Revenue Analyst"],
  People: ["People Partner", "Talent Acquisition Lead", "HR Manager", "Recruiter"],
  "Customer Success": ["Customer Success Manager", "Support Engineer", "Onboarding Specialist"],
};
const IC_DEPARTMENTS = Object.keys(IC_TITLES_BY_DEPT);
const IC_SENIORITY = ["Manager", "Senior", "Individual Contributor"];

function shortId(prefix: string): string {
  return `${prefix}_${faker.string.alphanumeric({ length: 8, casing: "lower" })}`;
}

type CompanyRow = typeof companies.$inferInsert;
type ContactRow = typeof contacts.$inferInsert;

function makeContact(company: CompanyRow, role: { title: string; seniority: string; department: string }): ContactRow {
  const first = faker.person.firstName();
  const last = faker.person.lastName();
  const domain = (company.website ?? "https://example.com").replace(/^https?:\/\//, "");
  return {
    id: shortId("cnt"),
    companyId: company.id!,
    fullName: `${first} ${last}`,
    firstName: first,
    lastName: last,
    title: role.title,
    seniority: role.seniority,
    department: role.department,
    location: company.country === "Australia" ? faker.helpers.arrayElement(AU_CITIES) : faker.location.city(),
    email: `${first}.${last}`.toLowerCase() + `@${domain}`,
    phone: faker.phone.number(),
    linkedin: `https://linkedin.com/in/${faker.helpers.slugify(`${first}-${last}`).toLowerCase()}`,
  };
}

export function seed(): { companies: number; contacts: number } {
  faker.seed(20260706); // deterministic dataset

  ensureSchema();
  rawDb.exec("DELETE FROM contacts; DELETE FROM companies; DELETE FROM enrichment_logs; DELETE FROM exports;");

  const companyRows: CompanyRow[] = [];
  const contactRows: ContactRow[] = [];

  for (let i = 0; i < COMPANY_COUNT; i++) {
    const name = faker.company.name();
    const country = faker.helpers.weightedArrayElement(COUNTRY_WEIGHTS);
    const company: CompanyRow = {
      id: shortId("cmp"),
      name,
      website: `https://${faker.helpers.slugify(name).toLowerCase()}.com`,
      industry: faker.helpers.weightedArrayElement(INDUSTRY_WEIGHTS),
      employees: faker.number.int({ min: 15, max: 8000 }),
      country,
      hqCity: country === "Australia" ? faker.helpers.arrayElement(AU_CITIES) : faker.location.city(),
      foundedYear: faker.number.int({ min: 1990, max: 2024 }),
      description: faker.company.catchPhrase(),
      linkedin: `https://linkedin.com/company/${faker.helpers.slugify(name).toLowerCase()}`,
    };
    companyRows.push(company);

    // 1) Guaranteed leadership team.
    for (const role of LEADERSHIP) contactRows.push(makeContact(company, role));

    // 2) A spread of individual contributors / managers (varies per company).
    const extra = faker.number.int({ min: 4, max: 10 });
    for (let j = 0; j < extra; j++) {
      const department = faker.helpers.arrayElement(IC_DEPARTMENTS);
      contactRows.push(
        makeContact(company, {
          title: faker.helpers.arrayElement(IC_TITLES_BY_DEPT[department]!),
          seniority: faker.helpers.arrayElement(IC_SENIORITY),
          department,
        }),
      );
    }
  }

  db.insert(companies).values(companyRows).run();
  // Chunked insert to stay under SQLite's variable limit.
  for (let i = 0; i < contactRows.length; i += 200) {
    db.insert(contacts).values(contactRows.slice(i, i + 200)).run();
  }

  return { companies: companyRows.length, contacts: contactRows.length };
}

// Allow `npm run setup` to run this file directly.
if (import.meta.url === `file://${process.argv[1]}`) {
  const result = seed();
  logger.info(result, "Seeded database");
}
