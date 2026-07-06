import { z } from "zod";
import { defineTool } from "../toolWrapper.js";
import { companyService } from "../../services/companyService.js";
import { SCOPES } from "../../config.js";

export const searchCompaniesTool = defineTool({
  name: "search_companies",
  title: "Search Companies",
  description:
    "Search companies by keyword across name, industry, and description. Optionally filter by country. Returns a summary list.",
  requiredScope: SCOPES.READ,
  inputShape: {
    query: z.string().min(1).describe("Search keywords, e.g. 'AI companies'"),
    country: z.string().optional().describe("Filter by country, e.g. 'Australia'"),
    limit: z.number().int().min(1).max(50).default(10).describe("Maximum results (1-50)"),
  },
  outputShape: {
    results: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        industry: z.string().nullable(),
        employees: z.number().nullable(),
      }),
    ),
  },
  run: (args) => ({ results: companyService.search(args) }),
});
