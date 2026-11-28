import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

const bootstrap = `
CREATE TABLE IF NOT EXISTS study_profile (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS diagnostic_result (
  id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES study_profile(id) ON DELETE CASCADE,
  input_json TEXT NOT NULL, result_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS material (
  id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, file_type TEXT NOT NULL, file_size_bytes INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL, status TEXT NOT NULL, page_count INTEGER, warnings_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS source_chunk (
  id TEXT PRIMARY KEY NOT NULL, material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL, page_or_slide INTEGER, section_heading TEXT, char_start INTEGER NOT NULL,
  char_end INTEGER NOT NULL, content TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviewer_set (
  id TEXT PRIMARY KEY NOT NULL, material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
  method_type TEXT NOT NULL, generation_mode TEXT NOT NULL, privacy_scope TEXT NOT NULL DEFAULT 'local',
  title TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS study_item (
  id TEXT PRIMARY KEY NOT NULL, reviewer_set_id TEXT NOT NULL REFERENCES reviewer_set(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, item_type TEXT NOT NULL, prompt TEXT NOT NULL, answer TEXT NOT NULL,
  metadata_json TEXT, grounding_status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS item_citation (
  study_item_id TEXT NOT NULL REFERENCES study_item(id) ON DELETE CASCADE,
  source_chunk_id TEXT NOT NULL REFERENCES source_chunk(id) ON DELETE CASCADE,
  quote_excerpt TEXT NOT NULL, location_label TEXT NOT NULL, PRIMARY KEY (study_item_id, source_chunk_id)
);
CREATE TABLE IF NOT EXISTS srs_state (
  study_item_id TEXT PRIMARY KEY NOT NULL REFERENCES study_item(id) ON DELETE CASCADE,
  algorithm TEXT NOT NULL, stability REAL NOT NULL, difficulty REAL NOT NULL, ease_factor REAL NOT NULL,
  interval_days REAL NOT NULL, reps INTEGER NOT NULL, lapses INTEGER NOT NULL, due_at TEXT NOT NULL,
  last_review_at TEXT, scheduler_state INTEGER NOT NULL, learning_step INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS review_log (
  id TEXT PRIMARY KEY NOT NULL, study_item_id TEXT NOT NULL REFERENCES study_item(id) ON DELETE CASCADE,
  algorithm TEXT NOT NULL, rating INTEGER NOT NULL, duration_ms INTEGER NOT NULL,
  previous_state_json TEXT NOT NULL, next_state_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS blurt_attempt (
  id TEXT PRIMARY KEY NOT NULL, reviewer_set_id TEXT NOT NULL REFERENCES reviewer_set(id) ON DELETE CASCADE,
  section_label TEXT NOT NULL, user_text TEXT NOT NULL, duration_seconds INTEGER NOT NULL,
  coverage_score REAL NOT NULL, gap_report_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS diagnostic_profile_idx ON diagnostic_result(profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS chunk_material_idx ON source_chunk(material_id, chunk_index);
CREATE INDEX IF NOT EXISTS reviewer_material_idx ON reviewer_set(material_id);
CREATE INDEX IF NOT EXISTS item_reviewer_idx ON study_item(reviewer_set_id, position);
CREATE INDEX IF NOT EXISTS citation_chunk_idx ON item_citation(source_chunk_id);
CREATE INDEX IF NOT EXISTS srs_due_idx ON srs_state(due_at, study_item_id);
CREATE INDEX IF NOT EXISTS review_item_idx ON review_log(study_item_id);
CREATE INDEX IF NOT EXISTS blurt_reviewer_idx ON blurt_attempt(reviewer_set_id);
`;

function openDatabase() {
  const defaultDbPath = process.env.VERCEL ? "/tmp/basti.db" : "./data/basti.db";
  const path = resolve(/*turbopackIgnore: true*/ process.env.BASTI_DB_PATH ?? defaultDbPath);
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  try {
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.transaction(() => {
      sqlite.exec(bootstrap);
      const columns = sqlite.pragma("table_info(reviewer_set)") as { name: string }[];
      if (!columns.some(({ name }) => name === "privacy_scope")) {
        sqlite.exec("ALTER TABLE reviewer_set ADD COLUMN privacy_scope TEXT NOT NULL DEFAULT 'local'");
      }
    }).immediate();
    return drizzle(sqlite, { schema });
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

const processDb = globalThis as typeof globalThis & { bastiDb?: ReturnType<typeof openDatabase> };
export function getDb() {
  return (processDb.bastiDb ??= openDatabase());
}
