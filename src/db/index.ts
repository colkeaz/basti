import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

const reviewerSetColumns = `(
  id TEXT PRIMARY KEY NOT NULL, material_id TEXT REFERENCES material(id) ON DELETE CASCADE,
  space_id TEXT REFERENCES space(id) ON DELETE CASCADE,
  method_type TEXT NOT NULL, generation_mode TEXT NOT NULL, privacy_scope TEXT NOT NULL DEFAULT 'local',
  title TEXT NOT NULL, created_at TEXT NOT NULL,
  CHECK (material_id IS NOT NULL OR space_id IS NOT NULL)
)`;

const bootstrap = `
CREATE TABLE IF NOT EXISTS study_profile (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS diagnostic_result (
  id TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES study_profile(id) ON DELETE CASCADE,
  input_json TEXT NOT NULL, result_json TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS space (
  id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS material (
  id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, file_type TEXT NOT NULL, file_size_bytes INTEGER NOT NULL,
  sha256_hash TEXT NOT NULL, status TEXT NOT NULL, page_count INTEGER, warnings_json TEXT NOT NULL,
  created_at TEXT NOT NULL, space_id TEXT REFERENCES space(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS source_chunk (
  id TEXT PRIMARY KEY NOT NULL, material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL, page_or_slide INTEGER, section_heading TEXT, char_start INTEGER NOT NULL,
  char_end INTEGER NOT NULL, content TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviewer_set ${reviewerSetColumns};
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
CREATE TABLE IF NOT EXISTS practice_attempt (
  id TEXT PRIMARY KEY NOT NULL, study_item_id TEXT NOT NULL REFERENCES study_item(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS quiz_run (
  id TEXT PRIMARY KEY NOT NULL, reviewer_set_id TEXT NOT NULL REFERENCES reviewer_set(id) ON DELETE CASCADE,
  answers_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS practice_item_idx ON practice_attempt(study_item_id, created_at);
CREATE TABLE IF NOT EXISTS saved_gap (
  attempt_id TEXT PRIMARY KEY NOT NULL REFERENCES blurt_attempt(id) ON DELETE CASCADE,
  deck_id TEXT NOT NULL REFERENCES reviewer_set(id) ON DELETE CASCADE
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
    // Disabling cascades must happen outside the transaction when replacing the parent table.
    sqlite.pragma("foreign_keys = OFF");
    try {
      sqlite.transaction(() => {
        sqlite.exec(bootstrap);
        if (!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name = 'source_chunk_fts'").get()) {
          sqlite.exec(`
            CREATE VIRTUAL TABLE source_chunk_fts USING fts5(section_heading, content, content='source_chunk', content_rowid='rowid');
            INSERT INTO source_chunk_fts(source_chunk_fts) VALUES ('rebuild');
            CREATE TRIGGER source_chunk_fts_insert AFTER INSERT ON source_chunk BEGIN
              INSERT INTO source_chunk_fts(rowid, section_heading, content) VALUES (new.rowid, new.section_heading, new.content);
            END;
            CREATE TRIGGER source_chunk_fts_delete AFTER DELETE ON source_chunk BEGIN
              INSERT INTO source_chunk_fts(source_chunk_fts, rowid, section_heading, content)
                VALUES ('delete', old.rowid, old.section_heading, old.content);
            END;
          `);
        }
        const materialColumns = sqlite.pragma("table_info(material)") as { name: string }[];
        if (!materialColumns.some(({ name }) => name === "space_id")) {
          sqlite.exec("ALTER TABLE material ADD COLUMN space_id TEXT REFERENCES space(id) ON DELETE CASCADE");
        }
        const columns = sqlite.pragma("table_info(reviewer_set)") as { name: string; notnull: number }[];
        const hasSpace = columns.some(({ name }) => name === "space_id");
        const hasPrivacy = columns.some(({ name }) => name === "privacy_scope");
        if (!hasSpace || columns.some(({ name, notnull }) => name === "material_id" && notnull === 1)) {
          sqlite.exec(`
            CREATE TABLE reviewer_set_next ${reviewerSetColumns};
            INSERT INTO reviewer_set_next (id, material_id, space_id, method_type, generation_mode, privacy_scope, title, created_at)
              SELECT id, material_id, ${hasSpace ? "space_id" : "NULL"}, method_type, generation_mode,
                ${hasPrivacy ? "privacy_scope" : "'local'"}, title, created_at FROM reviewer_set;
            DROP TABLE reviewer_set;
            ALTER TABLE reviewer_set_next RENAME TO reviewer_set;
          `);
          if ((sqlite.pragma("foreign_key_check") as unknown[]).length) {
            throw new Error("The reviewer set migration failed its foreign key check.");
          }
        } else if (!hasPrivacy) {
          sqlite.exec("ALTER TABLE reviewer_set ADD COLUMN privacy_scope TEXT NOT NULL DEFAULT 'local'");
        }
        sqlite.exec(`
          CREATE INDEX IF NOT EXISTS material_space_idx ON material(space_id);
          CREATE INDEX IF NOT EXISTS reviewer_material_idx ON reviewer_set(material_id);
          CREATE INDEX IF NOT EXISTS reviewer_space_idx ON reviewer_set(space_id);
        `);
      }).immediate();
    } finally {
      sqlite.pragma("foreign_keys = ON");
    }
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
