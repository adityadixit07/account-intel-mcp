import { z } from "zod";
import { defineTool } from "../toolWrapper.js";
import { enrichmentService } from "../../services/enrichmentService.js";
import { SCOPES } from "../../config.js";

export const enrichContactTool = defineTool({
  name: "enrich_contact",
  title: "Enrich Contact",
  description:
    "Reveal a contact's email and LinkedIn (and phone). Requires the 'mcp:enrich' scope; each call is audit-logged.",
  requiredScope: SCOPES.ENRICH,
  inputShape: {
    contactId: z.string().min(1).describe("Contact id, e.g. 'cnt_ab12cd34'"),
  },
  outputShape: {
    email: z.string().nullable(),
    linkedin: z.string().nullable(),
    phone: z.string().nullable(),
  },
  run: (args, ctx) => enrichmentService.enrich(args.contactId, ctx.clientId),
});
