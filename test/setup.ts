// Seed a fresh, deterministic dataset into the isolated test DB before each file.
import { ensureSchema } from "../src/db/client.js";
import { seed } from "../src/db/seed.js";

ensureSchema();
seed();
