/**
 * SQLite connection + Drizzle instance. Schema is applied idempotently at startup
 * via `ensureSchema()` (CREATE TABLE IF NOT EXISTS) so the app is runnable with a
 * single command and no separate migration step — see README "DX".
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { config } from "../config.js";
import * as schema from "./schema.js";

mkdirSync(dirname(config.dbFile), { recursive: true });

const sqlite = new Database(config.dbFile);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export const rawDb = sqlite;

/** Create tables if they don't exist. Safe to call on every boot. */
export function ensureSchema(): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      website TEXT,
      industry TEXT,
      employees INTEGER,
      country TEXT,
      hq_city TEXT,
      founded_year INTEGER,
      description TEXT,
      linkedin TEXT
    );
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id),
      full_name TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      title TEXT,
      seniority TEXT,
      department TEXT,
      location TEXT,
      email TEXT,
      phone TEXT,
      linkedin TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_contacts_company ON contacts(company_id);
    CREATE TABLE IF NOT EXISTS enrichment_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact_id TEXT NOT NULL,
      client_id TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS exports (
      token TEXT PRIMARY KEY,
      contact_ids TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'csv',
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);
}

/** True when the dataset has not been seeded yet. */
export function isEmpty(): boolean {
  const row = sqlite.prepare("SELECT COUNT(*) AS n FROM companies").get() as { n: number };
  return row.n === 0;
}
