/**
 * Builds an McpServer with all five tools registered. A fresh instance is created
 * per request by the stateless HTTP transport (see http/app.ts).
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTool } from "./toolWrapper.js";
import { searchCompaniesTool } from "./tools/searchCompanies.js";
import { getCompanyTool } from "./tools/getCompany.js";
import { searchContactsTool } from "./tools/searchContacts.js";
import { enrichContactTool } from "./tools/enrichContact.js";
import { exportContactsTool } from "./tools/exportContacts.js";

export function buildMcpServer(): McpServer {
  const server = new McpServer(
    { name: "account-intel-mcp", version: "1.0.0" },
    {
      capabilities: { tools: {} },
      instructions:
        "Account intelligence over companies and contacts. Use search_companies to find " +
        "companies, get_company for details, search_contacts to list people, enrich_contact " +
        "to reveal contact PII, and export_contacts to produce a downloadable CSV.",
    },
  );

  registerTool(server, searchCompaniesTool);
  registerTool(server, getCompanyTool);
  registerTool(server, searchContactsTool);
  registerTool(server, enrichContactTool);
  registerTool(server, exportContactsTool);

  return server;
}
