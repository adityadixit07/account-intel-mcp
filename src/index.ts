/**
 * Entrypoint: ensure schema, seed on first boot (one-command DX), start the server.
 */
import { createApp } from "./http/app.js";
import { ensureSchema, isEmpty } from "./db/client.js";
import { seed } from "./db/seed.js";
import { config } from "./config.js";
import { logger } from "./logger.js";

ensureSchema();
if (isEmpty()) {
  const result = seed();
  logger.info(result, "Auto-seeded database on first boot");
}

const app = createApp();
app.listen(config.port, () => {
  logger.info(
    { url: config.publicUrl, resource: config.resourceId },
    `Account Intelligence MCP server listening on port ${config.port}`,
  );
});
