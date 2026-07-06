/**
 * OAuth client registry. Implements the SDK's `OAuthRegisteredClientsStore`:
 *  - a pre-seeded confidential "demo" client used by the CLI/tests (client_credentials)
 *  - `registerClient` supporting Dynamic Client Registration (RFC 7591) for
 *    interactive clients (Claude Desktop) that self-register before Auth Code + PKCE.
 * In-memory here for simplicity; a production build would persist this.
 */
import { randomBytes } from "node:crypto";
import type { OAuthRegisteredClientsStore } from "@modelcontextprotocol/sdk/server/auth/clients.js";
import type { OAuthClientInformationFull } from "@modelcontextprotocol/sdk/shared/auth.js";
import { config, ALL_SCOPES } from "../config.js";

const clients = new Map<string, OAuthClientInformationFull>();

// Pre-seed the confidential demo client (machine-to-machine via client_credentials).
clients.set(config.demoClientId, {
  client_id: config.demoClientId,
  client_secret: config.demoClientSecret,
  client_id_issued_at: Math.floor(Date.now() / 1000),
  client_secret_expires_at: 0, // never expires
  redirect_uris: ["http://127.0.0.1:8787/callback", "http://localhost:8787/callback"],
  grant_types: ["authorization_code", "refresh_token", "client_credentials"],
  response_types: ["code"],
  token_endpoint_auth_method: "client_secret_post",
  scope: ALL_SCOPES.join(" "),
});

export const clientsStore: OAuthRegisteredClientsStore = {
  getClient(clientId: string): OAuthClientInformationFull | undefined {
    return clients.get(clientId);
  },

  registerClient(client): OAuthClientInformationFull {
    const full: OAuthClientInformationFull = {
      ...client,
      client_id: `dcr_${randomBytes(8).toString("hex")}`,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      // Public clients (PKCE) have no secret; confidential ones get one.
      ...(client.token_endpoint_auth_method === "none"
        ? {}
        : { client_secret: randomBytes(24).toString("hex"), client_secret_expires_at: 0 }),
      scope: client.scope ?? ALL_SCOPES.join(" "),
    };
    clients.set(full.client_id, full);
    return full;
  },
};
