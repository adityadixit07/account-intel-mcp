import { z } from "zod";
import { defineTool } from "../toolWrapper.js";
import { companyService } from "../../services/companyService.js";
import { SCOPES } from "../../config.js";

export const getCompanyTool = defineTool({
  name: "get_company",
  title: "Get Company Details",
  description: "Fetch the full profile for a single company by its id (e.g. cmp_ab12cd34).",
  requiredScope: SCOPES.READ,
  inputShape: {
    companyId: z.string().min(1).describe("Company id, e.g. 'cmp_ab12cd34'"),
  },
  outputShape: {
    id: z.string(),
    name: z.string(),
    website: z.string().nullable(),
    industry: z.string().nullable(),
    employees: z.number().nullable(),
    description: z.string().nullable(),
    country: z.string().nullable(),
    hqCity: z.string().nullable(),
    foundedYear: z.number().nullable(),
    linkedin: z.string().nullable(),
  },
  run: (args) => companyService.get(args.companyId),
});
