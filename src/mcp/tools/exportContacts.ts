import { z } from "zod";
import { defineTool } from "../toolWrapper.js";
import { exportService } from "../../services/exportService.js";
import { SCOPES } from "../../config.js";

export const exportContactsTool = defineTool({
  name: "export_contacts",
  title: "Export Contacts",
  description:
    "Export the given contacts to a CSV and return a download URL. Requires the 'mcp:export' scope.",
  requiredScope: SCOPES.EXPORT,
  inputShape: {
    contactIds: z
      .array(z.string().min(1))
      .min(1)
      .max(1000)
      .describe("Contact ids to export, e.g. ['cnt_1','cnt_2']"),
  },
  outputShape: {
    downloadUrl: z.string(),
    count: z.number(),
  },
  run: (args) => exportService.create(args.contactIds),
});
