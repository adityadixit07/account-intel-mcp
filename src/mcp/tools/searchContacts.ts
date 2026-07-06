import { z } from "zod";
import { defineTool } from "../toolWrapper.js";
import { contactService } from "../../services/contactService.js";
import { SCOPES } from "../../config.js";

export const searchContactsTool = defineTool({
  name: "search_contacts",
  title: "Search Contacts",
  description:
    "List contacts at a company, optionally filtered by job title. Returns only id, name, and title — PII (email/LinkedIn) requires enrich_contact.",
  requiredScope: SCOPES.READ,
  inputShape: {
    companyId: z.string().min(1).describe("Company id to list contacts for"),
    jobTitle: z.string().optional().describe("Filter by job title substring, e.g. 'Engineer'"),
  },
  outputShape: {
    contacts: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        title: z.string().nullable(),
      }),
    ),
  },
  run: (args) => ({ contacts: contactService.searchByCompany(args.companyId, args.jobTitle) }),
});
